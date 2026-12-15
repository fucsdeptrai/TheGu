import { createAuthClient } from './server';
import { isTryOnLocalDevRequest, tryOnLocalOwner } from '../thu-guoc/server';

const adminEmails = new Set([
  'nbkfucs@gmail.com',
  ...(process.env.ADDITIONAL_ADMIN_EMAILS ?? '').split(',').map(email => email.trim().toLowerCase()).filter(Boolean),
]);

export function isAdminEmail(email?: string) {
  return Boolean(email && adminEmails.has(email.toLowerCase()));
}

export async function getDevAdminMode() {
  if (!await isTryOnLocalDevRequest()) return null;
  const url = URL.parse(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
  if (process.env.VERCEL !== '1' && url && ['http:', 'https:'].includes(url.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return 'supabase';
  return await tryOnLocalOwner() ? 'worker' : null;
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
