'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuthConfig } from '../auth/config';
import { outfitReturnCookie, tryOnReturnKey, tryOnReturnQuery } from '../auth/outfit-return';
import { googleSignInCookiePath, googleSignInStartedCookie } from '../auth/quiz-invite';
import { createAuthClient } from '../auth/server';

export async function continueWithGoogle(form?: FormData) {
  const returnKey = tryOnReturnKey(form?.get('phoi'), form?.get('tu'));
  const loginError = (error: string) => `/dang-nhap?${new URLSearchParams({ loi: error, ...tryOnReturnQuery(returnKey) })}`;
  const config = getAuthConfig();
  const client = await createAuthClient();
  if (!config || !client) redirect(loginError('cau-hinh'));

  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('/auth/callback', config.appUrl).href, skipBrowserRedirect: true },
  });

  if (error || !data.url) redirect(loginError('google'));

  const jar = await cookies();
  const options = {
    ...config.cookieOptions,
    path: googleSignInCookiePath,
    sameSite: 'lax' as const,
    maxAge: 30 * 60,
  };
  jar.set(googleSignInStartedCookie, String(Date.now()), options);
  jar.set(outfitReturnCookie, returnKey ?? '', { ...options, httpOnly: true, maxAge: returnKey ? options.maxAge : 0 });
  redirect(data.url);
}

export async function markQuizInviteRead(userId: string) {
  const client = await createAuthClient();
  if (!client) return false;

  const { data } = await client.auth.getClaims();
  if (data?.claims?.sub !== userId) return false;

  const { error } = await client.auth.updateUser({ data: { quiz_invite_read: true } });
  return !error;
}

export async function signOut() {
  const client = await createAuthClient();
  if (client) {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) redirect('/dang-nhap?loi=dang-xuat');
  }
  redirect('/dang-nhap');
}
