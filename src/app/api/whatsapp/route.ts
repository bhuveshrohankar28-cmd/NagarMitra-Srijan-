import { determineGrievanceTriage } from '@/features/ai-analysis/domain/deterministic-triage';
import { generateWhatsAppTrackingCode } from '@/features/reporting/domain/generateTrackingCode';
import { resolveReportCoordinates } from '@/features/reporting/domain/vidarbha-coordinates';
import { uploadImageToCloudinary } from '@/features/reporting/infrastructure/cloudinary.service';
import { createAdminClient } from '@/shared/infrastructure/supabase/admin';
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import twilio from 'twilio';

export const runtime = 'nodejs';

// Fallback city-center coordinates (Amravati) used only when the sender neither shares
// a WhatsApp location pin nor names a known Vidarbha locality, because the database RPC
// requires non-null coordinates on every report.
const DEFAULT_COORDINATES = {
  latitude: 20.932,
  longitude: 77.7523,
};

const MAX_DESCRIPTION_LENGTH = 2000;
const MIN_DESCRIPTION_LENGTH = 10;
const MAX_PHONE_LENGTH = 20;
const MAX_TRACKING_CODE_RETRIES = 3;
const LOCATION_ATTACH_WINDOW_MS = 15 * 60 * 1000;
const MEDIA_FETCH_TIMEOUT_MS = 6000;
const DEFAULT_GRAPH_API_VERSION = 'v21.0';

const PROMPT_MESSAGE =
  'Please describe the civic issue you would like to report. You can also attach a photo or share a location pin so our team can respond faster.';
const ERROR_MESSAGE =
  'Sorry, we could not log your complaint right now due to a temporary issue. Please try again in a few minutes.';

interface Coordinates {
  latitude: number;
  longitude: number;
}

interface MetaWebhookPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: MetaIncomingMessage[];
      };
    }>;
  }>;
}

interface MetaIncomingMessage {
  id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  image?: { id?: string; mime_type?: string; caption?: string };
  location?: {
    latitude?: number;
    longitude?: number;
    name?: string;
    address?: string;
  };
}

function twimlResponse(message: string, status = 200): Response {
  const response = new twilio.twiml.MessagingResponse();
  response.message(message);

  return new Response(response.toString(), {
    status,
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getAppBaseUrl(): string | null {
  const rawUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!rawUrl) return null;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function getMetaGraphApiVersion(): string {
  const raw = process.env.WHATSAPP_GRAPH_API_VERSION?.trim();
  return raw && /^v\d+\.\d+$/.test(raw) ? raw : DEFAULT_GRAPH_API_VERSION;
}

function buildWebhookValidationUrls(request: NextRequest): string[] {
  const requestUrl = new URL(request.url);
  const rewrittenFromRoot = request.headers.get('x-twilio-root-rewrite') === '1';
  const configuredBaseUrl = getAppBaseUrl();

  let originBase: string;
  if (configuredBaseUrl) {
    originBase = configuredBaseUrl;
  } else {
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || request.headers.get('host')?.trim();
    if (host) {
      const proto = forwardedProto || requestUrl.protocol.replace(/:$/, '') || 'https';
      originBase = `${proto}://${host}`;
    } else {
      originBase = requestUrl.origin;
    }
  }

  if (rewrittenFromRoot) {
    // Twilio signs the exact root URL string configured in the Console (with or without trailing slash)
    return [
      `${originBase}${requestUrl.search}`,
      `${originBase}/${requestUrl.search}`,
    ];
  }

  return [`${originBase}${requestUrl.pathname}${requestUrl.search}`];
}

function parsePinCoordinates(
  rawLatitude?: string | number | null,
  rawLongitude?: string | number | null
): Coordinates | null {
  if (
    rawLatitude === undefined ||
    rawLatitude === null ||
    rawLatitude === '' ||
    rawLongitude === undefined ||
    rawLongitude === null ||
    rawLongitude === ''
  ) {
    return null;
  }

  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isTwilioMediaUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'api.twilio.com' || parsed.hostname.endsWith('.twiliocdn.com'))
    );
  } catch {
    return false;
  }
}

function isAllowedMetaMediaUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host.endsWith('.fbsbx.com') ||
      host.endsWith('.facebook.com') ||
      host.endsWith('.fbcdn.net') ||
      host.endsWith('.whatsapp.net')
    );
  } catch {
    return false;
  }
}

