import { shoes } from '../../../../catalog';
import { jobIdPattern } from '../../../../thu-guoc/contracts';
import { tryOnError, tryOnOwner, tryOnWorker } from '../../../../thu-guoc/server';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; shoeId: string }> }) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;
  const { id, shoeId } = await params;
  if (!jobIdPattern.test(id) || !shoes.some(shoe => shoe.id === shoeId)) {
    return tryOnError('not_found', 404);
  }
  return tryOnWorker(owner.id, `/jobs/${id}/${shoeId}`);
}
