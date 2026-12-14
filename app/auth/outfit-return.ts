export const outfitReturnCookie = 'the-gu-outfit-return';

export function outfitReturnKey(value: unknown) {
  return typeof value === 'string' && /^[a-z0-9,-]{1,128}$/.test(value) ? value : null;
}

export function outfitReturnUrl(key: string) {
  return `/thu-guoc?${new URLSearchParams({ phoi: key })}`;
}


const atelierKey = ':xuong';

export function tryOnReturnKey(phoi: unknown, tu: unknown) {
  return outfitReturnKey(phoi) ?? (tu === 'xuong' ? atelierKey : null);
}

export function tryOnReturnQuery(key: string | null): Record<string, string> {
  return key === atelierKey ? { tu: 'xuong' } : key ? { phoi: key } : {};
}

export function readTryOnReturnCookie(value: string | undefined) {
  return value === atelierKey ? value : outfitReturnKey(value);
}

export function tryOnReturnUrl(key: string) {
  return key === atelierKey ? '/thu-guoc?tu=xuong' : outfitReturnUrl(key);
}
