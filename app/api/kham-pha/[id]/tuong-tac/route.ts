import { samplePosts } from '../../../../catalog';
import { communityRequest } from '../../../../community-server';
import { jobIdPattern } from '../../../../thu-guoc/contracts';
import { tryOnError } from '../../../../thu-guoc/server';

async function interaction(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!jobIdPattern.test(id) && !samplePosts.some(post => post.id === id)) return tryOnError('not_found', 404);
  return communityRequest(request, { kind: 'thread', id });
}

export const GET = interaction;
export const POST = interaction;
