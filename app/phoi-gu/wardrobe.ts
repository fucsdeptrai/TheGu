export const bodies = [
  { id: 'dang-thon', name: 'Dáng thon' },
  { id: 'dang-day-dan', name: 'Dáng đầy đặn' },
] as const;

export type Body = (typeof bodies)[number]['id'];

export const scenes = [
  { id: 'studio-moc', name: 'Studio mộc' },
  { id: 'dat-nung', name: 'Đất nung' },
] as const;

export type Scene = (typeof scenes)[number]['id'];

export const categories = [
  { id: 'top', name: 'Áo' },
  { id: 'bottom', name: 'Quần và váy' },
  { id: 'accessory', name: 'Phụ kiện' },
  { id: 'shoe', name: 'Guốc mộc' },
] as const;

export type Category = (typeof categories)[number]['id'];

export const pieces = {
  top: [
    { id: 'ao-linen', name: 'Áo linen kem' },
    { id: 'ao-denim', name: 'Áo khoác denim' },
    { id: 'ao-nau', name: 'Áo hai dây nâu' },
  ],
  bottom: [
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

export function layerImage(body: Body, item: string, angle = 0) {
  return `/wardrobe/${body}/${item}-${String(angle + 90).padStart(3, '0')}.webp`;
}
