import { shoes } from '../../../../catalog';
import { publishExplorePost, readExploreCaption } from '../../../../community-server';
import { customShoeId, jobIdPattern } from '../../../../thu-guoc/contracts';
import { readHostedTryOnImage, readHostedTryOnJob, useHostedTryOn } from '../../../../thu-guoc/hosted';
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
    const caption = await readExploreCaption(request);
    if (caption instanceof Response) return caption;
    const hosted = useHostedTryOn();
    let sourceId = id;
    if (hosted) {
      const job = await readHostedTryOnJob(owner.id, id);
      if (!job.ok) return job;
      sourceId = (await job.json()).sourceId;
    }
    return publishExplorePost({
      jobId: sourceId, shoeId: selected, owner: owner.id, authorName: owner.authorName, caption,
      title: shoe ? `Thử guốc ${shoe.name}` : 'Thử guốc tự chọn',
    }, () => hosted ? readHostedTryOnImage(owner.id, id, shoeId) : tryOnWorker(owner.id, `/jobs/${id}/${shoeId}?local=1`));
  }
  if (useHostedTryOn()) return readHostedTryOnImage(owner.id, id, shoeId);
  const local = new URL(request.url).searchParams.get('local') === '1';
  return tryOnWorker(owner.id, `/jobs/${id}/${shoeId}${local ? '?local=1' : ''}`, { redirect: local ? 'error' : 'manual' });
}

export const GET = result;
export const POST = result;
