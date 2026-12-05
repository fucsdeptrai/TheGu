import { createAuthClient } from './server';

export const adminEmail = 'nbkfucs@gmail.com';

export async function getAdminUser() {
  const client = await createAuthClient();
  if (!client) return null;
  const { data: { user }, error } = await client.auth.getUser();
  if (error || user?.email?.toLowerCase() !== adminEmail || !user.email_confirmed_at) return null;
  return user.identities?.some(identity =>
    identity.provider === 'google' && identity.identity_data?.email_verified === true &&
    String(identity.identity_data.email).toLowerCase() === adminEmail,
  ) ? user : null;
}
