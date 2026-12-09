import { explorePostStates } from '../../../community-server';
import { jobIdPattern, type TryOnJob } from '../../../thu-guoc/contracts';
import { readHostedTryOnJob, useHostedTryOn } from '../../../thu-guoc/hosted';
import { tryOnError, tryOnOwner, tryOnWorker } from '../../../thu-guoc/server';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;
  const { id } = await params;
  if (!jobIdPattern.test(id)) return tryOnError('not_found', 404);
  const response = await (useHostedTryOn() ? readHostedTryOnJob(owner.id, id) : tryOnWorker(owner.id, `/jobs/${id}`));
  if (!response.ok) return response;
  const { sourceId, ...job }: TryOnJob & { sourceId?: string } = await response.json();
  const states = await explorePostStates(sourceId ?? id, owner.id);
  for (const slot of job.slots) {
    const state = states?.get(slot.shoeId);
    slot.published = state === 'published';
    slot.removed = state === 'removed';
  }
  return Response.json(job, { headers: response.headers });
}
