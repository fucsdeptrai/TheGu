import { jobIdPattern } from '../../../thu-guoc/contracts';
import { tryOnError, tryOnOwner, tryOnWorker } from '../../../thu-guoc/server';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;
  const { id } = await params;
  if (!jobIdPattern.test(id)) return tryOnError('not_found', 404);
  return tryOnWorker(owner.id, `/jobs/${id}`);
}