function hasCloudinaryConfig(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function mimeTypeToExtension(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  return 'jpg';
}

function normalizeDescription(body: string, mediaContentType: string): string {
  if (!body) {
    return mediaContentType && !mediaContentType.toLowerCase().startsWith('image/')
      ? 'Media evidence submitted via WhatsApp.'
      : 'Photo evidence submitted via WhatsApp.';
  }

  const normalized =
    body.length < MIN_DESCRIPTION_LENGTH ? `${body} (reported via WhatsApp)` : body;

  return normalized.slice(0, MAX_DESCRIPTION_LENGTH);
}

function normalizePhoneNumber(from: string): string | null {
  const stripped = from.replace(/^whatsapp:/i, '').trim();
  if (!stripped) return null;
  return stripped.slice(0, MAX_PHONE_LENGTH);
}

function normalizeMetaPhoneNumber(waId: string): string | null {
  const trimmed = waId.trim();
  if (!trimmed) return null;
  const withPlus = trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
  return withPlus.slice(0, MAX_PHONE_LENGTH);
}

function formatLocationPinText(coords: Coordinates, label?: string): string {
  const coordText = `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`;
  if (label && label.trim()) {
    return `${label.trim()} (${coordText})`.slice(0, 500);
  }
  return `Shared via WhatsApp pin (${coordText})`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = MEDIA_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function mirrorTwilioMediaToCloudinary(
  mediaUrl: string,
  mimeType: string,
  trackingCode: string
): Promise<string> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();

  if (
    !hasCloudinaryConfig() ||
    !accountSid ||
    !authToken ||
    !isTwilioMediaUrl(mediaUrl) ||
    (mimeType && !mimeType.toLowerCase().startsWith('image/'))
  ) {
    return mediaUrl;
  }

  try {
    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const response = await fetchWithTimeout(mediaUrl, {
      headers: { Authorization: `Basic ${basicAuth}` },
      redirect: 'follow',
    });

    if (!response.ok) {
      console.warn(`Twilio media download failed [${response.status}] for ${trackingCode}`);
      return mediaUrl;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const extension = mimeTypeToExtension(response.headers.get('content-type') || mimeType);
    const uploaded = await uploadImageToCloudinary(
      buffer,
      `${trackingCode.toLowerCase()}.${extension}`
    );
    return uploaded.url;
  } catch (error) {
    console.warn('WhatsApp Twilio media Cloudinary mirror warning:', error);
    return mediaUrl;
  }
}

async function mirrorMetaMediaToCloudinary(
  mediaId: string,
  mimeType: string
): Promise<string | null> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!accessToken || !hasCloudinaryConfig()) {
    console.warn('Meta media skipped: missing WHATSAPP_ACCESS_TOKEN or Cloudinary credentials.');
    return null;
  }

  try {
    const apiVersion = getMetaGraphApiVersion();
    const metaRes = await fetchWithTimeout(
      `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(mediaId)}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!metaRes.ok) {
      console.warn(`Meta media metadata fetch failed [${metaRes.status}] for ${mediaId}`);
      return null;
    }

    const metaData = (await metaRes.json()) as { url?: string; mime_type?: string };
    if (!metaData.url || !isAllowedMetaMediaUrl(metaData.url)) {
      console.warn('Meta media metadata returned missing or disallowed URL.');
      return null;
    }

    const fileRes = await fetchWithTimeout(metaData.url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!fileRes.ok) {
      console.warn(`Meta media binary download failed [${fileRes.status}] for ${mediaId}`);
      return null;
    }

    const buffer = Buffer.from(await fileRes.arrayBuffer());
    const extension = mimeTypeToExtension(
      fileRes.headers.get('content-type') || metaData.mime_type || mimeType
    );
    const uploaded = await uploadImageToCloudinary(buffer, `wa-${mediaId}.${extension}`);
    return uploaded.url;
  } catch (error) {
    console.warn('WhatsApp Meta media Cloudinary mirror warning:', error);
    return null;
  }
}

async function sendMetaTextMessage(to: string, text: string): Promise<void> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  if (!accessToken || !phoneNumberId) {
    console.warn('Cannot send Meta WhatsApp reply: missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID.');
    return;
  }

  try {
    const apiVersion = getMetaGraphApiVersion();
    const response = await fetchWithTimeout(
      `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: {
            preview_url: true,
            body: text,
          },
        }),
      }
    );

    if (!response.ok) {
      console.error(`Meta WhatsApp send failed [${response.status}]:`, await response.text());
    }
  } catch (error) {
    console.error('Meta WhatsApp send error:', error);
  }
}

