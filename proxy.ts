import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getAuthConfig } from './app/auth/config';
import { chooseExplorePhoto, explorePhotoCookie } from './app/explore-photos';

export async function proxy(request: NextRequest) {
  const config = getAuthConfig();
  const destination = request.headers.get('sec-fetch-dest');
  const documentRequest = destination === 'document' || (destination === null && !request.headers.has('rsc'));
  const photoId = request.method === 'GET' && request.nextUrl.pathname === '/' && documentRequest
    ? chooseExplorePhoto(request.cookies.get(explorePhotoCookie)?.value)
    : undefined;
  if (photoId) request.cookies.set(explorePhotoCookie, photoId);
  let response = NextResponse.next({ request });
  if (photoId) response.cookies.set(explorePhotoCookie, photoId, { httpOnly: true, sameSite: 'lax', path: '/' });
  if (!config) return response;

  const client = createServerClient(config.url, config.key, {
    cookieOptions: config.cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies, headers) {
        for (const { name, value } of cookies) request.cookies.set(name, value);
        const updated = NextResponse.next({ request });
        for (const cookie of response.cookies.getAll()) updated.cookies.set(cookie);
        for (const name of ['cache-control', 'expires', 'pragma']) {
          const value = response.headers.get(name);
          if (value) updated.headers.set(name, value);
        }
        for (const { name, value, options } of cookies) updated.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) updated.headers.set(name, value);
        response = updated;
      },
    },
  });
  await client.auth.getClaims();
  return response;
}

export const config = { matcher: ['/', '/phoi-gu', '/thu-guoc', '/dang-nhap', '/quan-tri'] };
