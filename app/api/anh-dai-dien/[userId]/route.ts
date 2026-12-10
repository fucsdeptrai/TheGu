import { avatarBucket, avatarObject } from '../../../auth/avatar';
import { createAuthClient } from '../../../auth/server';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const [{ userId }, client] = await Promise.all([params, createAuthClient()]);
  const auth = await client?.auth.getClaims();
  if (!client || auth?.data?.claims.sub !== userId) return new Response(null, { status: 404, headers });

  const { data, error } = await client.storage.from(avatarBucket).download(avatarObject(userId), {}, { cache: 'no-store' });
  if (error) return new Response(null, { status: 404, headers });
  return new Response(data, { headers: { ...headers, 'Content-Type': 'image/webp' } });
}
