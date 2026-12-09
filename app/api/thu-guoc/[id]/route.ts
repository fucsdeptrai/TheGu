import { explorePostStates } from '../../../community-server';
import { jobIdPattern, type TryOnJob } from '../../../thu-guoc/contracts';
import { tryOnError, tryOnOwner, tryOnWorker } from '../../../thu-guoc/server';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;
  const { id } = await params;
  if (!jobIdPattern.test(id)) return tryOnError('not_found', 404);
  const [response, states] = await Promise.all([tryOnWorker(owner.id, `/jobs/${id}`), explorePostStates(id, owner.id)]);
  if (!response.ok || !states) return response;
  const job: TryOnJob = await response.json();
  for (const slot of job.slots) {
    const state = states.get(slot.shoeId);
    slot.published = state === 'published';
    slot.removed = state === 'removed';
  }
  return Response.json(job, { headers: response.headers });
}