async function attachLocationPinToRecentReport(
  contactPhone: string | null,
  pinCoordinates: Coordinates,
  locationLabel?: string
): Promise<string> {
  if (contactPhone) {
    try {
      const adminClient = createAdminClient();
      const cutoffIso = new Date(Date.now() - LOCATION_ATTACH_WINDOW_MS).toISOString();

      const { data: recentContact } = await adminClient
        .from('report_contacts')
        .select('report_id, created_at')
        .eq('phone', contactPhone)
        .gte('created_at', cutoffIso)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (recentContact?.report_id) {
        const updatedLocation = formatLocationPinText(pinCoordinates, locationLabel);
        const { data: updatedReport, error: updateError } = await adminClient
          .from('reports')
          .update({
            latitude: pinCoordinates.latitude,
            longitude: pinCoordinates.longitude,
            location_text: updatedLocation,
            updated_at: new Date().toISOString(),
          })
          .eq('id', recentContact.report_id)
          .select('tracking_code')
          .maybeSingle();

        if (!updateError && updatedReport?.tracking_code) {
          return `Location pin attached to your complaint!\nTracking ID: ${updatedReport.tracking_code}\nCoordinates: ${pinCoordinates.latitude.toFixed(5)}, ${pinCoordinates.longitude.toFixed(5)}`;
        }
      }
    } catch (error) {
      console.error('WhatsApp location pin attachment error:', error);
    }
  }

  return 'Location pin received! Please send a short description of the civic issue (and optionally a photo) first, then share your location pin.';
}

interface SaveComplaintInput {
  contactPhone: string | null;
  body: string;
  mediaContentType: string;
  hasMedia: boolean;
  pinCoordinates: Coordinates | null;
  locationLabel?: string;
  provider: 'whatsapp-meta' | 'whatsapp-twilio';
  resolveEvidenceUrl: (trackingCode: string) => Promise<string | null>;
}

