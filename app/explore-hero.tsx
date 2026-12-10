import { ArrowDown } from 'lucide-react';
import discoverImageColors from './discover-image-colors.json';
import { explorePhotos } from './explore-photos';
import styles from './explore-hero.module.css';

const imageColors: Record<string, string | undefined> = discoverImageColors;

export function ExploreHero({ photoId }: { photoId?: string }) {
  const { name, collection, outfit, detail } = explorePhotos(photoId);

  return (
    <section className={styles.hero} aria-labelledby="explore-hero-title">
      <div>
        <p className={styles.slogan}>CHẠM ĐỂ PHỐI, THỬ ĐỂ BẬT GU</p>
        <h1 id="explore-hero-title" tabIndex={-1}>Mặc theo gu<br />của bạn.</h1>
        <p className={styles.intro}>Khám phá cách phối guốc mộc từ cộng đồng Gót Mộc.</p>
        <a className={styles.link} href="#ban-phoi">Xem bản phối <ArrowDown size={17} aria-hidden="true" /></a>
      </div>
      <figure className={styles.visual}>
        <div className={styles.outfit} style={{ backgroundColor: imageColors[outfit.src] }}>
          <img src={outfit.src} alt={outfit.alt} fetchPriority="high" decoding="async" />
        </div>
        <div className={styles.detail} style={{ backgroundColor: imageColors[detail.src] }}>
          <img src={detail.src} alt={detail.alt} decoding="async" />
        </div>
        <figcaption><span>{name}</span><span>{collection}</span></figcaption>
      </figure>
    </section>
  );
}
