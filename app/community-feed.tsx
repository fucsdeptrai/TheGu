'use client';

import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type PointerEvent } from 'react';
import Link from 'next/link';
import { ChevronDown, Grid2X2, Heart, ListFilter, MessageCircle, Rows2, X } from 'lucide-react';
import { collections, gotMocProfileUrl, samplePosts, shoeLink, shoes, type Shoe } from './catalog';
import { customShoeId, customShoeName, type PublishedTryOnPost } from './thu-guoc/contracts';

const filters = ['Tất cả', ...collections, 'Custom'] as const;
type Filter = (typeof filters)[number];
type Post = {
  id: string;
  date: string;
  shoe?: Shoe;
  image: string;
  alt: string;
  title: string;
  caption?: string;
  published?: boolean;
};
const formatDate = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const visibleImageCallbacks = new WeakMap<Element, () => void>();
let postImageObserver: IntersectionObserver | undefined;

function observePostImage(image: HTMLImageElement, load: () => void) {
  const observer = postImageObserver ??= new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      visibleImageCallbacks.get(entry.target)?.();
      visibleImageCallbacks.delete(entry.target);
    }
  }, { rootMargin: '240px 0px' });

  visibleImageCallbacks.set(image, load);
  observer.observe(image);
  return () => {
    observer.unobserve(image);
    visibleImageCallbacks.delete(image);
  };
}

