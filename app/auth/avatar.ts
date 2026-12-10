export const avatarBucket = 'account-avatars';
export const avatarRevisionCookie = 'the-gu-avatar-revision';
export const avatarSize = 384;
export const avatarFormats = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const avatarUploadLimit = 512 * 1024;

export function avatarObject(userId: string) {
  return `${userId}/avatar.webp`;
}
