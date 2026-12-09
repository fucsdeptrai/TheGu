import { shoes } from '../../../../catalog';
import { publishExplorePost } from '../../../../community-server';
import { customShoeId, jobIdPattern } from '../../../../thu-guoc/contracts';
import { tryOnError, tryOnOwner, tryOnSameOrigin, tryOnWorker } from '../../../../thu-guoc/server';

type Context = { params: Promise<{ id: string; shoeId: string }> };

async function result(request: Request, { params }: Context) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;
  const { id, shoeId } = await params;
  const shoe = shoes.find(item => item.id === shoeId);
  const selected = shoeId === customShoeId ? customShoeId : shoe?.id;
  if (!jobIdPattern.test(id) || !selected) {
    return tryOnError('not_found', 404);
  }
  if (request.method === 'POST') {
    if (!tryOnSameOrigin(request)) return tryOnError('forbidden', 403);
    return publishExplorePost({
      jobId: id, shoeId: selected, owner: owner.id, authorName: owner.authorName,
      title: shoe ? `Thử guốc ${shoe.name}` : 'Thử guốc tự chọn',
    }, () => tryOnWorker(owner.id, `/jobs/${id}/${shoeId}?local=1`));
  }
  const local = new URL(request.url).searchParams.get('local') === '1';
  return tryOnWorker(owner.id, `/jobs/${id}/${shoeId}${local ? '?local=1' : ''}`, { redirect: local ? 'error' : 'manual' });
}

export const GET = result;
export const POST = result;
