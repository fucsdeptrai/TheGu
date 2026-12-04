import { setTimeout as delay } from 'node:timers/promises';
import { DeleteObjectsCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const requestTimeout = 2500;

function resultKey(jobId, shoeId) {
  return `try-on/results/${jobId}/${shoeId}.webp`;
}

function retryable(error) {
  const status = error.$metadata?.httpStatusCode;
  return error.$retryable || status === 408 || status === 429 || status >= 500 || error.name === 'TimeoutError' ||
    ['ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'ETIMEDOUT'].includes(error.code);
}

export function createTryOnR2() {
  const enabled = process.env.TRY_ON_R2_ENABLED === 'true';
  const endpoint = process.env.TRY_ON_R2_ENDPOINT;
  const privateBucket = process.env.TRY_ON_R2_BUCKET;
  const publicBucket = process.env.DISCOVER_R2_BUCKET || 'thegu';
  if (enabled && (!privateBucket || privateBucket === 'thegu' || privateBucket === publicBucket)) {
    throw new Error('Set TRY_ON_R2_BUCKET to a separate private bucket for try-on results.');
  }
  const bucket = privateBucket || 'thegu';
  const accessKeyId = process.env.TRY_ON_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.TRY_ON_R2_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) {
    if (enabled) throw new Error('Set the R2 endpoint and credentials for TRY_ON_R2_ENABLED.');
    return null;
  }
  if (!/^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com\/?$/.test(endpoint)) {
    throw new Error('Set TRY_ON_R2_ENDPOINT to the R2 account endpoint, without the bucket path.');
  }

  const client = new S3Client({
    endpoint,
    region: 'auto',
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });

  return {
    enabled,
    async upload(jobId, shoeId, image) {
      const request = new PutObjectCommand({
        Bucket: bucket,
        Key: resultKey(jobId, shoeId),
        Body: image,
        ContentType: 'image/webp',
        CacheControl: 'private, no-store',
      });
      const signal = AbortSignal.timeout(requestTimeout);
      try {
        await client.send(request, { abortSignal: signal });
      } catch (error) {
        if (signal.aborted || !retryable(error)) throw error;
        await delay(100, undefined, { signal });
        await client.send(request, { abortSignal: signal });
      }
    },
    async downloadUrl(jobId, shoeId, validUntil) {
      const signingDate = new Date();
      const expiresIn = validUntil === null ? 60 : Math.min(60, Math.floor((validUntil - signingDate.getTime()) / 1000));
      if (expiresIn < 1) return null;
      return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: resultKey(jobId, shoeId) }), {
        signingDate,
        expiresIn,
      });
    },
    async remove(jobId, shoeIds) {
      const result = await client.send(new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: shoeIds.map(shoeId => ({ Key: resultKey(jobId, shoeId) })), Quiet: true },
      }), { abortSignal: AbortSignal.timeout(requestTimeout) });
      if (result.Errors?.length) throw new Error('R2 did not delete every requested result.');
    },
  };
}
