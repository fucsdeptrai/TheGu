import { globSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { samplePosts } from '../app/catalog.ts';
import { communityImageBucket, discoverImageColor, postObject } from '../app/discover-images.mjs';

if (process.argv.includes('--backfill')) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Configure Supabase service credentials to backfill Discover colors.');
  const db = createClient(url, key, { auth: { persistSession: false } });
  const images = db.storage.from(communityImageBucket);
  let cursor = '';
  let updated = 0;

  for (;;) {
    const { data, error } = await db.from('community_posts').select('id, job_id, shoe_id')
      .not('job_id', 'is', null).eq('removed', false).is('image_color', null)
      .gt('id', cursor).order('id').limit(100);
    if (error) throw error;
    if (!data.length) break;
    cursor = data.at(-1).id;

    for (const post of data) {
      try {
        const { data: image, error: downloadError } = await images.download(postObject(post.job_id, post.shoe_id));
        if (downloadError) throw downloadError;
        const color = await discoverImageColor(Buffer.from(await image.arrayBuffer()));
        const { data: rows, error: updateError } = await db.from('community_posts').update({ image_color: color })
          .eq('id', post.id).eq('removed', false).is('image_color', null).select('id');
        if (updateError) throw updateError;
        updated += rows.length;
      } catch (error) {
        console.error(`Post ${post.id}: ${error.message}`);
        process.exitCode = 1;
      }
    }
  }
  console.log(`Updated ${updated} member post colors.`);
} else {
  const files = new Set(samplePosts.map(({ image }) => `public${image}`));
  for (const file of globSync(['public/got-moc/hero-*.webp', 'public/got-moc/kham-pha/*.webp'])) files.add(file);
  const colors = {};
  for (const file of [...files].sort()) colors[file.slice('public'.length)] = await discoverImageColor(file);
  writeFileSync('app/discover-image-colors.json', `${JSON.stringify(colors, null, 2)}\n`);
  console.log(`Prepared ${files.size} Discover image colors.`);
}
