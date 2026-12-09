import { explorePostImage } from '../../../community-server';
import { jobIdPattern } from '../../../thu-guoc/contracts';
import { tryOnError } from '../../../thu-guoc/server';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!jobIdPattern.test(id)) return tryOnError('not_found', 404);
  return explorePostImage(id);
}
