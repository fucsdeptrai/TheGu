import { tryOnWorker } from '../../thu-guoc/server';
import { getWorkerConnection } from '../../thu-guoc/worker-connection';

export async function GET(request: Request) {
  const includeCatalog = new URL(request.url).searchParams.get('catalog') === '1';
  const { connection, storage } = await getWorkerConnection();
  if (includeCatalog && !connection && storage !== 'unavailable') {
    return Response.json({ posts: [], hiddenSampleIds: [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  return tryOnWorker(null, includeCatalog ? '/posts?catalog=1' : '/posts', undefined, connection);
}
