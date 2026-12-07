export const outfitReturnCookie = 'the-gu-outfit-return';

export function outfitReturnKey(value: unknown) {
  return typeof value === 'string' && /^[a-z0-9,-]{1,128}$/.test(value) ? value : null;
}

export function outfitReturnUrl(key: string) {
  return `/thu-guoc?${new URLSearchParams({ phoi: key })}`;
}
