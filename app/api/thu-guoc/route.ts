import { getAuthConfig } from '../../auth/config';
import { jobIdPattern, photoFormats, photoLimit } from '../../thu-guoc/contracts';
import { tryOnError, tryOnOwner, tryOnWorker } from '../../thu-guoc/server';

export const runtime = 'nodejs';

const requestLimit = photoLimit + 16_384;

export async function POST(request: Request) {
  const owner = await tryOnOwner();
  if (owner instanceof Response) return owner;

  const origin = request.headers.get('Origin');
  const authConfig = getAuthConfig();
  const expectedUrl = new URL(authConfig?.appUrl ?? request.url);
  if (!authConfig) expectedUrl.host = request.headers.get('Host') ?? expectedUrl.host;
  if (origin && origin !== expectedUrl.origin) {
    return tryOnError('forbidden', 403);
  }

  const contentType = request.headers.get('Content-Type');
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;') || !request.body) {
    return tryOnError('invalid_photo', 400);
  }
  if (Number(request.headers.get('Content-Length')) > requestLimit) {
    return tryOnError('photo_too_large', 413);
  }

  let bytes = 0;
  let exceededLimit = false;
  const boundedBody = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > requestLimit) {
        exceededLimit = true;
        controller.error(new Error('Upload is too large'));
        return;
      }
      controller.enqueue(chunk);
    },
  }));

  let form: FormData;
  try {
    form = await new Response(boundedBody, { headers: { 'Content-Type': contentType } }).formData();
  } catch {
    return exceededLimit ? tryOnError('photo_too_large', 413) : tryOnError('invalid_photo', 400);
  }

  const photo = form.get('photo');
  const requestId = form.get('requestId');
  if (!(photo instanceof File) || !photo.size || !photoFormats.includes(photo.type) ||
      typeof requestId !== 'string' || !jobIdPattern.test(requestId)) {
    return tryOnError('invalid_photo', 400);
  }
  if (photo.size > photoLimit) return tryOnError('photo_too_large', 413);

  return tryOnWorker(owner.id, '/jobs', {
    method: 'POST',
    body: photo,
    headers: { 'Content-Type': photo.type, 'X-Try-On-Request': requestId },
  });
}
