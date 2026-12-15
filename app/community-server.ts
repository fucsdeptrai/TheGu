import { randomUUID } from 'node:crypto';
import { createAuthClient } from './auth/server';
import { createServiceClient } from './auth/service';
import { samplePosts } from './catalog';
import { captionLimit, commentLimit, communityAuthorName, communityBodyLimit, type CommunityAction } from './community-contracts';
import { communityImageBucket as bucket, discoverImageColor, postObject } from './discover-images.mjs';
import { jobIdPattern, type ExplorePosts, type TryOnShoeId } from './thu-guoc/contracts';
import { tryOnError, tryOnSameOrigin } from './thu-guoc/server';

const sampleTitles = new Map(samplePosts.map(post => [post.id, post.title]));
const cacheHeaders = { 'Cache-Control': 'private, no-store' };
const unavailable = () => tryOnError('unavailable', 503);
const emptyFeed: ExplorePosts = { posts: [], hiddenSampleIds: [] };

export async function getExploreFeed(): Promise<ExplorePosts | 'unavailable'> {
  const db = createServiceClient();
  if (!db) return process.env.VERCEL === '1' ? 'unavailable' : emptyFeed;
  const { data, error } = await db.rpc('community_feed');
  return !error && Array.isArray(data?.posts) && Array.isArray(data?.hiddenSampleIds) ? data : 'unavailable';
}

export async function explorePostsResponse(includeCatalog: boolean) {
  const feed = await getExploreFeed();
  return feed === 'unavailable' ? unavailable() : Response.json(includeCatalog ? feed : feed.posts, { headers: cacheHeaders });
}

const isId = (value: unknown): value is string => typeof value === 'string' && jobIdPattern.test(value);

function parseAction(body: Record<string, unknown> | null): CommunityAction | null {
  if (body?.type === 'comment') {
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (isId(body.id) && (body.parentId === null || isId(body.parentId)) && text && text.length <= commentLimit) {
      return { type: 'comment', id: body.id, parentId: body.parentId, text };
    }
  }
  if (body?.type === 'reaction' && typeof body.liked === 'boolean' && (body.commentId === null || isId(body.commentId))) {
    return { type: 'reaction', commentId: body.commentId, liked: body.liked };
  }
  return null;
}

async function readRequest(request: Request, errorCode = 'invalid_action'): Promise<Record<string, unknown> | Response | null> {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json' || !request.body) {
    return tryOnError(errorCode, 400);
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > communityBodyLimit) {
        await reader.cancel();
        return tryOnError(errorCode, 413);
      }
      chunks.push(value);
    }
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

type CommunityResource = { kind: 'summaries' | 'notices' } | { kind: 'thread'; id: string };

export async function communityRequest(request: Request, resource: CommunityResource) {
  const mutating = request.method !== 'GET';
  if (mutating && !tryOnSameOrigin(request)) return tryOnError('forbidden', 403);
  const auth = await (await createAuthClient())?.auth.getClaims();
  const claims = auth?.data?.claims;
  if (!claims?.sub && (mutating || resource.kind === 'notices')) return tryOnError('login_required', 401);
  const db = createServiceClient();
  if (!db) return unavailable();

  const owner = claims?.sub ?? null;
  const body = mutating ? await readRequest(request) : null;
  if (body instanceof Response) return body;

  let result;
  if (resource.kind === 'notices') {
    if (mutating && (typeof body?.id !== 'number' || !Number.isSafeInteger(body.id) || body.id < 1 || typeof body.all !== 'boolean')) {
      return tryOnError('invalid_action', 400);
    }
    result = await db.rpc('community_inbox', { p_owner: owner, p_id: body?.id ?? null, p_all: body?.all ?? false });
  } else if (resource.kind === 'thread') {
    const sampleTitle = sampleTitles.get(resource.id) ?? null;
    if (mutating) {
      const action = parseAction(body);
      if (!action) return tryOnError('invalid_action', 400);
      result = await db.rpc('community_apply_action', {
        p_post: resource.id, p_owner: owner, p_author: communityAuthorName(claims?.user_metadata?.full_name),
        p_sample_title: sampleTitle, p_action: action,
      });
    } else {
      result = await db.rpc('community_thread', { p_post: resource.id, p_owner: owner, p_is_sample: sampleTitle !== null });
    }
  } else {
    result = await db.rpc('community_summaries', { p_owner: owner });
  }

  if (result.error) return unavailable();
  if (!result.data || result.data.error === 'not_found') return tryOnError('not_found', 404);
  if (result.data.error === 'invalid_action') return tryOnError('invalid_action', 400);
  return Response.json(result.data, { headers: cacheHeaders });
}

