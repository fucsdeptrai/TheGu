export const gotMocUrl = 'https://gotmoc.online/';
export const gotMocProfileUrl = 'https://www.instagram.com/got_moc/';

export const collections = ['Mộc Re:Play', 'Wabi-Sabi', 'Dấu Ấn Nam Phương'] as const;

export const shoes = [
  { id: 're-play', name: 'Re:Play', collection: 'Mộc Re:Play' },
  { id: 'wabi', name: 'Wabi', collection: 'Wabi-Sabi' },
  { id: 'sabi', name: 'Sabi', collection: 'Wabi-Sabi' },
  { id: 'uy-linh-moc', name: 'Uy Linh Mộc', collection: 'Dấu Ấn Nam Phương' },
  { id: 'uyen-moc', name: 'Uyển Mộc', collection: 'Dấu Ấn Nam Phương' },
] as const;

export type Shoe = (typeof shoes)[number];
export type ShoeId = Shoe['id'];

export function shoeImage(id: ShoeId) {
  return `/got-moc/${id}.webp`;
}

export function shoeLink(id: ShoeId) {
  return `${gotMocUrl}#/${id}`;
}

export const samplePosts = [
  {
    id: 'wabi',
    date: '2026-12-01',
    shoe: shoes[1],
    image: '/got-moc/phoi-wabi.webp',
    alt: 'Váy vàng nhạt nhiều lớp phối với guốc Wabi',
    title: 'Một ngày nhẹ như mây',
    caption: 'Váy vàng nhạt nhiều lớp và guốc Wabi quai hoa sen.',
  },
  {
    id: 're-play',
    date: '2026-11-30',
    shoe: shoes[0],
    image: '/got-moc/phoi-re-play.webp',
    alt: 'Áo khoác đen và phụ kiện kim loại phối với guốc Re:Play',
    title: 'Dạo phố cùng Re:Play',
    caption: 'Áo khoác đen, phụ kiện kim loại và đôi đế gỗ vẽ tay.',
  },
  {
    id: 'uyen-moc',
    date: '2026-11-29',
    shoe: shoes[4],
    image: '/got-moc/phoi-uyen-moc.webp',
    alt: 'Áo kem và váy hồng phối với guốc Uyển Mộc',
    title: 'Một chút Nam Phương',
    caption: 'Áo kem, váy hồng và quai mang họa tiết Tứ Quý của Uyển Mộc.',
  },
];
