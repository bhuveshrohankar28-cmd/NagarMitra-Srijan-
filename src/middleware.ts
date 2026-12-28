import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from './shared/infrastructure/supabase/config';

export async function middleware(request: NextRequest) {
  // Handle Twilio webhooks mistakenly sent to the root URL ("/") by rewriting to /api/whatsapp
  if (request.nextUrl.pathname === '/') {
    if (request.method === 'POST' && request.headers.has('x-twilio-signature')) {
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-twilio-root-rewrite', '1');
      const url = request.nextUrl.clone();
      url.pathname = '/api/whatsapp';
      return NextResponse.rewrite(url, {
        request: {
          headers: requestHeaders,
        },
      });
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const { supabaseUrl, supabasePublicKey } = getSupabasePublicConfig();

  const supabase = createServerClient(
    supabaseUrl,
    supabasePublicKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Protect all /government/* routes except /government/login
  if (
    request.nextUrl.pathname.startsWith('/government') &&
    !request.nextUrl.pathname.startsWith('/government/login')
  ) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = '/government/login';
      const redirectRes = NextResponse.redirect(url);
      if (request.headers.has('next-action')) {
        redirectRes.headers.set('x-action-redirect', '/government/login');
      }
      return redirectRes;
    }
  }

  // Redirect logged in users away from /government/login to /government/dashboard
  if (request.nextUrl.pathname.startsWith('/government/login') && user) {
    const url = request.nextUrl.clone();
    url.pathname = '/government/dashboard';
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ['/', '/government/:path*'],
};
