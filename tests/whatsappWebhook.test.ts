import { POST } from '@/app/api/whatsapp/route';
import { generateWhatsAppTrackingCode } from '@/features/reporting/domain/generateTrackingCode';
import { NextRequest } from 'next/server';
import twilio from 'twilio';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
