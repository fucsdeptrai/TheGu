import { after } from 'next/server';
import { explorePostStates } from '../../../community-server';
import { jobIdPattern, type TryOnJob } from '../../../thu-guoc/contracts';
import { runHostedCloudflare } from '../../../thu-guoc/hosted-cloudflare';
import { readHostedTryOnJob, useHostedTryOn } from '../../../thu-guoc/hosted';
import { tryOnError, tryOnOwner, tryOnWorker } from '../../../thu-guoc/server';

export const maxDuration = 300;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;
  const { id } = await params;
  if (!jobIdPattern.test(id)) return tryOnError('not_found', 404);
  const response = await (useHostedTryOn() ? readHostedTryOnJob(owner.id, id) : tryOnWorker(owner.id, `/jobs/${id}`));
  if (!response.ok) return response;
  const { sourceId, startCloudflare, ...job }: TryOnJob & { sourceId?: string; startCloudflare?: boolean } = await response.json();
  if (startCloudflare) {
    const ownerId = owner.id;
    after(() => runHostedCloudflare(ownerId, id));
  }
  const states = await explorePostStates(sourceId ?? id, owner.id);
  for (const slot of job.slots) {
    const state = states?.get(slot.shoeId);
    slot.published = state === 'published';
    slot.removed = state === 'removed';
  }
  return Response.json(job, { headers: response.headers });
}
