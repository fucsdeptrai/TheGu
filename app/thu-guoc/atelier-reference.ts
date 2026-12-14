export const atelierReturn = '/thu-guoc?tu=xuong';

const origin = 'https://gotmoc.online';
const storageKey = 'the-gu:atelier-reference';
const maxBytes = 512 * 1024;
const lifetime = 30 * 60_000;

export function clearAtelierReference() {
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage can be disabled. */ }
}

async function jpegFile(blob: Blob) {
  if (blob.type !== 'image/jpeg' || !blob.size || blob.size > maxBytes) throw new Error('invalid_reference');
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth !== 1024 || image.naturalHeight !== 768) throw new Error('invalid_reference');
  } finally {
    URL.revokeObjectURL(url);
  }
  return new File([blob], 'guoc-tu-xuong.jpg', { type: 'image/jpeg' });
}

export async function readAtelierReference() {
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (!saved) return null;
    const { url, expires } = JSON.parse(saved);
    if (!Number.isFinite(expires) || expires <= Date.now() || typeof url !== 'string' ||
        !url.startsWith('data:image/jpeg;base64,') || url.length > Math.ceil(maxBytes / 3) * 4 + 23) {
      throw new Error('expired_reference');
    }
    const bytes = Uint8Array.from(atob(url.slice('data:image/jpeg;base64,'.length)), char => char.charCodeAt(0));
    return await jpegFile(new Blob([bytes], { type: 'image/jpeg' }));
  } catch {
    clearAtelierReference();
    return null;
  }
}

export function receiveAtelierReference(onReady: (file: File, saved: boolean) => void, onError: () => void) {
  const opener = window.opener;
  let closed = false;
  let receiving = false;
  let timer: number;
  function cleanup() {
    closed = true;
    clearTimeout(timer);
    window.removeEventListener('message', receive);
  }
  async function receive(event: MessageEvent) {
    if (event.origin !== origin || event.source !== opener || event.data?.type !== 'the-gu:atelier:image' || receiving) return;
    receiving = true;
    let file: File;
    try {
      if (!(event.data.image instanceof Blob)) throw new Error('invalid_reference');
      file = await jpegFile(event.data.image);
    } catch {
      if (!closed) {
        cleanup();
        opener.postMessage({ type: 'the-gu:atelier:error' }, origin);
        onError();
      }
      return;
    }
    if (closed) return;
    let saved = false;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (closed) return;
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      sessionStorage.setItem(storageKey, JSON.stringify({
        url: 'data:image/jpeg;base64,' + btoa(binary), expires: Date.now() + lifetime,
      }));
      saved = true;
    } catch { /* The current page can still preview the image. */ }
    if (closed) return;
    cleanup();
    opener.postMessage({ type: saved ? 'the-gu:atelier:received' : 'the-gu:atelier:error' }, origin);
    window.opener = null;
    onReady(file, saved);
  }
  if (opener) {
    window.addEventListener('message', receive);
    timer = window.setTimeout(() => { cleanup(); onError(); }, 25_000);
    opener.postMessage({ type: 'the-gu:atelier:ready' }, origin);
  } else onError();
  return cleanup;
}
