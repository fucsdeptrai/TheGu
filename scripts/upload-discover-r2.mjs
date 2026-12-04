import { ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { discoverImages } from '../app/discover-images.mjs';

const bucket = process.env.DISCOVER_R2_BUCKET || 'thegu';
const images = discoverImages();
if (process.argv.includes('--dry-run')) {
  for (const { path, key } of images) console.log(`${path} → ${bucket}/${key}`);
  process.exit(0);
}

const endpoint = process.env.DISCOVER_R2_ENDPOINT;
const accessKeyId = process.env.DISCOVER_R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.DISCOVER_R2_SECRET_ACCESS_KEY;
if (!endpoint || !/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com\/?$/.test(endpoint) || !accessKeyId || !secretAccessKey) {
  throw new Error('Set the R2 account endpoint and object credentials for the Discover bucket.');
}
if (process.env.TRY_ON_R2_ENABLED === 'true' && bucket === process.env.TRY_ON_R2_BUCKET) {
  throw new Error('Use a separate public bucket for Discover images.');
}

const client = new S3Client({
  endpoint,
  region: 'auto',
  forcePathStyle: true,
  credentials: { accessKeyId, secretAccessKey },
  requestChecksumCalculation: 'WHEN_REQUIRED',
});
try {
  const privateObjects = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: 'try-on/', MaxKeys: 1 }));
  if (privateObjects.Contents?.length) throw new Error('This bucket contains try-on images. Keep it private.');
  for (const { key, bytes } of images) {
    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: bytes,
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=31536000, immutable',
    }));
    console.log(`Uploaded ${bucket}/${key}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Discover R2 upload failed.');
  process.exitCode = 1;
} finally {
  client.destroy();
}
