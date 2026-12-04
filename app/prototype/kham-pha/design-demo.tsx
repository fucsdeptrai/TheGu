'use client';

import { ArrowDown, ArrowLeft, ArrowRight, Bell, Compass, LayoutGrid, Plus, Rows2, SlidersHorizontal, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { collections, samplePosts } from '../../catalog';
import styles from './design-demo.module.css';

// Ba bố cục tĩnh cho Khám phá, chuyển bằng ?variant=A, B hoặc C.
const variants = ['A', 'B', 'C'] as const;
type Variant = (typeof variants)[number];
const variantNames = { A: 'Tạp chí', B: 'Lookbook', C: 'Thư viện' };
const [denim, white, black, cream, pink, indigo, wood, pleats, curve, floral] = samplePosts;
const collectionNames = ['Tất cả', ...collections, 'Custom'];

export function DesignDemo({ initialVariant }: { initialVariant: Variant }) {
  const [variant, setVariant] = useState(initialVariant);

  function switchBy(direction: number) {
    const next = variants[(variants.indexOf(variant) + direction + variants.length) % variants.length];
    const url = new URL(window.location.href);
    url.searchParams.set('variant', next);
    url.hash = '';
    window.history.replaceState(null, '', url);
    setVariant(next);
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        switchBy(event.key === 'ArrowLeft' ? -1 : 1);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className={`${styles.root} ${variant === 'B' ? styles.dark : ''}`}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brand}>
            <img src="/got-moc/bieu-tuong.webp" alt="" width={36} height={36} />
            <span>The Gu</span>
          </div>
          <div className={styles.navigation}>
            <span className={styles.current}><Compass size={16} aria-hidden="true" /> Khám phá</span>
            <span>Phối gu</span>
            <span><Plus size={17} aria-hidden="true" /> Thử guốc AI</span>
          </div>
          <div className={styles.account}>
            <Bell size={19} strokeWidth={1.6} aria-hidden="true" />
            <span className={styles.accountLabel}><UserRound size={16} aria-hidden="true" /> Đăng nhập</span>
          </div>
        </div>
      </header>

      {variant === 'A' && <VariantA />}
      {variant === 'B' && <VariantB />}
      {variant === 'C' && <VariantC />}

      <div className={styles.switcher} aria-label="Đổi bố cục demo" role="group">
        <button type="button" onClick={() => switchBy(-1)} aria-label="Bố cục trước"><ArrowLeft size={19} aria-hidden="true" /></button>
        <span aria-live="polite">{variant} / {variantNames[variant]}</span>
        <button type="button" onClick={() => switchBy(1)} aria-label="Bố cục tiếp theo"><ArrowRight size={19} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

function CollectionLabels() {
  return collectionNames.map((name, index) => <span key={name} className={index === 0 ? styles.activeCollection : ''}>{name}</span>);
}

function ViewSample() {
  return (
    <div className={styles.viewSample} aria-label="Chế độ lưới ảnh" role="img">
      <span><Rows2 size={17} aria-hidden="true" /></span>
      <span><LayoutGrid size={17} aria-hidden="true" /></span>
    </div>
  );
}

function GalleryTile({ post, eager = false }: { post: (typeof samplePosts)[number]; eager?: boolean }) {
  return (
    <figure className={styles.tile}>
      <div className={styles.tileImage}>
        <img src={post.image} alt={post.alt} loading={eager ? 'eager' : 'lazy'} />
      </div>
      <figcaption>
        <span>{post.shoe.name}</span>
        <h3>{post.title}</h3>
      </figcaption>
    </figure>
  );
}

function VariantA() {
  return (
    <div className={styles.wrap}>
      <section className={styles.editorial} aria-labelledby="prototype-hero">
        <div className={styles.editorialCopy}>
          <h1 id="prototype-hero">Mặc theo gu<br />của bạn.</h1>
          <p>Khám phá cách phối guốc mộc từ cộng đồng Gót Mộc.</p>
          <a className={styles.heroLink} href="#ban-phoi">Xem bản phối <ArrowDown size={17} aria-hidden="true" /></a>
        </div>
        <figure className={styles.editorialVisual}>
          <div className={styles.editorialMain}>
            <img src="/got-moc/hero-wabi.webp" alt="Bản phối váy kem với guốc Wabi" fetchPriority="high" />
          </div>
          <div className={styles.editorialDetail}>
            <img src="/got-moc/hero-chi-tiet.webp" alt="Cận cảnh quai hoa và đế gỗ của guốc Wabi" />
          </div>
          <figcaption><span>Wabi</span><span>Wabi-Sabi</span></figcaption>
        </figure>
      </section>
      <section id="ban-phoi" className={styles.community} aria-labelledby="prototype-community">
        <div className={styles.sectionHeading}>
          <h2 id="prototype-community">Bản phối cộng đồng</h2>
          <ViewSample />
        </div>
        <div className={styles.collectionRow}><CollectionLabels /></div>
        <div className={styles.editorialGrid}>
          {[denim, white, pink, black].map(post => <GalleryTile key={post.id} post={post} />)}
        </div>
      </section>
    </div>
  );
}

function VariantB() {
  return (
    <div className={styles.lookbook}>
      <section aria-labelledby="prototype-lookbook">
        <div className={styles.lookbookTitle}>
          <h1 id="prototype-lookbook">Mỗi đôi, một gu.</h1>
          <p>Khám phá guốc mộc qua những bản phối của cộng đồng.</p>
        </div>
        <div className={styles.lookbookStrip}>
          {[curve, white, denim].map(post => (
            <figure className={styles.plate} key={post.id}>
              <img src={post.image} alt={post.alt} fetchPriority={post === white ? 'high' : undefined} />
              <figcaption><span>{post.shoe.name}</span><h2>{post.title}</h2></figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section className={`${styles.wrap} ${styles.lookbookShelf}`} aria-labelledby="prototype-shelf">
        <div className={styles.sectionHeading}><h2 id="prototype-shelf">Xem theo bộ sưu tập</h2></div>
        <div className={styles.collectionRow}><CollectionLabels /></div>
        <div className={styles.editorialGrid}>
          {[pink, black, cream, floral].map(post => <GalleryTile key={post.id} post={post} />)}
        </div>
      </section>
    </div>
  );
}

function VariantC() {
  return (
    <section className={`${styles.wrap} ${styles.library}`} aria-labelledby="prototype-library">
      <aside className={styles.libraryAside}>
        <h1 id="prototype-library">Khám phá</h1>
        <p>Những bản phối guốc mộc từ cộng đồng Gót Mộc.</p>
        <div className={styles.libraryFilters}>
          <h2><SlidersHorizontal size={17} aria-hidden="true" /> Bộ sưu tập</h2>
          <div><CollectionLabels /></div>
        </div>
      </aside>
      <div className={styles.libraryContent}>
        <div className={styles.libraryToolbar}><h2>Bản phối cộng đồng</h2><ViewSample /></div>
        <div className={styles.libraryGrid}>
          {[indigo, pink, denim, white, black, pleats, floral, wood, cream].map((post, index) => <GalleryTile key={post.id} post={post} eager={index < 3} />)}
        </div>
      </div>
    </section>
  );
}