async function saveWhatsAppComplaint(input: SaveComplaintInput): Promise<string> {
  const description = normalizeDescription(input.body, input.mediaContentType);
  const matchedLocalityCoords = input.pinCoordinates
    ? null
    : resolveReportCoordinates(undefined, undefined, description);
  const coordinates = input.pinCoordinates ?? matchedLocalityCoords ?? DEFAULT_COORDINATES;

  const locationText = input.pinCoordinates
    ? formatLocationPinText(input.pinCoordinates, input.locationLabel)
    : matchedLocalityCoords
      ? 'Locality detected from WhatsApp report'
      : 'Location pending (reported via WhatsApp)';

  const triage = determineGrievanceTriage({
    description,
    locationText,
  });

  const hasPhoto =
    input.hasMedia &&
    (!input.mediaContentType || input.mediaContentType.toLowerCase().startsWith('image/'));

  try {
    const adminClient = createAdminClient();
    let trackingCode = '';
    let reportId: string | null = null;
    let lastError: { code?: string; message?: string } | null = null;

    for (let attempt = 0; attempt < MAX_TRACKING_CODE_RETRIES; attempt++) {
      const candidateCode = generateWhatsAppTrackingCode();

      const { data, error } = await adminClient.rpc('create_citizen_report_transaction', {
        p_tracking_code: candidateCode,
        p_description: description,
        p_citizen_category: null,
        p_location_text: locationText,
        p_latitude: coordinates.latitude,
        p_longitude: coordinates.longitude,
        p_contact_name: null,
        p_contact_email: null,
        p_contact_phone: input.contactPhone,
        p_consent_contact: Boolean(input.contactPhone),
        p_ai_summary: triage.bilingualSummary.en,
        p_ai_category: triage.category,
        p_category_confidence: 0.5,
        p_severity_level: triage.severityLevel,
        p_severity_score: triage.severityScore,
        p_severity_rationale: triage.severityRationale,
        p_provider: input.provider,
        p_model: 'none',
        p_prompt_version: 'v1.2-whatsapp',
        p_recommended_department: triage.recommendedDepartment,
        p_ward_or_locality: triage.wardOrLocality,
        p_landmark: triage.landmark,
        p_defect_description: triage.defectDescription,
        p_reported_duration: triage.reportedDuration,
        p_priority_code: triage.priorityCode,
        p_bilingual_summary: triage.bilingualSummary,
        p_repeat_report_count: 0,
        p_community_impact_escalated: false,
        p_hotspot_check_available: false,
      });

      if (!error && data) {
        trackingCode = candidateCode;
        reportId = data as string;
        lastError = null;
        break;
      }

      lastError = error ?? { message: 'Empty report ID returned from database.' };

      // Retry only on unique constraint collision (tracking_code)
      if (error?.code !== '23505') {
        break;
      }
    }

    if (!reportId || !trackingCode) {
      console.error('WhatsApp complaint persistence failed:', lastError);
      return ERROR_MESSAGE;
    }

    let evidenceStored = false;
    if (input.hasMedia) {
      const storedMediaUrl = await input.resolveEvidenceUrl(trackingCode);
      if (storedMediaUrl && isHttpUrl(storedMediaUrl)) {
        const { error: evidenceError } = await adminClient.from('report_evidence').insert({
          report_id: reportId,
          type: 'url',
          external_url: storedMediaUrl,
          mime_type: input.mediaContentType || 'image/jpeg',
        });

        if (evidenceError) {
          console.warn('WhatsApp media evidence persistence warning:', evidenceError);
        } else {
          evidenceStored = true;
        }
      }
    }

    const receivedItems: string[] = [];
    if (input.hasMedia) {
      if (evidenceStored) {
        receivedItems.push(hasPhoto ? 'Photo received' : 'Media attachment received');
      } else {
        receivedItems.push('Photo could not be saved (please re-send if needed)');
      }
    }
    if (input.pinCoordinates) {
      receivedItems.push('Location pin received');
    }

    const lines = [
      'Thank you! Your civic complaint has been logged with NagarMitra.',
      `Tracking ID: ${trackingCode}`,
      `Department: ${triage.recommendedDepartment} (${triage.priorityCode})`,
    ];

    if (receivedItems.length > 0) {
      lines.push(`Attachments: ${receivedItems.join(' | ')}`);
    } else {
      lines.push('Tip: You can reply with a location pin (Attach → Location) to mark the exact spot.');
    }

    const appBaseUrl = getAppBaseUrl();
    if (appBaseUrl) {
      lines.push(`Track status: ${appBaseUrl}/track/${encodeURIComponent(trackingCode)}`);
    }

    return lines.join('\n');
  } catch (error: unknown) {
    console.error('Unexpected WhatsApp webhook error:', error);
    return ERROR_MESSAGE;
  }
}

function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) {
    // Enforce HMAC validation whenever WHATSAPP_APP_SECRET is configured.
    return true;
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected =
    'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return safeEqual(signatureHeader, expected);
}

async function handleMetaWebhook(request: NextRequest, rawBody: string): Promise<Response> {
  const signature = request.headers.get('x-hub-signature-256')?.trim() ?? null;
  if (!verifyMetaSignature(rawBody, signature)) {
    return new Response('Forbidden: Invalid Meta webhook signature.', { status: 403 });
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return new Response('Invalid JSON payload.', { status: 400 });
  }

  const messages: MetaIncomingMessage[] = [];
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const message of change.value?.messages ?? []) {
        messages.push(message);
      }
    }
  }

  // Delivery receipts / status updates contain no messages — acknowledge immediately.
  if (messages.length === 0) {
    return Response.json({ received: true }, { status: 200 });
  }

  for (const message of messages) {
    const senderWaId = message.from?.trim() ?? '';
    if (!senderWaId) continue;

    const contactPhone = normalizeMetaPhoneNumber(senderWaId);

    if (message.type === 'location') {
      const pinCoordinates = parsePinCoordinates(
        message.location?.latitude,
        message.location?.longitude
      );
      if (!pinCoordinates) {
        await sendMetaTextMessage(senderWaId, PROMPT_MESSAGE);
        continue;
      }

      const label = [message.location?.name, message.location?.address]
        .filter(Boolean)
        .join(', ');
      const replyText = await attachLocationPinToRecentReport(contactPhone, pinCoordinates, label);
      await sendMetaTextMessage(senderWaId, replyText);
      continue;
    }

    if (message.type === 'text') {
      const body = message.text?.body?.trim() ?? '';
      if (!body) {
        await sendMetaTextMessage(senderWaId, PROMPT_MESSAGE);
        continue;
      }

      const replyText = await saveWhatsAppComplaint({
        contactPhone,
        body,
        mediaContentType: '',
        hasMedia: false,
        pinCoordinates: null,
        provider: 'whatsapp-meta',
        resolveEvidenceUrl: async () => null,
      });
      await sendMetaTextMessage(senderWaId, replyText);
      continue;
    }

    if (message.type === 'image') {
      const mediaId = message.image?.id?.trim() ?? '';
      const mediaContentType = message.image?.mime_type?.trim() || 'image/jpeg';
      const body = message.image?.caption?.trim() ?? '';

      if (!mediaId && !body) {
        await sendMetaTextMessage(senderWaId, PROMPT_MESSAGE);
        continue;
      }

      const replyText = await saveWhatsAppComplaint({
        contactPhone,
        body,
        mediaContentType,
        hasMedia: Boolean(mediaId),
        pinCoordinates: null,
        provider: 'whatsapp-meta',
        resolveEvidenceUrl: async () =>
          mediaId ? mirrorMetaMediaToCloudinary(mediaId, mediaContentType) : null,
      });
      await sendMetaTextMessage(senderWaId, replyText);
      continue;
    }

    await sendMetaTextMessage(senderWaId, PROMPT_MESSAGE);
  }

  return Response.json({ received: true }, { status: 200 });
}