export async function explorePostImage(id: string) {
  const db = createServiceClient();
  if (!db) return unavailable();
  const { data, error } = await db.from('community_posts').select('job_id, shoe_id')
    .eq('id', id).eq('removed', false).maybeSingle();
  if (error) return unavailable();
  if (!data?.job_id) return tryOnError('not_found', 404);

  const result = await db.storage.from(bucket).download(postObject(data.job_id, data.shoe_id), {}, { cache: 'no-store' });
  if (result.error) return unavailable();
  return new Response(result.data, { headers: { ...cacheHeaders, 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff' } });
}

async function removePostImage(db: NonNullable<ReturnType<typeof createServiceClient>>, jobId: string, shoeId: string) {
  return db.storage.from(bucket).remove([postObject(jobId, shoeId)]);
}

export async function hideExplorePost(id: string) {
  const db = createServiceClient();
  if (!db) return false;
  const { data, error } = await db.rpc('community_hide_post', { p_post: id, p_sample_title: sampleTitles.get(id) ?? null });
  if (error || !data) return false;
  return !data.jobId || !(await removePostImage(db, data.jobId, data.shoeId)).error;
}

export async function readExploreCaption(request: Request): Promise<string | null | Response> {
  if (!request.body) return null;
  const body = await readRequest(request, 'invalid_caption');
  if (body instanceof Response) return body;
  if (!body || (body.caption !== undefined && typeof body.caption !== 'string')) {
    return tryOnError('invalid_caption', 400);
  }
  const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
  if (caption.length > captionLimit || caption.includes('\0')) return tryOnError('invalid_caption', 400);
  return caption || null;
}

type PostSource = { jobId: string; shoeId: TryOnShoeId; owner: string; title: string; authorName: string; caption: string | null };

export async function publishExplorePost(source: PostSource, download: () => Promise<Response>) {
  const db = createServiceClient();
  if (!db) return unavailable();
  const { jobId, shoeId, owner } = source;
  const lookup = () => db.from('community_posts').select('owner, removed').eq('job_id', jobId).eq('shoe_id', shoeId).maybeSingle();
  function published(row: { owner: string | null; removed: boolean }) {
    if (row.removed && (!row.owner || row.owner === owner)) return tryOnError('post_removed', 410);
    if (row.owner !== owner) return tryOnError('not_found', 404);
    return Response.json({ published: true }, { headers: cacheHeaders });
  }

  const existing = await lookup();
  if (existing.error) return unavailable();
  if (existing.data) return published(existing.data);

  const image = await download();
  if (!image.ok) return image;
  if (image.headers.get('Content-Type') !== 'image/webp') return unavailable();

  const bytes = Buffer.from(await image.arrayBuffer());
  const imageColor = await discoverImageColor(bytes).catch(() => null);
  const { error: uploadError } = await db.storage.from(bucket).upload(postObject(jobId, shoeId), bytes, {
    contentType: 'image/webp', upsert: true,
  });
  if (uploadError) return unavailable();
  const { error } = await db.from('community_posts').upsert({
    id: randomUUID(), job_id: jobId, shoe_id: shoeId, owner, title: source.title, author_name: source.authorName, image_color: imageColor, caption: source.caption,
  }, { onConflict: 'job_id,shoe_id', ignoreDuplicates: true });
  if (error) return unavailable();

  const result = await lookup();
  if (result.error || !result.data) return unavailable();
  if (result.data.removed) await removePostImage(db, jobId, shoeId);
  return published(result.data);
}

export async function explorePostStates(jobId: string, owner: string) {
  const db = createServiceClient();
  if (!db) return null;
  const { data, error } = await db.from('community_posts').select('shoe_id, removed, owner').eq('job_id', jobId);
  if (error) return null;
  return new Map(data.filter(row => row.removed || row.owner === owner).map(row => [row.shoe_id, row.removed ? 'removed' : 'published']));
}
