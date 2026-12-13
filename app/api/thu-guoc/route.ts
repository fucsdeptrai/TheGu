import { after } from 'next/server';
import { getAdminUser, isAdminEmail } from '../../auth/admin';
import { getAuthUser } from '../../auth/server';
import { bytesPerMiB, jobIdPattern, outfitReferenceLimit, outfitReferenceType, parseTryOnNote, parseTryOnPriorities, tryOnRequestLimit } from '../../thu-guoc/contracts';
import { getTryOnSettings, tryOnError, tryOnLocalOwner, tryOnSameOrigin, tryOnWorker } from '../../thu-guoc/server';
import { hostedShoeIds, runHostedCloudflare } from '../../thu-guoc/hosted-cloudflare';
import { hostedCloudflareConfig, queueHostedTryOn, useHostedTryOn } from '../../thu-guoc/hosted';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET() {
  const settings = await getTryOnSettings();
  if (!settings) return tryOnError('unavailable', 503);
  return Response.json(settings, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  if (!tryOnSameOrigin(request)) return tryOnError('forbidden', 403);

  let owner = await tryOnLocalOwner();
  if (!owner) {
    const user = await getAuthUser();
    if (!user) return tryOnError('login_required', 401);
    const admin = isAdminEmail(user.email) ? await getAdminUser() : null;
    if (!admin) return tryOnError('admin_required', 403);
    owner = admin.id;
  }

  const settings = await getTryOnSettings();
  if (!settings?.enabled) return tryOnError('unavailable', 503);
  const photoLimit = settings.photoLimitMb * bytesPerMiB;
  const requestLimit = tryOnRequestLimit(photoLimit);
  const photoFormats = settings.formats;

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
  const shoePhoto = form.get('shoePhoto');
  const outfitPhoto = form.get('outfitPhoto');
  const shoeIds = form.get('shoeIds');
  const requestId = form.get('requestId');
  const regenerate = form.get('regenerate') === '1';
  if (!(photo instanceof File) || !photo.size || !photoFormats.includes(photo.type) ||
      typeof requestId !== 'string' || !jobIdPattern.test(requestId)) {
    return tryOnError('invalid_photo', 400);
  }
  if (shoePhoto !== null && (!(shoePhoto instanceof File) || !shoePhoto.size || !photoFormats.includes(shoePhoto.type))) {
    return tryOnError('invalid_shoe_photo', 400);
  }
  if (outfitPhoto !== null && (!(outfitPhoto instanceof File) || !outfitPhoto.size || outfitPhoto.type !== outfitReferenceType ||
      outfitPhoto.size > outfitReferenceLimit || shoePhoto !== null)) {
    return tryOnError('invalid_outfit', 400);
  }
  if (photo.size > photoLimit || (shoePhoto && shoePhoto.size > photoLimit)) return tryOnError('photo_too_large', 413);
  if (shoeIds !== null && typeof shoeIds !== 'string') return tryOnError('invalid_selection', 400);
  const priorities = parseTryOnPriorities(form.get('priorities'));
  const note = parseTryOnNote(form.get('note'));
  if (!priorities || note === null || (outfitPhoto && note)) return tryOnError('invalid_priorities', 400);

  if (useHostedTryOn()) {
    if (!hostedShoeIds(shoeIds, Boolean(shoePhoto), Boolean(outfitPhoto)) || (outfitPhoto && priorities.length)) {
      return tryOnError(outfitPhoto ? 'invalid_outfit' : 'invalid_selection', 400);
    }
    const config = await hostedCloudflareConfig();
    if (!config) return tryOnError('unavailable', 503);
    const cloudflareModel = config.model;
    const response = await queueHostedTryOn({
      owner, requestId, regenerate, shoeIds, priorities, note, photo, shoePhoto, outfitPhoto, settings, cloudflareModel,
    });
    if (cloudflareModel && (response.ok || response.status === 409)) {
      const { id } = await response.clone().json();
      after(() => runHostedCloudflare(owner, id));
    }
    return response;
  }

  const upload = new FormData();
  upload.set('requestId', requestId);
  if (regenerate) upload.set('regenerate', '1');
  upload.set('photo', photo, 'photo');
  if (shoeIds !== null) upload.set('shoeIds', shoeIds);
  if (shoePhoto) upload.set('shoePhoto', shoePhoto, 'shoe');
  if (outfitPhoto) upload.set('outfitPhoto', outfitPhoto, 'outfit.jpg');
  if (priorities.length) upload.set('priorities', priorities.join(','));

  if (note) upload.set('note', note);

  return tryOnWorker(owner, outfitPhoto ? '/outfit-jobs' : '/jobs', { method: 'POST', body: upload });
}