export function CommunityFeed({ imageUrls }: { imageUrls: Record<string, string> }) {
  const [filter, setFilter] = useState<Filter>('Tất cả');
  const [view, setView] = useState<'list' | 'grid'>('grid');
  const [published, setPublished] = useState<PublishedTryOnPost[]>([]);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [likes, setLikes] = useState<Record<string, boolean>>({});
  const [comments, setComments] = useState<Record<string, string[]>>({});
  const preview = useRef<HTMLDialogElement>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const memberPosts: Post[] = published.map(post => {
    const shoe = shoes.find(shoe => shoe.id === post.shoeId);
    const title = post.shoeId === customShoeId ? 'Thử guốc tự chọn' : `Thử guốc ${shoe?.name}`;
    return { id: post.id, date: new Date(post.createdAt).toISOString(), shoe, image: `/api/kham-pha/${post.id}`, alt: title, title, published: true };
  });
  const posts: Post[] = [...memberPosts, ...samplePosts]
    .filter(post => filter === 'Tất cả' || (post.shoe?.collection ?? 'Custom') === filter)
    .sort((first, second) => Date.parse(second.date) - Date.parse(first.date));

  useEffect(() => {
    const controller = new AbortController();

    async function loadPublishedPosts() {
      try {
        const response = await fetch('/api/kham-pha', { signal: controller.signal });
        if (!response.ok) return;
        const posts: PublishedTryOnPost[] = await response.json();
        if (!controller.signal.aborted && Array.isArray(posts)) setPublished(posts);
      } catch {
        // The catalog is still available when community posts cannot be loaded.
      }
    }

    void loadPublishedPosts();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selectedPost) preview.current?.showModal();
  }, [selectedPost]);

  function renderPost(post: Post, eager: boolean) {
    return (
      <PostCard
        key={post.id}
        post={post}
        imageUrl={imageUrls[post.image]}
        eager={eager}
        liked={Boolean(likes[post.id])}
        comments={comments[post.id] ?? []}
        onLike={() => setLikes(current => ({ ...current, [post.id]: !current[post.id] }))}
        onComment={text => setComments(current => ({ ...current, [post.id]: [...(current[post.id] ?? []), text] }))}
      />
    );
  }

  return (
    <section className="feed" data-view={view} aria-label="Bản phối cộng đồng">
      <header className="feed-heading">
        <h1>Khám <em>phá</em></h1>
        <div className="feed-filter">
          <ListFilter size={16} aria-hidden="true" />
          <select aria-label="Lọc theo bộ sưu tập" value={filter} onChange={event => setFilter(event.currentTarget.value as Filter)}>
            {filters.map(item => <option key={item} value={item}>{item === 'Tất cả' ? 'Tất cả bộ sưu tập' : item}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
        <Link className="button" href="/phoi-gu">Bắt đầu phối</Link>
        <div className="feed-views" role="group" aria-label="Cách hiển thị">
          <button type="button" aria-label="Danh sách" title="Danh sách" aria-pressed={view === 'list'} onClick={() => setView('list')}>
            <Rows2 size={19} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Lưới ảnh" title="Lưới ảnh" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
            <Grid2X2 size={19} aria-hidden="true" />
          </button>
        </div>
      </header>
      {posts.length === 0 ? <p className="panel-note">Chưa có bài đăng trong mục này.</p> : view === 'list' ? (
        <div className="feed-grid">{posts.map((post, index) => renderPost(post, index === 0))}</div>
      ) : (
        <>
          <div className="feed-gallery">
            {posts.map((post, index) => (
              <button key={post.id} type="button" className="gallery-tile" aria-label={post.published ? post.title : undefined} aria-haspopup="dialog" onClick={event => {
                previewTrigger.current = event.currentTarget;
                setSelectedPost(post);
              }}>
                <PostImage post={post} imageUrl={imageUrls[post.image]} eager={index === 0} defer={index >= 4} />
                <span className="gallery-tile-title">{post.title}</span>
              </button>
            ))}
          </div>
          {selectedPost && (
            <dialog ref={preview} className="post-preview" aria-label={selectedPost.title} onClose={event => {
              if (event.target !== event.currentTarget) return;
              setSelectedPost(null);
              previewTrigger.current?.focus({ preventScroll: true });
            }}>
              <div className="post-preview-toolbar">
                <button type="button" className="dialog-close" aria-label="Đóng bài viết" onClick={() => preview.current?.close()}>
                  <X size={23} strokeWidth={1.65} aria-hidden="true" />
                </button>
              </div>
              {renderPost(selectedPost, true)}
            </dialog>
          )}
        </>
      )}
    </section>
  );
}

function PostImage({ post, imageUrl, eager, defer = !eager, className }: {
  post: Post;
  imageUrl?: string;
  eager: boolean;
  defer?: boolean;
  className?: string;
}) {
  const image = useRef<HTMLImageElement>(null);
  const [requested, setRequested] = useState(!defer);
  const [useLocalImage, setUseLocalImage] = useState(false);
  const shouldLoad = !defer || requested;
  const src = !useLocalImage && imageUrl ? imageUrl : post.image;

  useEffect(() => {
    const element = image.current;
    if (!element) return;
    if (shouldLoad) {
      if (src !== post.image && element.complete && !element.naturalWidth) setUseLocalImage(true);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setRequested(true);
      return;
    }

    return observePostImage(element, () => setRequested(true));
  }, [shouldLoad, src, post.image]);

  return (
    <img ref={image} className={className} src={shouldLoad ? src : undefined} alt={post.alt}
      loading={eager ? 'eager' : 'lazy'} decoding="async"
      fetchPriority={eager ? 'high' : undefined}
      onError={shouldLoad && src !== post.image ? () => setUseLocalImage(true) : undefined} />
  );
}

function PostCard({ post, imageUrl, eager, liked, comments, onLike, onComment }: {
  post: Post;
  imageUrl?: string;
  eager: boolean;
  liked: boolean;
  comments: string[];
  onLike: () => void;
  onComment: (text: string) => void;
}) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const commentsId = `binh-luan-${post.id}`;
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const swipeStart = useRef<number | null>(null);
  const swiped = useRef(false);
  const date = <time dateTime={post.date}>{formatDate.format(new Date(post.date))}</time>;

  useEffect(() => {
    const viewport = window.visualViewport;
    const sheet = dialog.current;
    if (!commentsOpen || !viewport || !sheet) return;

    function syncViewport() {
      if (!viewport || !sheet) return;
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      sheet.style.setProperty('--sheet-bottom', `${bottom}px`);
      sheet.style.setProperty('--sheet-viewport', `${viewport.height}px`);
    }

    syncViewport();
    viewport.addEventListener('resize', syncViewport);
    viewport.addEventListener('scroll', syncViewport);
    return () => {
      viewport.removeEventListener('resize', syncViewport);
      viewport.removeEventListener('scroll', syncViewport);
    };
  }, [commentsOpen]);

  function openComments(event: MouseEvent<HTMLButtonElement>) {
    if (!dialog.current || dialog.current.open) return;
    returnFocus.current = event.currentTarget;
    setExpanded(false);
    dialog.current.showModal();
    closeButton.current?.focus({ preventScroll: true });
    setCommentsOpen(true);
  }

  function startSwipe(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    swipeStart.current = event.clientY;
    swiped.current = false;
  }

  function finishSwipe(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || swipeStart.current === null) return;
    const distance = event.clientY - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(distance) < 28) return;
    swiped.current = true;
    setExpanded(distance < 0);
  }

  function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onComment(text);
    setDraft('');
  }

  return (
    <article className="post-card">
      <header className="post-byline">
        {post.published ? (
          <div className="post-author"><span><strong>Thành viên</strong>{date}</span></div>
        ) : (
          <a className="post-author" href={gotMocProfileUrl} aria-label="Hồ sơ Gót Mộc">
            <img src="/got-moc/bieu-tuong.webp" alt="" width={44} height={44} />
            <span><strong>Gót Mộc</strong>{date}</span>
          </a>
        )}
        {post.shoe ? <a className="post-shoe" href={shoeLink(post.shoe.id)}>{post.shoe.name}</a> : <span>{customShoeName}</span>}
      </header>
      <PostImage post={post} imageUrl={imageUrl} eager={eager} className="post-image" />
      <div className="post-body">
        <div className="post-actions">
          <button type="button" aria-label={liked ? 'Bỏ thích' : 'Thích'} aria-pressed={liked} onClick={onLike}>
            <Heart size={23} strokeWidth={1.65} aria-hidden="true" /> <span>{liked ? 1 : 0}</span>
          </button>
          <button type="button" aria-label={comments.length ? `${comments.length} bình luận` : 'Bình luận'}
            aria-expanded={commentsOpen} aria-controls={commentsId} aria-haspopup="dialog" onClick={openComments}>
            <MessageCircle size={23} strokeWidth={1.65} aria-hidden="true" /> <span>{comments.length}</span>
          </button>
        </div>
        <h3>{post.title}</h3>
        {post.caption && <p>{post.caption}</p>}
        {comments.length > 0 && (
          <ul className="comments-preview">
            {comments.slice(-2).map((text, index) => <li key={index}><strong>Bạn</strong> {text}</li>)}
          </ul>
        )}
        <button type="button" className="text-link comments-link" aria-haspopup="dialog" aria-controls={commentsId} onClick={openComments}>
          {comments.length ? `Xem ${comments.length} bình luận` : 'Viết bình luận đầu tiên'}
        </button>
      </div>
      <dialog ref={dialog} id={commentsId} className="comments-dialog" data-expanded={expanded}
        aria-labelledby={`${commentsId}-title`} onClose={() => {
          setCommentsOpen(false);
          returnFocus.current?.focus({ preventScroll: true });
        }}>
        <button className="sheet-grip" type="button" aria-expanded={expanded}
          aria-label={expanded ? 'Thu gọn bình luận' : 'Mở rộng bình luận'}
          onPointerDown={startSwipe} onPointerUp={finishSwipe} onPointerCancel={() => { swipeStart.current = null; }}
          onClick={event => {
            if (event.detail === 0 || !swiped.current) setExpanded(current => !current);
            swiped.current = false;
          }} />
        <div className="comments-drawer">
          <header className="comments-heading">
            <div><h2 id={`${commentsId}-title`}>Bình luận</h2><p>{post.title}</p></div>
            <button ref={closeButton} type="button" className="dialog-close" aria-label="Đóng bình luận" onClick={() => dialog.current?.close()}>
              <X size={23} strokeWidth={1.65} aria-hidden="true" />
            </button>
          </header>
          <div className="comments-list" aria-live="polite">
            {comments.length ? (
              <ul>{comments.map((text, index) => <li key={index}><strong>Bạn</strong> {text}</li>)}</ul>
            ) : <p>Hãy viết bình luận đầu tiên.</p>}
          </div>
          <form className="comments-form" onSubmit={submitComment}>
            <input aria-label="Viết bình luận" placeholder="Viết bình luận…" value={draft} maxLength={300} onChange={event => setDraft(event.target.value)} />
            <button className="button" type="submit" disabled={!draft.trim()}>Gửi</button>
          </form>
        </div>
      </dialog>
    </article>
  );
}
