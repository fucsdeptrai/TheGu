'use server';

import { cookies } from 'next/headers';
import sharp from 'sharp';
import { avatarBucket, avatarFormats, avatarObject, avatarRevisionCookie, avatarSize, avatarUploadLimit } from '../auth/avatar';
import { getAuthConfig } from '../auth/config';
import { createAuthClient } from '../auth/server';

export async function saveAvatar(form: FormData) {
  const config = getAuthConfig();
  const client = await createAuthClient();
  const auth = await client?.auth.getClaims();
  const userId = auth?.data?.claims.sub;
  if (!config || !client || !userId) return { error: 'Hãy đăng nhập lại để đổi ảnh đại diện.' };

  const photo = form.get('avatar');
  if (!(photo instanceof File) || !photo.size || !avatarFormats.some(type => type === photo.type) || photo.size > avatarUploadLimit) {
    return { error: 'Ảnh không hợp lệ. Hãy chọn lại ảnh JPG, PNG hoặc WebP.' };
  }

  let image: Buffer;
  try {
    const source = sharp(Buffer.from(await photo.arrayBuffer()), { limitInputPixels: 4_000_000 });
    const { format, pages } = await source.metadata();
    if (`image/${format}` !== photo.type || (pages ?? 1) > 1) throw new Error('Invalid avatar');
    image = await source.autoOrient().resize(avatarSize, avatarSize, { fit: 'cover' }).webp({ quality: 85 }).toBuffer();
  } catch {
    return { error: 'Không đọc được ảnh. Hãy chọn ảnh khác.' };
  }

  const { error } = await client.storage.from(avatarBucket).upload(avatarObject(userId), image, {
    upsert: true,
    contentType: 'image/webp',
    cacheControl: '0',
  });
  if (error) return { error: 'Chưa lưu được ảnh đại diện. Hãy thử lại.' };

  (await cookies()).set(avatarRevisionCookie, crypto.randomUUID(), { ...config.cookieOptions, path: '/', sameSite: 'lax' });
  return { success: true };
}
