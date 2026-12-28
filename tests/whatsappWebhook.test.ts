import { GET, POST } from '@/app/api/whatsapp/route';
import { generateWhatsAppTrackingCode } from '@/features/reporting/domain/generateTrackingCode';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import twilio from 'twilio';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUploadImageToCloudinary = vi.fn();
vi.mock('@/features/reporting/infrastructure/cloudinary.service', () => ({
  uploadImageToCloudinary: (...args: unknown[]) => mockUploadImageToCloudinary(...args),
}));

const mockRpc = vi.fn();
const mockInsert = vi.fn();
const mockContactMaybeSingle = vi.fn();
const mockUpdateReportMaybeSingle = vi.fn();
const mockFrom = vi.fn((table: string) => {
  if (table === 'report_contacts') {
    return {
      select: () => ({
        eq: () => ({
          gte: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: mockContactMaybeSingle,
              }),
            }),
          }),
        }),
      }),
    };
  }
  if (table === 'reports') {
    return {
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: mockUpdateReportMaybeSingle,
          }),
        }),
      }),
    };
  }
  return { insert: mockInsert };
});

vi.mock('@/shared/infrastructure/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc: mockRpc,
    from: mockFrom,
  }),
}));

const TEST_AUTH_TOKEN = 'test_auth_token_12345';
const TEST_APP_URL = 'https://example.ngrok-free.app';
const WEBHOOK_URL = `${TEST_APP_URL}/api/whatsapp`;

function buildWebhookRequest(
  params: Record<string, string>,
  options: { signature?: string; signWithToken?: string; url?: string } = {}
): NextRequest {
  const body = new URLSearchParams(params).toString();
  const headers = new Headers({
    'content-type': 'application/x-www-form-urlencoded',
  });

  if (options.signature !== undefined) {
    headers.set('x-twilio-signature', options.signature);
  } else if (options.signWithToken) {
    const signature = twilio.getExpectedTwilioSignature(
      options.signWithToken,
      options.url ?? WEBHOOK_URL,
      params
    );
    headers.set('x-twilio-signature', signature);
  }

  return new NextRequest(options.url ?? WEBHOOK_URL, {
    method: 'POST',
    headers,
    body,
  });
}