async function handleTwilioWebhook(request: NextRequest, rawBody: string): Promise<Response> {
  const formParams = new URLSearchParams(rawBody);
  const params: Record<string, string> = {};
  for (const [key, value] of formParams.entries()) {
    params[key] = value;
  }

  const skipValidation =
    process.env.NODE_ENV === 'development' &&
    process.env.SKIP_TWILIO_VALIDATION === 'true';

  if (!skipValidation) {
    const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    const signature = request.headers.get('x-twilio-signature')?.trim();

    if (!authToken || !signature) {
      return new Response('Forbidden: Missing Twilio webhook signature or auth token.', {
        status: 403,
      });
    }

    const webhookUrls = buildWebhookValidationUrls(request);
    const isValid = webhookUrls.some((webhookUrl) =>
      twilio.validateRequest(authToken, signature, webhookUrl, params)
    );

    if (!isValid) {
      return new Response('Forbidden: Invalid Twilio webhook signature.', {
        status: 403,
      });
    }
  }

  const from = params.From?.trim() ?? '';
  const body = params.Body?.trim() ?? '';
  const mediaUrl0 = params.MediaUrl0?.trim() ?? '';
  const mediaContentType0 = params.MediaContentType0?.trim() ?? '';
  const pinCoordinates = parsePinCoordinates(params.Latitude?.trim(), params.Longitude?.trim());
  const contactPhone = normalizePhoneNumber(from);

  if (!body && !mediaUrl0) {
    if (pinCoordinates) {
      const replyText = await attachLocationPinToRecentReport(contactPhone, pinCoordinates);
      return twimlResponse(replyText);
    }

    return twimlResponse(PROMPT_MESSAGE);
  }

  const replyText = await saveWhatsAppComplaint({
    contactPhone,
    body,
    mediaContentType: mediaContentType0,
    hasMedia: Boolean(mediaUrl0),
    pinCoordinates,
    provider: 'whatsapp-twilio',
    resolveEvidenceUrl: async (trackingCode) =>
      mediaUrl0 && isHttpUrl(mediaUrl0)
        ? mirrorTwilioMediaToCloudinary(mediaUrl0, mediaContentType0, trackingCode)
        : null,
  });

  return twimlResponse(replyText);
}

/**
 * Meta WhatsApp Cloud API webhook verification handshake.
 */
export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get('hub.mode');
  const token = request.nextUrl.searchParams.get('hub.verify_token')?.trim() ?? '';
  const challenge = request.nextUrl.searchParams.get('hub.challenge') ?? '';
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim() ?? '';

  if (mode === 'subscribe' && expectedToken && safeEqual(token, expectedToken)) {
    return new Response(challenge, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return new Response('Forbidden', { status: 403 });
}

/**
 * Handles incoming WhatsApp messages from both Meta WhatsApp Cloud API (JSON)
 * and Twilio WhatsApp (application/x-www-form-urlencoded).
 */
export async function POST(request: NextRequest) {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return new Response('Invalid request body.', { status: 400 });
  }

  const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
  if (contentType.includes('application/json')) {
    return handleMetaWebhook(request, rawBody);
  }

  return handleTwilioWebhook(request, rawBody);
}
