import replay from '../data/wardrobe/thumbnails/re-play.webp';
import wabi from '../data/wardrobe/thumbnails/wabi.webp';
import sabi from '../data/wardrobe/thumbnails/sabi.webp';
import uyLinhMoc from '../data/wardrobe/thumbnails/uy-linh-moc.webp';
import uyenMoc from '../data/wardrobe/thumbnails/uyen-moc.webp';
import type { ShoeId } from './catalog';

const thumbnails = { 're-play': replay, wabi, sabi, 'uy-linh-moc': uyLinhMoc, 'uyen-moc': uyenMoc };

export function ShoeThumbnail({ id, alt = '' }: { id: ShoeId; alt?: string }) {
  const { src, width, height } = thumbnails[id];
  return <img src={src} width={width} height={height} alt={alt} loading="lazy" decoding="async" />;
}
