import type { ShoeId } from '../catalog';

export const photoFormats = ['image/jpeg', 'image/png', 'image/webp'];
export const photoLimit = 10 * 1024 * 1024;
export const tryOnRequestLimit = 2 * photoLimit + 16_384;
export const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const customShoeId = 'custom';
export type TryOnShoeId = ShoeId | typeof customShoeId;
export const customShoeName = 'Guốc của bạn';

export type PublishedTryOnPost = {
  id: string;
  shoeId: TryOnShoeId;
  createdAt: number;
};

export type TryOnSlotStatus = 'pending' | 'running' | 'ready' | 'failed';

export type TryOnJob = {
  id: string;
  status: 'queued' | 'running' | 'done';
  expiresAt: number | null;
  slots: { shoeId: TryOnShoeId; status: TryOnSlotStatus; published: boolean }[];
};
