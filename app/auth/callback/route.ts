import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getAuthConfig } from '../config';
import { outfitReturnCookie, readTryOnReturnCookie, tryOnReturnQuery, tryOnReturnUrl } from '../outfit-return';
import { googleSignInCookiePath, googleSignInStartedCookie, quizInviteCookie } from '../quiz-invite';

export async function GET(request: NextRequest) {
  const config = getAuthConfig();
  const returnKey = readTryOnReturnCookie(request.cookies.get(outfitReturnCookie)?.value);
  const failure = `/dang-nhap?${new URLSearchParams({ loi: 'google', ...tryOnReturnQuery(returnKey) })}`;
  const code = request.nextUrl.searchParams.get('code');
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: returnKey ? tryOnReturnUrl(returnKey) : '/', 'Cache-Control': 'private, no-store' },
  });

  if (config && returnKey) {
    response.cookies.set(outfitReturnCookie, '', {
      ...config.cookieOptions, path: googleSignInCookiePath, sameSite: 'lax', httpOnly: true, maxAge: 0,
    });
  }
  if (!code || !config) {
    response.headers.set('Location', failure);
    return response;
  }

  const client = createServerClient(config.url, config.key, {
    cookieOptions: config.cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies, headers) {
        for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  const startedAt = Number(request.cookies.get(googleSignInStartedCookie)?.value);
  if (Number.isFinite(startedAt)) {
    response.cookies.set(googleSignInStartedCookie, '', {
      ...config.cookieOptions,
      path: googleSignInCookiePath,
      sameSite: 'lax',
      maxAge: 0,
    });
  }

  if (error) {
    response.headers.set('Location', failure);
  } else if (data.user && startedAt > 0 && Date.parse(data.user.created_at) >= startedAt) {
    response.cookies.set(quizInviteCookie(data.user.id), '1', {
      ...config.cookieOptions,
      path: '/',
      sameSite: 'lax',
      maxAge: 365 * 24 * 60 * 60,
    });
  }
  return response;
}
