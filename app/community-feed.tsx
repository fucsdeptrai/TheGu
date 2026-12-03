'use client';

import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type PointerEvent } from 'react';
import { Heart, MessageCircle, X } from 'lucide-react';
import { collections, gotMocProfileUrl, samplePosts, shoeLink } from './catalog';

type Filter = 'Tất cả' | (typeof collections)[number];
type Post = (typeof samplePosts)[number];
const filters: readonly Filter[] = ['Tất cả', ...collections];
const formatDate = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function CommunityFeed() {
  const [filter, setFilter] = useState<Filter>('Tất cả');
  const [likes, setLikes] = useState<Record<string, boolean>>({});
  const [comments, setComments] = useState<Record<string, string[]>>({});
  const posts = samplePosts.filter(post => filter === 'Tất cả' || post.shoe.collection === filter);

  return (
    <section className="feed" aria-label="Bản phối cộng đồng">
      <div className="filters feed-filters" role="group" aria-label="Lọc theo bộ sưu tập">
        {filters.map(item => (
          <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="feed-grid">
        {posts.map(post => (
          <PostCard
            key={post.id}
            post={post}
            liked={Boolean(likes[post.id])}
            comments={comments[post.id] ?? []}
            onLike={() => setLikes(current => ({ ...current, [post.id]: !current[post.id] }))}
            onComment={text => setComments(current => ({ ...current, [post.id]: [...(current[post.id] ?? []), text] }))}
          />
        ))}
      </div>
    </section>
  );
}

function PostCard({ post, liked, comments, onLike, onComment }: {
  post: Post;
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
        <a className="post-author" href={gotMocProfileUrl} aria-label="Hồ sơ Gót Mộc">
          <img src="/got-moc/bieu-tuong.webp" alt="" width={44} height={44} />
          <span><strong>Gót Mộc</strong><time dateTime={post.date}>{formatDate.format(new Date(post.date))}</time></span>
        </a>
        <a className="post-shoe" href={shoeLink(post.shoe.id)}>{post.shoe.name}</a>
      </header>
      <img className="post-image" src={post.image} alt={post.alt} loading={post.id === samplePosts[0].id ? 'eager' : 'lazy'} />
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
        <p>{post.caption}</p>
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
