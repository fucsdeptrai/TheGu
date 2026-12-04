import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { samplePosts } from './catalog.ts';

export function discoverImages() {
  return samplePosts.map(({ image }) => {
    const bytes = readFileSync(join(process.cwd(), 'public', image));
    const version = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    return { path: image, key: `kham-pha/${version}/${basename(image)}`, bytes };
  });
}

export function discoverImageUrls() {
  const value = process.env.DISCOVER_R2_PUBLIC_URL;
  if (!value) return {};
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('DISCOVER_R2_PUBLIC_URL must be an HTTPS origin on the public R2 custom domain.');
  }
  return Object.fromEntries(discoverImages().map(({ path, key }) => [path, `${url.origin}/${key}`]));
}
