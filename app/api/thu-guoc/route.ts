import { getAdminUser, isAdminEmail } from '../../auth/admin';
import { getAuthUser } from '../../auth/server';
import { bytesPerMiB, jobIdPattern, outfitReferenceLimit, outfitReferenceType, parseTryOnPriorities, tryOnRequestLimit } from '../../thu-guoc/contracts';
import { getTryOnSettings, tryOnError, tryOnSameOrigin, tryOnWorker } from '../../thu-guoc/server';
import { queueHostedTryOn, useHostedTryOn } from '../../thu-guoc/hosted';

export const runtime = 'nodejs';

export async function GET() {
  const settings = await getTryOnSettings();
  if (!settings) return tryOnError('unavailable', 503);
  return Response.json(settings, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  if (!tryOnSameOrigin(request)) return tryOnError('forbidden', 403);

  const user = await getAuthUser();
  if (!user) return tryOnError('login_required', 401);
  const admin = isAdminEmail(user.email) ? await getAdminUser() : null;
  if (!admin) return tryOnError('admin_required', 403);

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
  if (!priorities) return tryOnError('invalid_priorities', 400);

  if (useHostedTryOn()) {
    return queueHostedTryOn({ owner: admin.id, requestId, shoeIds, priorities, photo, shoePhoto, outfitPhoto, settings });
  }

  const upload = new FormData();
  upload.set('requestId', requestId);
  upload.set('photo', photo, 'photo');
  if (shoeIds !== null) upload.set('shoeIds', shoeIds);
  if (shoePhoto) upload.set('shoePhoto', shoePhoto, 'shoe');
  if (outfitPhoto) upload.set('outfitPhoto', outfitPhoto, 'outfit.jpg');
  if (priorities.length) upload.set('priorities', priorities.join(','));

  return tryOnWorker(admin.id, outfitPhoto ? '/outfit-jobs' : '/jobs', { method: 'POST', body: upload });
}
