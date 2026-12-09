import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createServiceClient } from '../../../auth/service';
import { shoes } from '../../../catalog';
import { customShoeId, jobIdPattern, type TryOnJob } from '../../../thu-guoc/contracts';
import { hostedImageLimit, privateHeaders, readHostedTryOnInput } from '../../../thu-guoc/hosted';
import { tryOnError } from '../../../thu-guoc/server';
import { getWorkerConnection, validWorkerToken } from '../../../thu-guoc/worker-connection';

const shoeIds = new Set<string>([...shoes.map(shoe => shoe.id), customShoeId]);
const slotStates = new Set(['pending', 'running', 'ready', 'failed']);

function json(data: unknown) {
  return Response.json(data, { headers: privateHeaders });
}

async function authenticate(request: Request) {
  const configured = process.env.TRY_ON_WORKER_TOKEN;
  const token = configured && validWorkerToken(configured) ? configured : (await getWorkerConnection()).connection?.token;
  const supplied = Buffer.from(request.headers.get('Authorization') ?? '');
  const expected = Buffer.from('Bearer ' + (token ?? ''));
  if (!token || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return tryOnError('forbidden', 403);
  }
  return createServiceClient() ?? tryOnError('unavailable', 503);
}

export async function GET(request: Request) {
  const db = await authenticate(request);
  if (db instanceof Response) return db;
  const params = new URL(request.url).searchParams;
  const id = params.get('id') ?? '';
  const lease = params.get('lease') ?? '';
  const input = params.get('input') ?? '';
  if (!jobIdPattern.test(id) || !jobIdPattern.test(lease) || !['input-photo', 'input-reference'].includes(input)) {
    return tryOnError('not_found', 404);
  }
  return readHostedTryOnInput(id, lease, input);
}

export async function POST(request: Request) {
  const db = await authenticate(request);
  if (db instanceof Response) return db;
  const params = new URL(request.url).searchParams;
  if (params.get('claim') === '1') {
    const { data, error } = await db.rpc('try_on_cloud_claim', { p_lease: randomUUID() });
    return error ? tryOnError('unavailable', 503) : json(data);
  }

  const id = params.get('id') ?? '';
  const lease = params.get('lease') ?? '';
  if (!jobIdPattern.test(id) || !jobIdPattern.test(lease)) return tryOnError('not_found', 404);

  const update: Partial<TryOnJob> & { sourceId?: string | null } | null = await request.json().catch(() => null);
  if (!update || !['running', 'done'].includes(update.status ?? '') || !Array.isArray(update.slots) ||
      update.slots.length > shoeIds.size || update.slots.some(slot => !slot || !shoeIds.has(slot.shoeId) || !slotStates.has(slot.status)) ||
      (update.sourceId != null && !jobIdPattern.test(update.sourceId)) ||
      (update.error != null && (typeof update.error !== 'string' || update.error.length > 64)) ||
      (update.expiresAt != null && (!Number.isSafeInteger(update.expiresAt) || update.expiresAt < 0 || update.expiresAt > 8.64e15))) {
    return tryOnError('invalid_job', 400);
  }

  const { data, error } = await db.rpc('try_on_cloud_update', {
    p_id: id, p_lease: lease, p_source: update.sourceId ?? null, p_done: update.status === 'done',
    p_slots: update.slots.map(({ shoeId, status }) => ({ shoeId, status, published: false, removed: false })),
    p_expires_at: update.expiresAt == null ? null : new Date(update.expiresAt).toISOString(), p_error: update.error ?? null,
  });
  if (error) return tryOnError('unavailable', 503);
  return data ? json({ ok: true }) : tryOnError('not_found', 404);
}

export async function PUT(request: Request) {
  const db = await authenticate(request);
  if (db instanceof Response) return db;
  const params = new URL(request.url).searchParams;
  const id = params.get('id') ?? '';
  const lease = params.get('lease') ?? '';
  const shoeId = params.get('shoe') ?? '';
  if (!jobIdPattern.test(id) || !jobIdPattern.test(lease) || !shoeIds.has(shoeId)) return tryOnError('not_found', 404);
  if (request.headers.get('Content-Type') !== 'image/webp' || Number(request.headers.get('Content-Length')) > hostedImageLimit) {
    return tryOnError('invalid_photo', 400);
  }
  const bytes = Buffer.from(await request.arrayBuffer());
  if (!bytes.length || bytes.length > hostedImageLimit) return tryOnError('photo_too_large', 413);
  const { data, error } = await db.rpc('try_on_cloud_save_image', {
    p_id: id, p_lease: lease, p_name: 'result-' + shoeId, p_bytes: bytes.toString('base64'),
  });
  if (error) return tryOnError('unavailable', 503);
  return data ? json({ ok: true }) : tryOnError('not_found', 404);
}
