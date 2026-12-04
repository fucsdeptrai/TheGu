import { shoes, type ShoeId } from './catalog';

type Photo = { src: string; alt: string };
type PhotoPair = { outfit: Photo; detail: Photo };

export const explorePhotoCookie = 'the-gu-explore-photo';

const photos: Record<ShoeId, PhotoPair> = {
  wabi: {
    outfit: { src: '/got-moc/hero-wabi.webp', alt: 'Bản phối váy kem với guốc Wabi' },
    detail: { src: '/got-moc/hero-chi-tiet.webp', alt: 'Cận cảnh quai hoa và đế gỗ của guốc Wabi' },
  },
  sabi: {
    outfit: { src: '/got-moc/kham-pha/sabi-denim.webp', alt: 'Bản phối denim xanh với túi nâu và guốc Sabi' },
    detail: { src: '/got-moc/kham-pha/sabi-tui-nau.webp', alt: 'Cận cảnh guốc Sabi quai denim và đế gỗ sáng' },
  },
  're-play': {
    outfit: { src: '/got-moc/kham-pha/re-play-lop-ao-den.webp', alt: 'Bản phối tông đen với guốc Re:Play' },
    detail: { src: '/got-moc/kham-pha/re-play-net-ve-go.webp', alt: 'Cận cảnh họa tiết trên đế gỗ của guốc Re:Play' },
  },
  'uy-linh-moc': {
    outfit: { src: '/got-moc/kham-pha/uy-linh-moc-vay-trang.webp', alt: 'Bản phối váy trắng xòe với guốc Uy Linh Mộc' },
    detail: { src: '/got-moc/kham-pha/uy-linh-moc-de-cham.webp', alt: 'Cận cảnh quai trắng và đế chạm của guốc Uy Linh Mộc' },
  },
  'uyen-moc': {
    outfit: { src: '/got-moc/kham-pha/uyen-moc-goc-hong.webp', alt: 'Bản phối váy hồng nhiều lớp với guốc Uyển Mộc' },
    detail: { src: '/got-moc/kham-pha/uyen-moc-quai-hoa.webp', alt: 'Cận cảnh quai hoa và đế gỗ sáng của guốc Uyển Mộc' },
  },
};

export function chooseExplorePhoto(previous: string | undefined) {
  const available = shoes.filter(shoe => shoe.id !== previous);
  return available[Math.floor(Math.random() * available.length)].id;
}

export function explorePhotos(id: string | undefined) {
  const shoe = shoes.find(shoe => shoe.id === id) ?? shoes[0];
  return { name: shoe.name, collection: shoe.collection, ...photos[shoe.id] };
}
