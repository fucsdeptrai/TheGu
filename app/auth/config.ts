export function getAuthConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const appUrl = process.env.APP_URL;
  if (!url || !key || !appUrl) return null;

  return { url, key, appUrl, cookieOptions: { httpOnly: true, secure: appUrl.startsWith('https://') } };
}
