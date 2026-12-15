import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createServiceClient } from '../auth/service';
import { shoes, shoeImage } from '../catalog';
import { CloudflareImageError, generateCloudflareTryOn } from '../../scripts/try-on-cloudflare.mjs';
import { isCloudflareModel } from './cloudflare-models';
import { customShoeId, parseTryOnPriorities, type TryOnJob, type TryOnShoeId } from './contracts';
import { readHostedTryOnInput } from './hosted';

const publicDir = join(process.cwd(), 'public');

export function hostedShoeIds(selection: string | null, custom: boolean, outfit: boolean): TryOnShoeId[] | null {
  const ids = selection === null ? shoes.map(shoe => shoe.id) : selection === '' ? [] : selection.split(',');
  if ((!ids.length && !custom) || new Set(ids).size !== ids.length ||
      ids.some(id => !shoes.some(shoe => shoe.id === id)) || (outfit && (selection === null || ids.length !== 1))) return null;
  return [...ids, ...(custom ? [customShoeId] : [])] as TryOnShoeId[];
}

export async function runHostedCloudflare(owner: string, id: string) {
  const db = createServiceClient();
  if (!db) return;
  const lease = randomUUID();
  const claim = await db.rpc('try_on_claim_cloudflare', { p_id: id, p_owner: owner, p_lease: lease }).maybeSingle();
  if (claim.error) {
    console.error('Thử guốc: chưa nhận được lượt Cloudflare.');
    return;
  }
  const job = claim.data as { kind: 'shoe' | 'outfit'; fields: Record<string, unknown>; slots: TryOnJob['slots'] } | null;
  if (!job) return;

  let slots = job.slots;
  const update = async (done: boolean, error: string | null = null) => {
    const result = await db.rpc('try_on_cloud_update', {
      p_id: id, p_lease: lease, p_source: null, p_slots: slots, p_done: done,
      p_expires_at: null, p_error: error,
    });
    return !result.error && result.data === true;
  };

  try {
    const outfit = job.kind === 'outfit';
    const reference = await readHostedTryOnInput(id, lease, 'input-reference');
    if (reference.status !== 404 && !reference.ok) throw new Error('Could not load reference');
    const ids = hostedShoeIds(job.fields.shoeIds as string | null, !outfit && reference.ok, outfit);
    if (!ids || (outfit && !reference.ok)) {
      await update(true, outfit ? 'invalid_outfit' : 'invalid_selection');
      return;
    }
    const model = job.fields.cloudflareModel;
    const [photo, credentials, referenceBytes] = await Promise.all([
      readHostedTryOnInput(id, lease, 'input-photo'),
      db.rpc('try_on_read_cloudflare').maybeSingle<{ account: string; token: string }>(),
      reference.ok ? reference.arrayBuffer().then(bytes => Buffer.from(bytes)) : null,
    ]);
    if (!photo.ok || !credentials.data || !isCloudflareModel(model)) throw new Error('Could not load generation inputs');
    const portrait = Buffer.from(await photo.arrayBuffer());
    const priorities = parseTryOnPriorities(job.fields.priorities) ?? [];
    const note = typeof job.fields.note === 'string' ? job.fields.note : '';
    const { account, token } = credentials.data;

    slots = ids.map(shoeId => slots.find(slot => slot.shoeId === shoeId && slot.status === 'ready') ??
      { shoeId, status: 'pending', published: false });
    const pending = slots.filter(slot => slot.status === 'pending');
    if (!await update(false)) return;

    for (let index = 0; index < pending.length; index += 2) {
      await Promise.all(pending.slice(index, index + 2).map(async slot => {
        const product = shoes.find(shoe => shoe.id === slot.shoeId);
        const productReference = product && join(publicDir, shoeImage(product.id));
        const reference = outfit || slot.shoeId === customShoeId ? referenceBytes : productReference;
        try {
          if (!reference || (outfit && !productReference)) throw new Error('Missing reference');
          const image = await generateCloudflareTryOn({
            accountId: account, apiToken: token, model: '@cf/black-forest-labs/flux-2-klein-' + model,
            portrait, shoe: { id: slot.shoeId, name: product ? 'Gót Mộc ' + product.name : 'uploaded footwear', reference, productReference },
            profile: !outfit && slot.shoeId === 're-play' ? join(publicDir, 'got-moc/kham-pha/re-play-net-ve-go.webp') : null,
            kind: job.kind, priorities, note, signal: AbortSignal.timeout(65_000),
          });
          const stored = await db.rpc('try_on_cloud_save_image', {
            p_id: id, p_lease: lease, p_name: 'result-' + slot.shoeId, p_bytes: image.toString('base64'),
          });
          if (stored.error || stored.data !== true) throw new Error('Could not store result');
          slot.status = 'ready';
        } catch (error) {
          slot.status = 'failed';
          const reason = error instanceof CloudflareImageError ? error.message : 'generation or storage error';
          console.error(`Thử guốc Cloudflare: ${slot.shoeId} failed (${reason}).`);
        }
      }));
      if (!await update(false)) return;
    }
    await update(true);
  } catch {
    console.error('Thử guốc: chưa xử lý được lượt Cloudflare.');
    await update(true, 'unavailable');
  }
}