describe('WhatsApp Twilio Webhook Route', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TWILIO_AUTH_TOKEN = TEST_AUTH_TOKEN;
    process.env.NEXT_PUBLIC_APP_URL = TEST_APP_URL;
    delete process.env.SKIP_TWILIO_VALIDATION;
    vi.stubEnv('NODE_ENV', 'test');
    mockRpc.mockResolvedValue({ data: 'report-uuid-123', error: null });
    mockInsert.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllEnvs();
  });

  it('generates NM-XXXX tracking codes without ambiguous characters', () => {
    const code = generateWhatsAppTrackingCode();
    expect(code).toMatch(/^NM-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  });

  it('returns 403 when x-twilio-signature header is missing', async () => {
    const req = buildWebhookRequest({
      From: 'whatsapp:+919876543210',
      Body: 'Large pothole near Rajapeth square',
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('returns 403 when x-twilio-signature header is invalid', async () => {
    const req = buildWebhookRequest(
      {
        From: 'whatsapp:+919876543210',
        Body: 'Large pothole near Rajapeth square',
      },
      { signature: 'invalid-signature' }
    );

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('skips validation only in development when SKIP_TWILIO_VALIDATION=true', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    process.env.SKIP_TWILIO_VALIDATION = 'true';

    const req = buildWebhookRequest({
      From: 'whatsapp:+919876543210',
      Body: 'Water pipe burst near Gadge Nagar',
    });

    const res = await POST(req);
    const xml = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/xml');
    expect(xml).toContain('NM-');
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it('does not skip validation in production even when SKIP_TWILIO_VALIDATION=true', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    process.env.SKIP_TWILIO_VALIDATION = 'true';

    const req = buildWebhookRequest({
      From: 'whatsapp:+919876543210',
      Body: 'Water pipe burst near Gadge Nagar',
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('replies with a prompt TwiML when body is empty and no media is attached', async () => {
    const req = buildWebhookRequest(
      {
        From: 'whatsapp:+919876543210',
        Body: '   ',
      },
      { signWithToken: TEST_AUTH_TOKEN }
    );

    const res = await POST(req);
    const xml = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/xml');
    expect(xml).toContain('<Response><Message>');
    expect(xml.toLowerCase()).toContain('describe');
    expect(xml.toLowerCase()).toContain('photo');
    expect(xml.toLowerCase()).toContain('location');
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('saves complaint, evidence, and location pin and returns confirmation TwiML', async () => {
    const params = {
      From: 'whatsapp:+919876543210',
      Body: 'Deep pothole near Irwin Square',
      MediaUrl0: 'https://api.twilio.com/media/sample-image.jpg',
      MediaContentType0: 'image/jpeg',
      Latitude: '20.9343',
      Longitude: '77.7521',
    };

    const req = buildWebhookRequest(params, { signWithToken: TEST_AUTH_TOKEN });
    const res = await POST(req);
    const xml = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/xml');
    expect(mockRpc).toHaveBeenCalledTimes(1);

    const [rpcName, rpcArgs] = mockRpc.mock.calls[0];
    expect(rpcName).toBe('create_citizen_report_transaction');
    expect(rpcArgs.p_tracking_code).toMatch(/^NM-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(rpcArgs.p_contact_phone).toBe('+919876543210');
    expect(rpcArgs.p_consent_contact).toBe(true);
    expect(rpcArgs.p_latitude).toBeCloseTo(20.9343);
    expect(rpcArgs.p_longitude).toBeCloseTo(77.7521);

    expect(mockFrom).toHaveBeenCalledWith('report_evidence');
    expect(mockInsert).toHaveBeenCalledWith({
      report_id: 'report-uuid-123',
      type: 'url',
      external_url: 'https://api.twilio.com/media/sample-image.jpg',
      mime_type: 'image/jpeg',
    });

    expect(xml).toContain(`Tracking ID: ${rpcArgs.p_tracking_code}`);
    expect(xml).toContain('Photo received');
    expect(xml).toContain('Location pin received');
    expect(xml).toContain(`${TEST_APP_URL}/track/${rpcArgs.p_tracking_code}`);
  });

  it('accepts media-only complaints and pads short descriptions to meet DB constraint', async () => {
    const req = buildWebhookRequest(
      {
        From: 'whatsapp:+919876543210',
        Body: '',
        MediaUrl0: 'https://api.twilio.com/media/photo-only.png',
        MediaContentType0: 'image/png',
      },
      { signWithToken: TEST_AUTH_TOKEN }
    );

    const res = await POST(req);
    const xml = await res.text();

    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    const [, rpcArgs] = mockRpc.mock.calls[0];
    expect(rpcArgs.p_description.length).toBeGreaterThanOrEqual(10);
    expect(xml).toContain('Photo received');
  });

  it('returns polite TwiML error message when database save fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: '50000', message: 'Database unavailable' },
    });

    const req = buildWebhookRequest(
      {
        From: 'whatsapp:+919876543210',
        Body: 'Streetlight broken near Camp Area',
      },
      { signWithToken: TEST_AUTH_TOKEN }
    );

    const res = await POST(req);
    const xml = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/xml');
    expect(xml).toContain('<Response><Message>');
    expect(xml.toLowerCase()).toContain('sorry');
    errorSpy.mockRestore();
  });

  it('accepts root-rewritten Twilio webhooks signed against the base URL', async () => {
    for (const signedRootUrl of [TEST_APP_URL, `${TEST_APP_URL}/`]) {
      const params = {
        From: 'whatsapp:+919876543210',
        Body: 'Garbage not picked up near Rajapeth',
      };
      const signature = twilio.getExpectedTwilioSignature(TEST_AUTH_TOKEN, signedRootUrl, params);
      const req = new NextRequest(WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          'x-twilio-signature': signature,
          'x-twilio-root-rewrite': '1',
        },
        body: new URLSearchParams(params).toString(),
      });

      const res = await POST(req);
      const xml = await res.text();

      expect(res.status).toBe(200);
      expect(xml).toContain('Tracking ID: NM-');
    }
  });

  it('attaches a follow-up WhatsApp location pin to the sender recent report', async () => {
    mockContactMaybeSingle.mockResolvedValueOnce({
      data: { report_id: 'report-uuid-123', created_at: new Date().toISOString() },
      error: null,
    });
    mockUpdateReportMaybeSingle.mockResolvedValueOnce({
      data: { tracking_code: 'NM-ABCD' },
      error: null,
    });

    const req = buildWebhookRequest(
      {
        From: 'whatsapp:+919876543210',
        Body: '',
        Latitude: '20.9343',
        Longitude: '77.7521',
      },
      { signWithToken: TEST_AUTH_TOKEN }
    );

    const res = await POST(req);
    const xml = await res.text();

    expect(res.status).toBe(200);
    expect(xml).toContain('Location pin attached to your complaint!');
    expect(xml).toContain('Tracking ID: NM-ABCD');
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe('Meta WhatsApp Cloud API Webhook Route', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = TEST_APP_URL;
    process.env.WHATSAPP_VERIFY_TOKEN = 'verify_secret_123';
    process.env.WHATSAPP_ACCESS_TOKEN = 'meta_access_token_xyz';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '123456789012345';
    process.env.WHATSAPP_APP_SECRET = 'meta_app_secret_abc';
    process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    process.env.CLOUDINARY_API_KEY = 'demo-key';
    process.env.CLOUDINARY_API_SECRET = 'demo-secret';
    mockRpc.mockResolvedValue({ data: 'report-uuid-meta', error: null });
    mockInsert.mockResolvedValue({ error: null });
    mockUploadImageToCloudinary.mockResolvedValue({
      url: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/wa-photo.jpg',
      publicId: 'wa-photo',
    });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
  });

  function signMetaPayload(rawBody: string): string {
    return (
      'sha256=' +
      crypto
        .createHmac('sha256', process.env.WHATSAPP_APP_SECRET!)
        .update(rawBody)
        .digest('hex')
    );
  }

  function buildMetaPostRequest(payload: unknown, signatureOverride?: string): NextRequest {
    const rawBody = JSON.stringify(payload);
    return new NextRequest(WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signatureOverride ?? signMetaPayload(rawBody),
      },
      body: rawBody,
    });
  }

  it('verifies Meta webhook GET handshake with matching verify token', async () => {
    const req = new NextRequest(
      `${WEBHOOK_URL}?hub.mode=subscribe&hub.verify_token=verify_secret_123&hub.challenge=challenge_42`,
      { method: 'GET' }
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('challenge_42');
  });

  it('rejects Meta webhook GET handshake with mismatched verify token', async () => {
    const req = new NextRequest(
      `${WEBHOOK_URL}?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=challenge_42`,
      { method: 'GET' }
    );
    const res = await GET(req);
    expect(res.status).toBe(403);
  });

  it('rejects Meta webhook POST when x-hub-signature-256 is invalid', async () => {
    const req = buildMetaPostRequest({ entry: [] }, 'sha256=deadbeef');
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it('acknowledges status-only Meta webhook payloads without creating reports', async () => {
    const req = buildMetaPostRequest({
      entry: [
        {
          changes: [{ value: { statuses: [{ id: 'wamid.1', status: 'delivered' }] } }],
        },
      ],
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('saves Meta text complaint and sends custom Tracking ID reply via Graph API', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    global.fetch = fetchMock;

    const req = buildMetaPostRequest({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    id: 'wamid.text1',
                    from: '919876543210',
                    type: 'text',
                    text: { body: 'Huge pothole near Rajapeth square' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    const [, rpcArgs] = mockRpc.mock.calls[0];
    expect(rpcArgs.p_tracking_code).toMatch(/^NM-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(rpcArgs.p_contact_phone).toBe('+919876543210');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [sendUrl, sendInit] = fetchMock.mock.calls[0];
    expect(sendUrl).toContain('/123456789012345/messages');
    const sentPayload = JSON.parse(String(sendInit.body));
    expect(sentPayload.to).toBe('919876543210');
    expect(sentPayload.text.body).toContain(`Tracking ID: ${rpcArgs.p_tracking_code}`);
    expect(sentPayload.text.body).toContain(`${TEST_APP_URL}/track/${rpcArgs.p_tracking_code}`);
  });

  it('downloads Meta image, uploads to Cloudinary, stores CDN URL, and confirms photo', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void init;
      const url = String(input);
      if (url.includes('/media-123')) {
        return new Response(
          JSON.stringify({
            url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123',
            mime_type: 'image/jpeg',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('fbsbx.com')) {
        return new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        });
      }
      return new Response('{}', { status: 200 });
    });
    global.fetch = fetchMock;

    const req = buildMetaPostRequest({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    id: 'wamid.img1',
                    from: '919876543210',
                    type: 'image',
                    image: {
                      id: 'media-123',
                      mime_type: 'image/jpeg',
                      caption: 'Broken streetlight near Camp Area',
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockUploadImageToCloudinary).toHaveBeenCalledTimes(1);
    expect(mockInsert).toHaveBeenCalledWith({
      report_id: 'report-uuid-meta',
      type: 'url',
      external_url: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/wa-photo.jpg',
      mime_type: 'image/jpeg',
    });

    const sendCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/messages'));
    expect(sendCall).toBeTruthy();
    const sentPayload = JSON.parse(String(sendCall?.[1]?.body));
    expect(sentPayload.text.body).toContain('Photo received');
  });

  it('attaches standalone Meta location pin to the sender recent complaint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    global.fetch = fetchMock;
    mockContactMaybeSingle.mockResolvedValueOnce({
      data: { report_id: 'report-uuid-meta', created_at: new Date().toISOString() },
      error: null,
    });
    mockUpdateReportMaybeSingle.mockResolvedValueOnce({
      data: { tracking_code: 'NM-WXYZ' },
      error: null,
    });

    const req = buildMetaPostRequest({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    id: 'wamid.loc1',
                    from: '919876543210',
                    type: 'location',
                    location: {
                      latitude: 20.9343,
                      longitude: 77.7521,
                      name: 'Irwin Square',
                      address: 'Amravati',
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockRpc).not.toHaveBeenCalled();

    const sentPayload = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(sentPayload.text.body).toContain('Location pin attached to your complaint!');
    expect(sentPayload.text.body).toContain('Tracking ID: NM-WXYZ');
  });
});
