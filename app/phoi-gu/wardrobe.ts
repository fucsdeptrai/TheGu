import type { StaticImageData } from 'next/image';
import type { ShoeId } from '../catalog';
import hospital from '../../data/wardrobe/inventory/benh-vien.webp';
import office from '../../data/wardrobe/inventory/cong-so.webp';
import fullBody from '../../data/wardrobe/inventory/dang-day-dan-0.webp';
import slenderBody from '../../data/wardrobe/inventory/dang-manh-0.webp';
import petiteBody from '../../data/wardrobe/inventory/dang-thap-0.webp';
import slimBody from '../../data/wardrobe/inventory/dang-thon-0.webp';
import school from '../../data/wardrobe/inventory/truong-hoc.webp';
import slimShirt from '../../data/wardrobe/inventory/layers/dang-thon/ao-so-mi-0.webp';
import slimAoDai from '../../data/wardrobe/inventory/layers/dang-thon/ao-dai-0.webp';
import slimShortSkirt from '../../data/wardrobe/inventory/layers/dang-thon/vay-ngan-0.webp';
import slimLongSkirt from '../../data/wardrobe/inventory/layers/dang-thon/vay-dai-0.webp';
import fullShirt from '../../data/wardrobe/inventory/layers/dang-day-dan/ao-so-mi-0.webp';
import fullAoDai from '../../data/wardrobe/inventory/layers/dang-day-dan/ao-dai-0.webp';
import fullShortSkirt from '../../data/wardrobe/inventory/layers/dang-day-dan/vay-ngan-0.webp';
import fullLongSkirt from '../../data/wardrobe/inventory/layers/dang-day-dan/vay-dai-0.webp';
import slenderShirt from '../../data/wardrobe/inventory/layers/dang-manh/ao-so-mi-0.webp';
import slenderAoDai from '../../data/wardrobe/inventory/layers/dang-manh/ao-dai-0.webp';
import slenderShortSkirt from '../../data/wardrobe/inventory/layers/dang-manh/vay-ngan-0.webp';
import slenderLongSkirt from '../../data/wardrobe/inventory/layers/dang-manh/vay-dai-0.webp';
import petiteShirt from '../../data/wardrobe/inventory/layers/dang-thap/ao-so-mi-0.webp';
import petiteAoDai from '../../data/wardrobe/inventory/layers/dang-thap/ao-dai-0.webp';
import petiteShortSkirt from '../../data/wardrobe/inventory/layers/dang-thap/vay-ngan-0.webp';
import petiteLongSkirt from '../../data/wardrobe/inventory/layers/dang-thap/vay-dai-0.webp';
import { symmetricSideLayers } from './side-layers';

export const bodies = [
  { id: 'dang-thon', name: 'Dáng thon' },
  { id: 'dang-manh', name: 'Dáng mảnh' },
  { id: 'dang-thap', name: 'Dáng thấp' },
  { id: 'dang-day-dan', name: 'Dáng đầy đặn' },
] as const;

export type Body = (typeof bodies)[number]['id'];

export const scenes = [
  { id: 'cong-so', name: 'Công sở', image: office },
  { id: 'truong-hoc', name: 'Trường học', image: school },
  { id: 'benh-vien', name: 'Bệnh viện', image: hospital },
] as const;

export type Scene = (typeof scenes)[number];

export const categories = [
  { id: 'top', name: 'Áo' },
  { id: 'bottom', name: 'Quần và váy' },
  { id: 'accessory', name: 'Phụ kiện' },
  { id: 'shoe', name: 'Guốc mộc' },
] as const;

export type Category = (typeof categories)[number]['id'];

export const pieces = {
  top: [
    { id: 'ao-so-mi', name: 'Áo sơ mi kem' },
    { id: 'ao-dai', name: 'Áo dài đỏ đất' },
    { id: 'ao-linen', name: 'Áo linen kem' },
    { id: 'ao-denim', name: 'Áo khoác denim' },
    { id: 'ao-nau', name: 'Áo hai dây nâu' },
  ],
  bottom: [
    { id: 'vay-ngan', name: 'Chân váy ngắn' },
    { id: 'vay-dai', name: 'Chân váy dài' },
    { id: 'quan-den', name: 'Quần suông đen' },
    { id: 'vay-lua', name: 'Váy xếp ly' },
    { id: 'quan-cham', name: 'Quần ống rộng chàm' },
  ],
  accessory: [
    { id: 'tui-da', name: 'Túi da nâu' },
    { id: 'khuyen-vang', name: 'Khuyên vàng', thumbnailAngle: -90 },
    { id: 'kep-toc', name: 'Kẹp tóc ngà', thumbnailAngle: -90 },
  ],
} as const;

const layerImages: Record<Body, Partial<Record<string, Partial<Record<number, StaticImageData>>>>> = {
  'dang-thon': {
    body: { 0: slimBody },
    'ao-so-mi': { 0: slimShirt },
    'ao-dai': { 0: slimAoDai },
    'vay-ngan': { 0: slimShortSkirt },
    'vay-dai': { 0: slimLongSkirt },
  },
  'dang-day-dan': {
    body: { 0: fullBody },
    'ao-so-mi': { 0: fullShirt },
    'ao-dai': { 0: fullAoDai },
    'vay-ngan': { 0: fullShortSkirt },
    'vay-dai': { 0: fullLongSkirt },
  },
  'dang-manh': {
    body: { 0: slenderBody },
    'ao-so-mi': { 0: slenderShirt },
    'ao-dai': { 0: slenderAoDai },
    'vay-ngan': { 0: slenderShortSkirt },
    'vay-dai': { 0: slenderLongSkirt },
  },
  'dang-thap': {
    body: { 0: petiteBody },
    'ao-so-mi': { 0: petiteShirt },
    'ao-dai': { 0: petiteAoDai },
    'vay-ngan': { 0: petiteShortSkirt },
    'vay-dai': { 0: petiteLongSkirt },
  },
};

export function layerImage(body: Body, item: string, angle = 0) {
  const exact = layerImages[body][item]?.[angle];
  if (exact) return { src: exact.src, mirrored: false };

  const side = symmetricSideLayers[body][item]?.[Math.abs(angle)];
  return side ? { src: side.src, mirrored: angle < 0 } : undefined;
}

export function fittedShoeLayer(body: Body, shoe: ShoeId, angle: number, wearsAoDai: boolean) {
  const outfit = wearsAoDai ? '-ao-dai' : '';
  return {
    src: `/wardrobe/fitted-shoes/${body}/${shoe}-${Math.abs(angle)}${outfit}.webp`,
    mirrored: angle < 0,
  };
}
