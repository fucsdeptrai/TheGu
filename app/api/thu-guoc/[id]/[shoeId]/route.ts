import { shoes } from '../../../../catalog';
import { customShoeId, jobIdPattern } from '../../../../thu-guoc/contracts';
import { tryOnError, tryOnOwner, tryOnSameOrigin, tryOnWorker } from '../../../../thu-guoc/server';

type Context = { params: Promise<{ id: string; shoeId: string }> };

async function result(request: Request, { params }: Context) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;
  const { id, shoeId } = await params;
  if (!jobIdPattern.test(id) || (shoeId !== customShoeId && !shoes.some(shoe => shoe.id === shoeId))) {
    return tryOnError('not_found', 404);
  }
  if (request.method === 'POST') {
    if (!tryOnSameOrigin(request)) return tryOnError('forbidden', 403);
    return tryOnWorker(owner.id, `/jobs/${id}/${shoeId}`, {
      method: 'POST',
      headers: { 'X-Community-Author': Buffer.from(owner.authorName).toString('base64url') },
    });
  }
  const local = new URL(request.url).searchParams.get('local') === '1';
  return tryOnWorker(owner.id, `/jobs/${id}/${shoeId}${local ? '?local=1' : ''}`, { redirect: local ? 'error' : 'manual' });
}

export const GET = result;
export const POST = result;
