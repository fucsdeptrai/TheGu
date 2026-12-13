import { randomUUID } from 'node:crypto';
import { createServiceClient } from '../auth/service';
import { isCloudflareModel, type CloudflareModel } from './cloudflare-models';
import { defaultTryOnSettings, validTryOnSettings, type TryOnSettings } from './contracts';

export const hostedImageLimit = 4_000_000;
export const privateHeaders = { 'Cache-Control': 'private, no-store' };
const unavailable = () => Response.json({ error: 'unavailable' }, { status: 503, headers: privateHeaders });
const notFound = () => Response.json({ error: 'not_found' }, { status: 404, headers: privateHeaders });

export function useHostedTryOn() {
  return process.env.VERCEL === '1' || Boolean(createServiceClient());
}

export async function hostedTryOnSettings() {
  const db = createServiceClient();
  if (!db) return null;
  const { data, error } = await db.from('try_on_cloud_settings').select('settings, worker_seen_at').eq('id', 1).single();
  if (error) return null;
  const settings = data.settings === null ? defaultTryOnSettings(process.env.TRY_ON_ENABLED === 'true') : data.settings;
  return validTryOnSettings(settings) ? { settings, online: Date.now() - Date.parse(data.worker_seen_at ?? '') < 90_000 } : null;
}

export async function hostedCloudflareConfig() {
  const db = createServiceClient();
  if (!db) return null;
  const { data, error } = await db.from('try_on_cloud_settings')
    .select('cloudflare_account,cloudflare_model').eq('id', 1).single();
  if (error) return null;
  return {
    account: data.cloudflare_account ?? '',
    model: isCloudflareModel(data.cloudflare_model) ? data.cloudflare_model : null,
  };
}

export async function saveHostedCloudflareConfig(account: string, model: CloudflareModel, token: string | null) {
  const db = createServiceClient();
  if (!db) return false;
  const { data, error } = await db.rpc('try_on_save_cloudflare', {
    p_account: account, p_model: model, p_token: token,
  });
  return !error && data === true;
}

export async function saveHostedTryOnSettings(settings: TryOnSettings) {
  const db = createServiceClient();
  if (!db) return false;
  const { error } = await db.from('try_on_cloud_settings').update({ settings }).eq('id', 1);
  return !error;
}

export async function queueHostedTryOn(input: {
  owner: string;
  requestId: string;
  regenerate: boolean;
  shoeIds: string | null;
  priorities: string[];
  note: string;
  photo: File;
  shoePhoto: File | null;
  outfitPhoto: File | null;
  settings: TryOnSettings;
  cloudflareModel: CloudflareModel | null;
}) {
  const db = createServiceClient();
  if (!db) return unavailable();
  const files = [{ name: 'input-photo', file: input.photo }];
  const reference = input.outfitPhoto ?? input.shoePhoto;
  if (reference) files.push({ name: 'input-reference', file: reference });
  if (files.some(({ file }) => file.size > hostedImageLimit)) {
    return Response.json({ error: 'photo_too_large' }, { status: 413, headers: privateHeaders });
  }

  const inputs = await Promise.all(files.map(async ({ name, file }) => ({
    name, mime: file.type, data: Buffer.from(await file.arrayBuffer()).toString('base64'),
  })));
  const { data, error } = await db.rpc('try_on_cloud_enqueue', {
    p_id: randomUUID(), p_owner: input.owner, p_request: input.requestId,
    p_kind: input.outfitPhoto ? 'outfit' : 'shoe',
    p_fields: {
      shoeIds: input.shoeIds, priorities: input.priorities.join(','), note: input.note,
      settings: input.settings, regenerate: input.regenerate,
      ...(input.cloudflareModel && { cloudflareModel: input.cloudflareModel }),
    },
    p_inputs: inputs,
  });
  if (error || ![202, 409, 410, 503].includes(data?.status)) return unavailable();
  const { status, ...body } = data;
  return Response.json(body, { status, headers: privateHeaders });
}

export async function readHostedTryOnJob(owner: string, id: string) {
  const db = createServiceClient();
  if (!db) return unavailable();
  const { data, error } = await db.from('try_on_cloud_jobs').select('id,kind,state,slots,expires_at,error,source_id,lease_until,cloudflareModel:fields->>cloudflareModel')
    .eq('id', id).eq('owner', owner).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) return unavailable();
  if (!data) return notFound();
  return Response.json({
    id: data.id, kind: data.kind, status: data.state, slots: data.slots, error: data.error, sourceId: data.source_id ?? data.id,
    expiresAt: data.state === 'done' ? Date.parse(data.expires_at) : null,
    startCloudflare: isCloudflareModel(data.cloudflareModel) && data.state !== 'done' &&
      (!data.lease_until || Date.parse(data.lease_until) <= Date.now()),
  }, { headers: privateHeaders });
}

async function imageResponse(db: NonNullable<ReturnType<typeof createServiceClient>>, jobId: string, name: string) {
  const { data, error } = await db.from('try_on_cloud_images').select('mime,bytes').eq('job_id', jobId).eq('name', name).maybeSingle();
  if (error) return unavailable();
  if (!data) return notFound();
  const bytes = Buffer.from(data.bytes.slice(2), 'hex');
  return new Response(bytes, { headers: {
    ...privateHeaders, 'Content-Type': data.mime, 'Content-Length': String(bytes.length), 'X-Content-Type-Options': 'nosniff',
  } });
}

export async function readHostedTryOnImage(owner: string, jobId: string, shoeId: string) {
  const db = createServiceClient();
  if (!db) return unavailable();
  const { data, error } = await db.from('try_on_cloud_jobs').select('id').eq('id', jobId).eq('owner', owner)
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) return unavailable();
  if (!data) return notFound();
  return imageResponse(db, jobId, 'result-' + shoeId);
}

export async function readHostedTryOnInput(jobId: string, lease: string, name: string) {
  const db = createServiceClient();
  if (!db) return unavailable();
  const { data, error } = await db.from('try_on_cloud_jobs').select('id').eq('id', jobId)
    .eq('lease', lease).eq('state', 'running').gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) return unavailable();
  if (!data) return notFound();
  return imageResponse(db, jobId, name);
}
