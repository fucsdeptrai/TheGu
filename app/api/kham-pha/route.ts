import { explorePostsResponse } from '../../community-server';

export async function GET(request: Request) {
  const includeCatalog = new URL(request.url).searchParams.get('catalog') === '1';
  return explorePostsResponse(includeCatalog);
}
