import { tryOnWorker } from '../../thu-guoc/server';

export function GET(request: Request) {
  const includeCatalog = new URL(request.url).searchParams.get('catalog') === '1';
  return tryOnWorker(null, includeCatalog ? '/posts?catalog=1' : '/posts');
}
