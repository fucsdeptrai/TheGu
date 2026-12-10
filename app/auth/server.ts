import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { avatarRevisionCookie } from './avatar';
import { getAuthConfig } from './config';
import { quizInviteCookie } from './quiz-invite';

export async function createAuthClient() {
  const config = getAuthConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: config.cookieOptions,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
      },
    },
  });
}

export const getAuthUser = cache(async () => {
  const config = getAuthConfig();
  if (!config) return null;

  // The request proxy owns refreshes and cookie writes before rendering.
  const cookieStore = await cookies();
  const client = createServerClient(config.url, config.key, {
    cookies: { getAll: () => cookieStore.getAll(), setAll() {} },
  });
  const { data } = await client.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const name = claims.user_metadata?.full_name;
  const initial = (typeof name === 'string' ? name.trim().split(/\s+/).at(-1)?.[0] : undefined) ?? claims.email?.[0];
  const revision = cookieStore.get(avatarRevisionCookie)?.value;
  return {
    id: claims.sub,
    email: claims.email,
    name: typeof name === 'string' ? name : undefined,
    avatarInitial: initial?.toLocaleUpperCase('vi'),
    avatarUrl: `/api/anh-dai-dien/${encodeURIComponent(claims.sub)}${revision ? `?v=${encodeURIComponent(revision)}` : ''}`,
    quizInviteId: cookieStore.has(quizInviteCookie(claims.sub)) ? claims.sub : undefined,
  };
});
