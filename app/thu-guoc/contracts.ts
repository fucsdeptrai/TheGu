import type { ShoeId } from '../catalog';

export const photoFormats = ['image/jpeg', 'image/png', 'image/webp'];
export const photoLimit = 10 * 1024 * 1024;
export const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type TryOnSlotStatus = 'pending' | 'running' | 'ready' | 'failed';

export type TryOnJob = {
  id: string;
  status: 'queued' | 'running' | 'done';
  expiresAt: number | null;
  slots: { shoeId: ShoeId; status: TryOnSlotStatus }[];
};
