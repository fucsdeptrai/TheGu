import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getAuthConfig } from '../config';

export async function GET(request: NextRequest) {
  const config = getAuthConfig();
  const failure = '/dang-nhap?loi=google';
  const code = request.nextUrl.searchParams.get('code');
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: '/', 'Cache-Control': 'private, no-store' },
  });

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
  const { error } = await client.auth.exchangeCodeForSession(code);
  if (error) response.headers.set('Location', failure);
  return response;
}
