import { determineGrievanceTriage } from '@/features/ai-analysis/domain/deterministic-triage';
import { generateWhatsAppTrackingCode } from '@/features/reporting/domain/generateTrackingCode';
import { resolveReportCoordinates } from '@/features/reporting/domain/vidarbha-coordinates';
import { uploadImageToCloudinary } from '@/features/reporting/infrastructure/cloudinary.service';
import { createAdminClient } from '@/shared/infrastructure/supabase/admin';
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
const TWILIO_MEDIA_FETCH_TIMEOUT_MS = 5000;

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
  rawLatitude?: string,
  rawLongitude?: string
): { latitude: number; longitude: number } | null {
  if (!rawLatitude || !rawLongitude) return null;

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

function mimeTypeToExtension(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  return 'jpg';
}

async function persistWhatsAppMediaUrl(
  mediaUrl: string,
  mimeType: string,
  trackingCode: string
): Promise<string> {
  const canUploadToCloudinary = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();

  // Twilio media URLs require Basic Auth and cannot be loaded directly in a browser <img> tag.
  // Download server-side and mirror to Cloudinary so the dashboard gets a public CDN URL.
  if (
    !canUploadToCloudinary ||
    !accountSid ||
    !authToken ||
    !isTwilioMediaUrl(mediaUrl) ||
    (mimeType && !mimeType.toLowerCase().startsWith('image/'))
  ) {
    return mediaUrl;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TWILIO_MEDIA_FETCH_TIMEOUT_MS);

  try {
    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const response = await fetch(mediaUrl, {
      headers: { Authorization: `Basic ${basicAuth}` },
      redirect: 'follow',
      signal: controller.signal,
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
    console.warn('WhatsApp media Cloudinary mirror warning:', error);
    return mediaUrl;
  } finally {
    clearTimeout(timer);
  }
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

export async function POST(request: NextRequest) {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return new Response('Invalid request body.', { status: 400 });
  }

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

  if (!body && !mediaUrl0) {
    // WhatsApp sends a location pin as its own message (empty Body & no media).
    // If the user just submitted a report within the last 15 minutes, attach the pin to it.
    if (pinCoordinates) {
      const contactPhone = normalizePhoneNumber(from);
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
            const updatedLocation = `Shared via WhatsApp pin (${pinCoordinates.latitude.toFixed(5)}, ${pinCoordinates.longitude.toFixed(5)})`;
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
              return twimlResponse(
                `Location pin attached to your complaint!\nTracking ID: ${updatedReport.tracking_code}\nCoordinates: ${pinCoordinates.latitude.toFixed(5)}, ${pinCoordinates.longitude.toFixed(5)}`
              );
            }
          }
        } catch (error) {
          console.error('WhatsApp location pin attachment error:', error);
        }
      }

      return twimlResponse(
        'Location pin received! Please send a short description of the civic issue (and optionally a photo) first, then share your location pin.'
      );
    }

    return twimlResponse(
      'Please describe the civic issue you would like to report. You can also attach a photo or share a location pin so our team can respond faster.'
    );
  }

  const description = normalizeDescription(body, mediaContentType0);
  const matchedLocalityCoords = pinCoordinates
    ? null
    : resolveReportCoordinates(undefined, undefined, description);
  const coordinates = pinCoordinates ?? matchedLocalityCoords ?? DEFAULT_COORDINATES;

  const locationText = pinCoordinates
    ? `Shared via WhatsApp pin (${pinCoordinates.latitude.toFixed(5)}, ${pinCoordinates.longitude.toFixed(5)})`
    : matchedLocalityCoords
      ? 'Locality detected from WhatsApp report'
      : 'Location pending (reported via WhatsApp)';

  const triage = determineGrievanceTriage({
    description,
    locationText,
  });

  const contactPhone = normalizePhoneNumber(from);
  const hasPhoto = Boolean(
    mediaUrl0 && (!mediaContentType0 || mediaContentType0.toLowerCase().startsWith('image/'))
  );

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
        p_contact_phone: contactPhone,
        p_consent_contact: Boolean(contactPhone),
        p_ai_summary: triage.bilingualSummary.en,
        p_ai_category: triage.category,
        p_category_confidence: 0.5,
        p_severity_level: triage.severityLevel,
        p_severity_score: triage.severityScore,
        p_severity_rationale: triage.severityRationale,
        p_provider: 'whatsapp-deterministic',
        p_model: 'none',
        p_prompt_version: 'v1.1-whatsapp',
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
      return twimlResponse(
        'Sorry, we could not log your complaint right now due to a temporary issue. Please try again in a few minutes.'
      );
    }

    if (mediaUrl0 && isHttpUrl(mediaUrl0)) {
      const storedMediaUrl = await persistWhatsAppMediaUrl(
        mediaUrl0,
        mediaContentType0,
        trackingCode
      );
      const { error: evidenceError } = await adminClient.from('report_evidence').insert({
        report_id: reportId,
        type: 'url',
        external_url: storedMediaUrl,
        mime_type: mediaContentType0 || 'image/jpeg',
      });

      if (evidenceError) {
        console.warn('WhatsApp media evidence persistence warning:', evidenceError);
      }
    }

    const receivedItems: string[] = [];
    if (mediaUrl0) {
      receivedItems.push(hasPhoto ? 'Photo received' : 'Media attachment received');
    }
    if (pinCoordinates) {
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
      lines.push('Tip: Next time, you can also attach a photo or share a location pin.');
    }

    const appBaseUrl = getAppBaseUrl();
    if (appBaseUrl) {
      lines.push(`Track status: ${appBaseUrl}/track/${encodeURIComponent(trackingCode)}`);
    }

    return twimlResponse(lines.join('\n'));
  } catch (error: unknown) {
    console.error('Unexpected WhatsApp webhook error:', error);
    return twimlResponse(
      'Sorry, we could not log your complaint right now due to a temporary issue. Please try again in a few minutes.'
    );
  }
}
