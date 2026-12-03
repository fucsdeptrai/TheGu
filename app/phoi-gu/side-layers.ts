import type { StaticImageData } from 'next/image';
import type { Body } from './wardrobe';
import slimBody45 from '../../data/wardrobe/inventory/layers/dang-thon/body-45.webp';
import slimBody90 from '../../data/wardrobe/inventory/layers/dang-thon/body-90.webp';
import slimShirt45 from '../../data/wardrobe/inventory/layers/dang-thon/ao-so-mi-45.webp';
import slimShirt90 from '../../data/wardrobe/inventory/layers/dang-thon/ao-so-mi-90.webp';
import slimAoDai45 from '../../data/wardrobe/inventory/layers/dang-thon/ao-dai-45.webp';
import slimAoDai90 from '../../data/wardrobe/inventory/layers/dang-thon/ao-dai-90.webp';
import slimShortSkirt45 from '../../data/wardrobe/inventory/layers/dang-thon/vay-ngan-45.webp';
import slimShortSkirt90 from '../../data/wardrobe/inventory/layers/dang-thon/vay-ngan-90.webp';
import slimLongSkirt45 from '../../data/wardrobe/inventory/layers/dang-thon/vay-dai-45.webp';
import slimLongSkirt90 from '../../data/wardrobe/inventory/layers/dang-thon/vay-dai-90.webp';
import fullBody45 from '../../data/wardrobe/inventory/layers/dang-day-dan/body-45.webp';
import fullBody90 from '../../data/wardrobe/inventory/layers/dang-day-dan/body-90.webp';
import fullShirt45 from '../../data/wardrobe/inventory/layers/dang-day-dan/ao-so-mi-45.webp';
import fullShirt90 from '../../data/wardrobe/inventory/layers/dang-day-dan/ao-so-mi-90.webp';
import fullAoDai45 from '../../data/wardrobe/inventory/layers/dang-day-dan/ao-dai-45.webp';
import fullAoDai90 from '../../data/wardrobe/inventory/layers/dang-day-dan/ao-dai-90.webp';
import fullShortSkirt45 from '../../data/wardrobe/inventory/layers/dang-day-dan/vay-ngan-45.webp';
import fullShortSkirt90 from '../../data/wardrobe/inventory/layers/dang-day-dan/vay-ngan-90.webp';
import fullLongSkirt45 from '../../data/wardrobe/inventory/layers/dang-day-dan/vay-dai-45.webp';
import fullLongSkirt90 from '../../data/wardrobe/inventory/layers/dang-day-dan/vay-dai-90.webp';
import slenderBody45 from '../../data/wardrobe/inventory/layers/dang-manh/body-45.webp';
import slenderBody90 from '../../data/wardrobe/inventory/layers/dang-manh/body-90.webp';
import slenderShirt45 from '../../data/wardrobe/inventory/layers/dang-manh/ao-so-mi-45.webp';
import slenderShirt90 from '../../data/wardrobe/inventory/layers/dang-manh/ao-so-mi-90.webp';
import slenderAoDai45 from '../../data/wardrobe/inventory/layers/dang-manh/ao-dai-45.webp';
import slenderAoDai90 from '../../data/wardrobe/inventory/layers/dang-manh/ao-dai-90.webp';
import slenderShortSkirt45 from '../../data/wardrobe/inventory/layers/dang-manh/vay-ngan-45.webp';
import slenderShortSkirt90 from '../../data/wardrobe/inventory/layers/dang-manh/vay-ngan-90.webp';
import slenderLongSkirt45 from '../../data/wardrobe/inventory/layers/dang-manh/vay-dai-45.webp';
import slenderLongSkirt90 from '../../data/wardrobe/inventory/layers/dang-manh/vay-dai-90.webp';
import petiteBody45 from '../../data/wardrobe/inventory/layers/dang-thap/body-45.webp';
import petiteBody90 from '../../data/wardrobe/inventory/layers/dang-thap/body-90.webp';
import petiteShirt45 from '../../data/wardrobe/inventory/layers/dang-thap/ao-so-mi-45.webp';
import petiteShirt90 from '../../data/wardrobe/inventory/layers/dang-thap/ao-so-mi-90.webp';
import petiteAoDai45 from '../../data/wardrobe/inventory/layers/dang-thap/ao-dai-45.webp';
import petiteAoDai90 from '../../data/wardrobe/inventory/layers/dang-thap/ao-dai-90.webp';
import petiteShortSkirt45 from '../../data/wardrobe/inventory/layers/dang-thap/vay-ngan-45.webp';
import petiteShortSkirt90 from '../../data/wardrobe/inventory/layers/dang-thap/vay-ngan-90.webp';
import petiteLongSkirt45 from '../../data/wardrobe/inventory/layers/dang-thap/vay-dai-45.webp';
import petiteLongSkirt90 from '../../data/wardrobe/inventory/layers/dang-thap/vay-dai-90.webp';

export const symmetricSideLayers: Record<Body, Partial<Record<string, Partial<Record<number, StaticImageData>>>>> = {
  'dang-thon': {
    body: { 45: slimBody45, 90: slimBody90 },
    'ao-so-mi': { 45: slimShirt45, 90: slimShirt90 },
    'ao-dai': { 45: slimAoDai45, 90: slimAoDai90 },
    'vay-ngan': { 45: slimShortSkirt45, 90: slimShortSkirt90 },
    'vay-dai': { 45: slimLongSkirt45, 90: slimLongSkirt90 },
  },
  'dang-day-dan': {
    body: { 45: fullBody45, 90: fullBody90 },
    'ao-so-mi': { 45: fullShirt45, 90: fullShirt90 },
    'ao-dai': { 45: fullAoDai45, 90: fullAoDai90 },
    'vay-ngan': { 45: fullShortSkirt45, 90: fullShortSkirt90 },
    'vay-dai': { 45: fullLongSkirt45, 90: fullLongSkirt90 },
  },
  'dang-manh': {
    body: { 45: slenderBody45, 90: slenderBody90 },
    'ao-so-mi': { 45: slenderShirt45, 90: slenderShirt90 },
    'ao-dai': { 45: slenderAoDai45, 90: slenderAoDai90 },
    'vay-ngan': { 45: slenderShortSkirt45, 90: slenderShortSkirt90 },
    'vay-dai': { 45: slenderLongSkirt45, 90: slenderLongSkirt90 },
  },
  'dang-thap': {
    body: { 45: petiteBody45, 90: petiteBody90 },
    'ao-so-mi': { 45: petiteShirt45, 90: petiteShirt90 },
    'ao-dai': { 45: petiteAoDai45, 90: petiteAoDai90 },
    'vay-ngan': { 45: petiteShortSkirt45, 90: petiteShortSkirt90 },
    'vay-dai': { 45: petiteLongSkirt45, 90: petiteLongSkirt90 },
  },
};
