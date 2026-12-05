import type { ShoeId } from '../catalog';

export const photoFormatLabels = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP' };
export const photoFormats = Object.keys(photoFormatLabels);
export const maxPhotoLimitMb = 25;
export const bytesPerMiB = 1024 * 1024;

export type TryOnSettings = { enabled: boolean; photoLimitMb: number; formats: string[] };

export function defaultTryOnSettings(enabled: boolean): TryOnSettings {
  return { enabled, photoLimitMb: 10, formats: photoFormats };
}

export function validTryOnSettings(value: unknown): value is TryOnSettings {
  if (!value || typeof value !== 'object') return false;
  const { enabled, photoLimitMb, formats } = value as TryOnSettings;
  return typeof enabled === 'boolean' && Number.isInteger(photoLimitMb) &&
    photoLimitMb >= 1 && photoLimitMb <= maxPhotoLimitMb &&
    Array.isArray(formats) && formats.length > 0 && formats.every(format => photoFormats.includes(format)) &&
    new Set(formats).size === formats.length;
}

export function tryOnRequestLimit(photoLimit: number) {
  return 2 * photoLimit + 16_384;
}
export const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const customShoeId = 'custom';
export type TryOnShoeId = ShoeId | typeof customShoeId;
export const customShoeName = 'Guốc của bạn';

export type PublishedTryOnPost = {
  id: string;
  shoeId: TryOnShoeId;
  createdAt: number;
  authorName?: string | null;
};

export type ExplorePosts = { posts: PublishedTryOnPost[]; hiddenSampleIds: string[] };

export type TryOnSlotStatus = 'pending' | 'running' | 'ready' | 'failed';

export type TryOnJob = {
  id: string;
  status: 'queued' | 'running' | 'done';
  expiresAt: number | null;
  slots: { shoeId: TryOnShoeId; status: TryOnSlotStatus; published: boolean; removed?: boolean }[];
};
