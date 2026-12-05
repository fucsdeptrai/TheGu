const maxDimension = 1600;
const maxBytes = 1_800_000;
const prepared = new WeakMap<File, Promise<Blob>>();

export function prepareUpload(file: File): Promise<Blob> {
  const cached = prepared.get(file);
  if (cached) return cached;
  const result = compress(file).catch(error => {
    prepared.delete(file);
    throw error;
  });
  prepared.set(file, result);
  return result;
}

async function compress(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    const [, animated] = await Promise.all([image.decode(), isAnimated(file)]);
    if (animated || !image.naturalWidth || !image.naturalHeight) throw new Error('invalid_photo');

    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('invalid_photo');

    const qualities = file.type === 'image/png' ? [undefined] : [.9, .75, .6];
    for (const reduction of [1, .75, .5, .35]) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale * reduction));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale * reduction));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of qualities) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, file.type, quality));
        if (!blob || blob.type !== file.type) throw new Error('invalid_photo');
        if (blob.size <= maxBytes) return blob;
      }
    }
    throw new Error('photo_too_large');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function isAnimated(file: File) {
  if (file.type === 'image/webp') {
    const bytes = new Uint8Array(await file.slice(12, 21).arrayBuffer());
    return bytes[0] === 86 && bytes[1] === 80 && bytes[2] === 56 && bytes[3] === 88 && (bytes[8] & 2) !== 0;
  }
  if (file.type !== 'image/png') return false;

  const bytes = new DataView(await file.arrayBuffer());
  for (let offset = 8; offset + 12 <= bytes.byteLength; offset += 12 + bytes.getUint32(offset)) {
    const type = bytes.getUint32(offset + 4);
    if (type === 0x6163544c) return true; // acTL precedes the first IDAT in APNG.
    if (type === 0x49444154) break;
  }
  return false;
}
