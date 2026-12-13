import { headers } from 'next/headers';
import { getAuthConfig } from '../auth/config';
import { createAuthClient } from '../auth/server';
import { communityAuthorName } from '../community-contracts';
import { defaultTryOnSettings, validTryOnSettings, type TryOnSettings } from './contracts';
import { hostedTryOnSettings, useHostedTryOn } from './hosted';
import { getWorkerConnection, type WorkerConnection } from './worker-connection';

const cacheHeaders = { 'Cache-Control': 'private, no-store' };
const localHost = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/;
const localOwner = '00000000-0000-4000-8000-000000000001';

export async function getTryOnSettings(connection?: WorkerConnection | null): Promise<TryOnSettings | null> {
  if (connection === undefined && useHostedTryOn()) return (await hostedTryOnSettings())?.settings ?? null;
  const response = await tryOnWorker(null, '/settings', { signal: AbortSignal.timeout(6_000) }, connection);
  const data = response.ok ? await response.json().catch(() => null) : null;
  if (data?.settings === null) return defaultTryOnSettings(process.env.TRY_ON_ENABLED === 'true');
  return validTryOnSettings(data?.settings) ? data.settings : null;
}

export function tryOnError(error: string, status: number) {
  return Response.json({ error }, { status, headers: cacheHeaders });
}

export async function tryOnLocalOwner() {
  if (process.env.NODE_ENV !== 'development' || process.env.TRY_ON_LOCAL_MODE !== 'true' ||
      getAuthConfig() || useHostedTryOn() || process.env.TRY_ON_WORKER_URL) return null;

  const requestHeaders = await headers();
  const host = requestHeaders.get('host') ?? '';
  const forwardedHost = requestHeaders.get('x-forwarded-host');
  const forwardedFor = requestHeaders.get('x-forwarded-for');
  const local = localHost.test(host) && (!forwardedHost || forwardedHost === host) &&
    (!forwardedFor || ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(forwardedFor)) &&
    requestHeaders.get('sec-fetch-site') !== 'cross-site';
  return local ? localOwner : null;
}

export async function tryOnOwner() {
  const client = await createAuthClient();
  const auth = await client?.auth.getClaims();
  const id = auth?.data?.claims.sub ?? await tryOnLocalOwner();
  if (!id) return tryOnError('login_required', 401);
  return { id, authorName: communityAuthorName(auth?.data?.claims.user_metadata?.full_name) };
}

export function tryOnSameOrigin(request: Request) {
  const origin = request.headers.get('Origin');
  const config = getAuthConfig();
  const expectedUrl = new URL(config?.appUrl ?? request.url);
  if (!config) expectedUrl.host = request.headers.get('Host') ?? expectedUrl.host;
  return !origin || origin === expectedUrl.origin;
}

export async function tryOnWorker(owner: string | null, path: string, init?: RequestInit, connection?: WorkerConnection | null) {
  const worker = connection === undefined ? (await getWorkerConnection()).connection : connection;
  if (!worker) return tryOnError('unavailable', 503);

  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${worker.token}`);
  if (owner) headers.set('X-Try-On-Owner', owner);
  const redirect = init?.redirect === 'manual' ? 'manual' : 'error';

  try {
    const response = await fetch(`${worker.origin}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
      redirect,
      signal: init?.signal ?? AbortSignal.timeout(15_000),
    });
    const responseHeaders = new Headers(cacheHeaders);
    if (response.status === 302 && redirect === 'manual') {
      const location = new URL(response.headers.get('Location') ?? '');
      const endpoint = new URL(process.env.TRY_ON_R2_ENDPOINT ?? '');
      if (location.protocol !== 'https:' || location.origin !== endpoint.origin || location.username || location.password) {
        return tryOnError('unavailable', 503);
      }
      responseHeaders.set('Location', location.href);
      responseHeaders.set('Referrer-Policy', 'no-referrer');
      return new Response(null, { status: 302, headers: responseHeaders });
    }
    responseHeaders.set('Content-Type', response.headers.get('Content-Type') ?? 'application/json');
    responseHeaders.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  } catch {
    return tryOnError('unavailable', 503);
  }
}
