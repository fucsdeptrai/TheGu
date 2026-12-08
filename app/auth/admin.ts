import { createAuthClient } from './server';

const adminEmails = new Set([
  'nbkfucs@gmail.com',
  ...(process.env.ADDITIONAL_ADMIN_EMAILS ?? '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean),
]);

export function isAdminEmail(email?: string) {
  return Boolean(email && adminEmails.has(email.toLowerCase()));
}

export async function getAdminUser() {
  const client = await createAuthClient();
  if (!client) return null;
  const { data: { user }, error } = await client.auth.getUser();
  const email = user?.email?.toLowerCase();
  if (error || !user?.email_confirmed_at || !isAdminEmail(email)) return null;
  return user.identities?.some(identity =>
    identity.provider === 'google' && identity.identity_data?.email_verified === true &&
    String(identity.identity_data.email).toLowerCase() === email,
  ) ? user : null;
}
