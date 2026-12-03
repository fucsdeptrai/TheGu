import { headers } from 'next/headers';
import { getAuthConfig } from '../auth/config';
import { createAuthClient } from '../auth/server';

const cacheHeaders = { 'Cache-Control': 'private, no-store' };
const localHost = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/;
const localOwner = '00000000-0000-4000-8000-000000000001';

export function tryOnEnabled() {
  return process.env.TRY_ON_ENABLED === 'true' && (process.env.TRY_ON_WORKER_TOKEN?.length ?? 0) >= 32;
}

export function tryOnError(error: string, status: number) {
  return Response.json({ error }, { status, headers: cacheHeaders });
}

export async function tryOnLocalMode() {
  if (process.env.NODE_ENV !== 'development' || process.env.TRY_ON_LOCAL_MODE !== 'true' || getAuthConfig()) return false;

  const requestHeaders = await headers();
  const host = requestHeaders.get('host') ?? '';
  const forwardedHost = requestHeaders.get('x-forwarded-host');
  const forwardedFor = requestHeaders.get('x-forwarded-for');
  return localHost.test(host) && (!forwardedHost || forwardedHost === host) &&
    (!forwardedFor || ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(forwardedFor)) &&
    requestHeaders.get('sec-fetch-site') !== 'cross-site';
}

export async function tryOnOwner() {
  const client = await createAuthClient();
  const auth = await client?.auth.getClaims();
  const id = auth?.data?.claims.sub ?? (await tryOnLocalMode() ? localOwner : null);
  if (!id) return tryOnError('login_required', 401);
  if (!tryOnEnabled()) return tryOnError('unavailable', 503);
  return { id };
}

export async function tryOnWorker(owner: string, path: string, init?: RequestInit) {
  const port = process.env.TRY_ON_WORKER_PORT || '3011';
  if (!/^\d{1,5}$/.test(port)) return tryOnError('unavailable', 503);

  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${process.env.TRY_ON_WORKER_TOKEN}`);
  headers.set('X-Try-On-Owner', owner);

  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    const responseHeaders = new Headers(cacheHeaders);
    responseHeaders.set('Content-Type', response.headers.get('Content-Type') ?? 'application/json');
    responseHeaders.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return tryOnError('unavailable', 503);
  }
}
