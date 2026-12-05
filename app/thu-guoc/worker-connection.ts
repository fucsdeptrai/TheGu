import { createClient } from '@supabase/supabase-js';
import { cache } from 'react';

export type WorkerConnection = { origin: string; token: string };
export type WorkerStorage = 'ready' | 'unconfigured' | 'unavailable';

const table = 'try_on_worker_connection';

function storageKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = storageKey();
  return url && key ? createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  }) : null;
}

export function editableWorkerOrigin(value: string) {
  if (value.length > 300) return null;
  const url = URL.parse(value);
  if (url?.protocol !== 'https:' || url.port || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) return null;
  const tunnel = /^[a-z0-9-]+\.trycloudflare\.com$/.test(url.hostname);
  const trustedHost = process.env.TRY_ON_WORKER_HOST?.trim().toLowerCase();
  return tunnel || url.hostname === trustedHost ? url.origin : null;
}

export function validWorkerToken(token: string) {
  return /^[!-~]{32,256}$/.test(token);
}

function environmentConnection(): WorkerConnection | null {
  const token = process.env.TRY_ON_WORKER_TOKEN;
  if (!token || token.length < 32) return null;
  const remote = process.env.TRY_ON_WORKER_URL;
  if (remote) {
    const url = URL.parse(remote);
    return url?.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
      ? { origin: url.origin, token } : null;
  }
  if (process.env.VERCEL === '1') return null;
  const port = process.env.TRY_ON_WORKER_PORT || '3011';
  return /^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65_535
    ? { origin: `http://127.0.0.1:${port}`, token } : null;
}

export function workerMayBeConfigured() {
  return Boolean((process.env.NEXT_PUBLIC_SUPABASE_URL && storageKey()) || environmentConnection());
}

export const getWorkerConnection = cache(async (): Promise<{ connection: WorkerConnection | null; storage: WorkerStorage }> => {
  const fallback = environmentConnection();
  try {
    const db = database();
    if (!db) return { connection: fallback, storage: 'unconfigured' };
    const { data, error } = await db.from(table).select('origin, token').eq('id', 1)
      .abortSignal(AbortSignal.timeout(5_000)).maybeSingle();
    if (error) return { connection: fallback, storage: 'unavailable' };
    if (typeof data?.origin === 'string' && typeof data.token === 'string') {
      const origin = editableWorkerOrigin(data.origin);
      if (origin && validWorkerToken(data.token)) return { connection: { origin, token: data.token }, storage: 'ready' };
    }
    return { connection: fallback, storage: 'ready' };
  } catch {
    return { connection: fallback, storage: 'unavailable' };
  }
});

export async function storeWorkerConnection(connection: WorkerConnection) {
  try {
    const db = database();
    if (!db) return false;
    const { error } = await db.from(table).upsert({ id: 1, ...connection })
      .abortSignal(AbortSignal.timeout(5_000));
    return !error;
  } catch {
    return false;
  }
}
