import type { ShoeId } from '../catalog';

export const photoFormatLabels = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP' };
export const photoFormats = Object.keys(photoFormatLabels);
export const maxPhotoLimitMb = 25;
export const bytesPerMiB = 1024 * 1024;
export const outfitReferenceType = 'image/jpeg';
export const outfitReferenceLimit = bytesPerMiB;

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

export const tryOnPriorities = [
  { id: 'details', label: 'Giữ rõ chi tiết quai và đế guốc' },
  { id: 'fit', label: 'Chỉnh guốc ôm chân theo dáng đứng' },
  { id: 'shadows', label: 'Làm bóng dưới đế tự nhiên' },
] as const;

export type TryOnPriority = (typeof tryOnPriorities)[number]['id'];

export function parseTryOnPriorities(value: unknown): TryOnPriority[] | null {
  if (value === null || value === '') return [];
  if (typeof value !== 'string') return null;
  const requested = value.split(',');
  const priorities = tryOnPriorities.map(({ id }) => id).filter(id => requested.includes(id));
  return requested.length === priorities.length ? priorities : null;
}

export type PublishedTryOnPost = {
  id: string;
  shoeId: TryOnShoeId;
  createdAt: number;
  authorName?: string | null;
  imageColor?: string | null;
};

export type ExplorePosts = { posts: PublishedTryOnPost[]; hiddenSampleIds: string[] };

export type TryOnSlotStatus = 'pending' | 'running' | 'ready' | 'failed';

export type TryOnJob = {
  id: string;
  kind?: 'shoe' | 'outfit';
  status: 'queued' | 'running' | 'done';
  expiresAt: number | null;
  error?: string | null;
  slots: { shoeId: TryOnShoeId; status: TryOnSlotStatus; published: boolean; removed?: boolean }[];
};
