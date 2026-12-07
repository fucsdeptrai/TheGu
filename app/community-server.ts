import { createAuthClient } from './auth/server';
import { communityAuthorName, communityBodyLimit } from './community-contracts';
import type { ExplorePosts, PublishedTryOnPost } from './thu-guoc/contracts';
import { tryOnError, tryOnSameOrigin, tryOnWorker } from './thu-guoc/server';
import { getWorkerConnection } from './thu-guoc/worker-connection';

export async function explorePostsResponse(includeCatalog: boolean) {
  const { connection, storage } = await getWorkerConnection();
  if (includeCatalog && !connection && storage !== 'unavailable') {
    return Response.json({ posts: [], hiddenSampleIds: [] }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  return tryOnWorker(null, includeCatalog ? '/posts?catalog=1' : '/posts', undefined, connection);
}

export async function getExploreFeed(): Promise<ExplorePosts | 'unavailable'> {
  const response = await explorePostsResponse(true);
  if (!response.ok) return 'unavailable';
  const data: ExplorePosts | PublishedTryOnPost[] | null = await response.json().catch(() => null);
  if (Array.isArray(data)) return { posts: data, hiddenSampleIds: [] };
  return Array.isArray(data?.posts) && Array.isArray(data.hiddenSampleIds) ? data : 'unavailable';
}

export async function communityRequest(request: Request, path: string, requireUser = false) {
  const mutating = request.method !== 'GET';
  if (mutating && !tryOnSameOrigin(request)) return tryOnError('forbidden', 403);
  const client = await createAuthClient();
  const result = await client?.auth.getClaims();
  const claims = result?.data?.claims;
  if (!mutating) {
    if (requireUser && !claims?.sub) return tryOnError('login_required', 401);
    return tryOnWorker(claims?.sub ?? null, path);
  }
  if (!claims?.sub) return tryOnError('login_required', 401);

  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json' || !request.body) {
    return tryOnError('invalid_action', 400);
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > communityBodyLimit) {
        await reader.cancel();
        return tryOnError('invalid_action', 413);
      }
      chunks.push(value);
    }
  } catch {
    return tryOnError('invalid_action', 400);
  } finally {
    reader.releaseLock();
  }

  return tryOnWorker(claims.sub, path, {
    method: request.method,
    headers: {
      'Content-Type': 'application/json',
      'X-Community-Author': Buffer.from(communityAuthorName(claims.user_metadata?.full_name)).toString('base64url'),
    },
    body: Buffer.concat(chunks),
  });
}
