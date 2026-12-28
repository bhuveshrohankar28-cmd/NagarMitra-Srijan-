import { createAdminClient } from '@/shared/infrastructure/supabase/admin';
import { createServerClientAdapter } from '@/shared/infrastructure/supabase/server';
import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';

function isAllowedTwilioMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'api.twilio.com' ||
      parsed.hostname.endsWith('.twiliocdn.com')
    );
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const reportId = request.nextUrl.searchParams.get('reportId')?.trim();
  if (!reportId) {
    return new Response('Missing reportId parameter.', { status: 400 });
  }

  // Require an authenticated government official session before proxying private evidence
  const supabase = await createServerClientAdapter();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response('Unauthorized.', { status: 401 });
  }

  const adminClient = createAdminClient();
  const { data: evidence, error } = await adminClient
    .from('report_evidence')
    .select('external_url, mime_type')
    .eq('report_id', reportId)
    .not('external_url', 'is', null)
    .limit(1)
    .maybeSingle();

  if (error || !evidence?.external_url) {
    return new Response('Evidence not found.', { status: 404 });
  }

  if (!isAllowedTwilioMediaUrl(evidence.external_url)) {
    return Response.redirect(evidence.external_url, 302);
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!accountSid || !authToken) {
    return new Response('Twilio credentials are not configured.', { status: 500 });
  }

  const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

  try {
    const mediaResponse = await fetch(evidence.external_url, {
      headers: {
        Authorization: `Basic ${basicAuth}`,
      },
      redirect: 'follow',
      cache: 'no-store',
    });

    if (!mediaResponse.ok) {
      return new Response('Unable to fetch media from Twilio.', { status: 502 });
    }

    const contentType =
      mediaResponse.headers.get('content-type') ||
      evidence.mime_type ||
      'image/jpeg';
    const buffer = await mediaResponse.arrayBuffer();

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return new Response('Failed to retrieve media.', { status: 502 });
  }
}
