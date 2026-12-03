'use server';

import { redirect } from 'next/navigation';
import { getAuthConfig } from '../auth/config';
import { createAuthClient } from '../auth/server';

export async function continueWithGoogle() {
  const config = getAuthConfig();
  const client = await createAuthClient();
  if (!config || !client) redirect('/dang-nhap?loi=cau-hinh');

  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('/auth/callback', config.appUrl).href, skipBrowserRedirect: true },
  });

  if (error || !data.url) redirect('/dang-nhap?loi=google');
  redirect(data.url);
}

export async function signOut() {
  const client = await createAuthClient();
  if (client) {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) redirect('/dang-nhap?loi=dang-xuat');
  }
  redirect('/dang-nhap');
}
