'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Grid2X2, Heart, MessageCircle, Rows2, X } from 'lucide-react';
import { collections, gotMocProfileUrl, samplePosts, shoeLink, shoes, type Shoe } from './catalog';
import type { CommunityAction, PostActivity, PostComment, PostThread } from './community-contracts';
import discoverImageColors from './discover-image-colors.json';
import { customShoeId, customShoeName, type ExplorePosts } from './thu-guoc/contracts';

const CommentsDialog = dynamic(() => import('./comments-dialog'));
const filters = ['Tất cả', ...collections, 'Custom'] as const;
type Filter = (typeof filters)[number];
type Post = {
  id: string;
  date: string;
  shoe?: Shoe;
  lookbookName?: string;
  image: string;
  imageColor?: string | null;
  alt: string;
  title: string;
  caption?: string;
  published?: boolean;
  authorName?: string | null;
};
type PostSnapshot = { activity: PostActivity; comments?: PostComment[] };
const emptyActivity: PostActivity = { likes: 0, liked: false, comments: 0 };
const interactionError = 'Hiện chưa thể cập nhật tương tác. Bạn thử lại nhé.';
const formatDate = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const sampleImageColors: Record<string, string | undefined> = discoverImageColors;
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

function reactionActivity({ likes, liked }: Pick<PostActivity, 'likes' | 'liked'>, nextLiked: boolean) {
  return { liked: nextLiked, likes: liked === nextLiked ? likes : Math.max(0, likes + (nextLiked ? 1 : -1)) };
}

export function CommunityFeed({ feed, imageUrls, commentAuthor, communityConfigured }: {
  feed: ExplorePosts | 'unavailable';
  imageUrls: Record<string, string>;
  commentAuthor: string | null;
  communityConfigured: boolean;
}) {
  const search = useSearchParams();
  const [filter, setFilter] = useState<Filter>('Tất cả');
  const [view, setView] = useState<'list' | 'grid'>('grid');
  const [previewPostId, setPreviewPostId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Record<string, PostSnapshot>>({});
  const [pendingActions, setPendingActions] = useState<Record<string, CommunityAction | null>>({});
  const [targetComment, setTargetComment] = useState<string | null>(null);
  const inFlight = useRef(new Set<string>());
  const savedWrites = useRef(new Map<string, PostSnapshot>());
  const preview = useRef<HTMLDialogElement>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const previewDirection = useRef<'previous' | 'next' | null>(null);
  const memberPosts: Post[] = (feed === 'unavailable' ? [] : feed.posts).map(post => {
    const shoe = shoes.find(shoe => shoe.id === post.shoeId);
    const title = post.shoeId === customShoeId ? 'Thử guốc tự chọn' : `Thử guốc ${shoe?.name}`;
    return {
      id: post.id, date: new Date(post.createdAt).toISOString(), shoe, image: `/api/kham-pha/${post.id}`,
      imageColor: post.imageColor, caption: post.caption ?? undefined, alt: title, title, published: true, authorName: post.authorName,
    };
  });
  const visibleSamples = feed === 'unavailable' ? [] : samplePosts.filter(post => !feed.hiddenSampleIds.includes(post.id))
    .map(post => ({ ...post, imageColor: sampleImageColors[post.image] }));
  const allPosts: Post[] = [...memberPosts, ...visibleSamples];
  const linkedPostId = allPosts.find(post => post.id === search.get('bai'))?.id;
  const linkedComment = search.get('binh-luan');
  const selectedPostId = linkedPostId ?? previewPostId;
  let posts = allPosts
    .filter(post => linkedPostId || filter === 'Tất cả' || (post.shoe?.collection ?? (post.published ? 'Custom' : undefined)) === filter)
    .sort((first, second) => Date.parse(second.date) - Date.parse(first.date));

  if (filter === 'Tất cả' || linkedPostId) {
    const lookbookPosts = posts.filter(post => post.lookbookName);
    const otherSamples = posts.filter(post => !post.published && !post.lookbookName);
    const alternatingSamples = Array.from({ length: Math.max(lookbookPosts.length, otherSamples.length) },
      (_, index) => [lookbookPosts[index], otherSamples[index]]).flat().filter(Boolean);
    let sampleIndex = 0;
    posts = posts.map(post => post.published ? post : alternatingSamples[sampleIndex++]);
  }
  const selectedIndex = posts.findIndex(post => post.id === selectedPostId);
  const selectedPost = posts[selectedIndex];

  useEffect(() => {
    if (!communityConfigured || feed === 'unavailable') return;
    const controller = new AbortController();

    fetch('/api/kham-pha/tuong-tac', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then((summaries: Record<string, PostActivity> | null) => {
        if (!summaries || controller.signal.aborted) return;
        const initial = Object.fromEntries(Object.entries(summaries).map(([id, activity]) => [id, { activity }]));
        setSnapshots(current => ({ ...initial, ...current }));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [communityConfigured, feed]);

  useEffect(() => {
    if (!linkedPostId) return;
    setFilter('Tất cả');
    previewTrigger.current = null;
  }, [linkedPostId]);

  useEffect(() => {
    const dialog = preview.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    setTargetComment(selectedPostId && selectedPostId === linkedPostId ? linkedComment : null);
    if (previewDirection.current) {
      dialog.querySelector<HTMLButtonElement>(`[data-direction="${previewDirection.current}"]`)?.focus({ preventScroll: true });
      previewDirection.current = null;
    }
  }, [selectedPostId, linkedPostId, linkedComment]);

  function clearPostLink() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('bai')) return;
    url.searchParams.delete('bai');
    url.searchParams.delete('binh-luan');
    window.history.replaceState(null, '', url);
  }

  function closePreview() {
    preview.current?.close();
    clearPostLink();
    setTargetComment(null);
    setPreviewPostId(null);
    (previewTrigger.current ?? document.querySelector<HTMLButtonElement>('.feed-views button[aria-pressed="true"]'))?.focus({ preventScroll: true });
  }

  function movePreview(direction: 'previous' | 'next') {
    if (posts.length < 2) return;
    const offset = direction === 'previous' ? -1 : 1;
    previewDirection.current = direction;
    clearPostLink();
    setPreviewPostId(posts[(selectedIndex + offset + posts.length) % posts.length].id);
  }

  async function loadThread(postId: string, signal: AbortSignal) {
    const before = savedWrites.current.get(postId);
    const response = await fetch(`/api/kham-pha/${postId}/tuong-tac`, { signal });
    if (!response.ok) throw new Error();
    const thread: PostThread = await response.json();
    if (signal.aborted) return;

    const after = savedWrites.current.get(postId);
    // Keep fields confirmed by a write while this read was in flight.
    const activity = after && after.activity !== before?.activity ? after.activity : thread.activity;
    const comments = after?.comments && after.comments !== before?.comments ? after.comments : thread.comments;
    setSnapshots(current => ({ ...current, [postId]: { activity, comments } }));
  }

  async function interact(postId: string, action: CommunityAction) {
    if (inFlight.current.has(postId)) return false;
    inFlight.current.add(postId);
    setPendingActions(current => ({ ...current, [postId]: action }));
    try {
      const response = await fetch(`/api/kham-pha/${postId}/tuong-tac`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action),
      });
      if (!response.ok) throw new Error();
      const result: PostSnapshot = await response.json();
      savedWrites.current.set(postId, { ...savedWrites.current.get(postId), ...result });
      setSnapshots(current => ({ ...current, [postId]: { ...current[postId], ...result } }));
      return true;
    } catch {
      return false;
    } finally {
      inFlight.current.delete(postId);
      setPendingActions(current => ({ ...current, [postId]: null }));
    }
  }

  function renderPost(post: Post, eager: boolean, imageControls?: ReactNode, commentId?: string | null) {
    const snapshot = snapshots[post.id];
    const action = pendingActions[post.id];
    let activity = snapshot?.activity ?? emptyActivity;
    let comments = snapshot?.comments ?? null;
    if (action?.type === 'reaction') {
      if (action.commentId === null) activity = { ...activity, ...reactionActivity(activity, action.liked) };
      else comments = comments?.map(comment => comment.id === action.commentId
        ? { ...comment, ...reactionActivity(comment, action.liked) } : comment) ?? null;
    } else if (action?.type === 'comment' && commentAuthor !== null && !comments?.some(comment => comment.id === action.id)) {
      activity = { ...activity, comments: activity.comments + 1 };
      comments = [...(comments ?? []), { id: action.id, parentId: action.parentId, author: commentAuthor, text: action.text, likes: 0, liked: false }];
    }

    return (
      <PostCard
        key={`${post.id}${commentId ? `:${commentId}` : ''}`}
        post={post}
        imageUrl={imageUrls[post.image]}
        eager={eager}
        imageControls={imageControls}
        activity={activity}
        comments={comments}
        pendingAction={action}
        signedIn={commentAuthor !== null}
        targetComment={commentId}
        onLoadComments={signal => loadThread(post.id, signal)}
        onInteract={action => interact(post.id, action)}
      />
    );
  }

  return (
    <section className="feed" data-view={view} aria-labelledby="feed-title">
      <header className="feed-heading">
        <h2 id="feed-title">Bản phối cộng đồng</h2>
        <div className="feed-views" role="group" aria-label="Cách hiển thị">
          <button type="button" aria-label="Danh sách" title="Danh sách" aria-pressed={view === 'list'} onClick={() => setView('list')}>
            <Rows2 size={19} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Lưới ảnh" title="Lưới ảnh" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
            <Grid2X2 size={19} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="feed-filter" role="group" aria-label="Lọc theo bộ sưu tập">
        {filters.map(item => (
          <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>
        ))}
      </div>
      {feed === 'unavailable' ? <p className="panel-note" role="status">Chưa tải được bài viết. Bạn có thể tải lại trang để thử lại.</p> :
        posts.length === 0 ? <p className="panel-note">Chưa có bài đăng trong mục này.</p> : view === 'list' ? (
        <div className="feed-grid">{posts.map((post, index) => renderPost(post, index === 0))}</div>
      ) : (
        <div className="feed-gallery">
          {posts.map((post, index) => (
            <button key={post.id} type="button" className="gallery-tile" style={{ backgroundColor: post.imageColor ?? undefined }}
              aria-label={`${post.title} · ${post.published ? post.authorName ?? 'Thành viên' : 'Gót Mộc'}`} aria-haspopup="dialog" onClick={event => {
              previewTrigger.current = event.currentTarget;
              setPreviewPostId(post.id);
            }}>
              <PostImage post={post} imageUrl={imageUrls[post.image]} eager={false} defer={index >= 4} />
              <span className="gallery-tile-title">{post.title}<small>{post.published ? post.authorName ?? 'Thành viên' : 'Gót Mộc'}</small></span>
            </button>
          ))}
        </div>
      )}
      {selectedPost && (
        <dialog ref={preview} className="post-preview" aria-label={selectedPost.title}
          onCancel={event => {
            if (event.target !== event.currentTarget) return;
            event.preventDefault();
            closePreview();
          }}
          onKeyDown={event => {
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || posts.length < 2) return;
            if (!(event.target instanceof Element) || event.target.closest('dialog') !== event.currentTarget) return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            movePreview(event.key === 'ArrowLeft' ? 'previous' : 'next');
          }}>
          <div className="post-preview-toolbar">
            <button type="button" className="dialog-close" aria-label="Đóng bài viết" onClick={closePreview}>
              <X size={23} strokeWidth={1.65} aria-hidden="true" />
            </button>
          </div>
          {renderPost(selectedPost, true, posts.length > 1 && (
            <>
              <button type="button" className="post-preview-arrow" data-direction="previous" aria-label="Ảnh trước" onClick={() => movePreview('previous')}>
                <ChevronLeft size={24} aria-hidden="true" />
              </button>
              <button type="button" className="post-preview-arrow" data-direction="next" aria-label="Ảnh tiếp theo" onClick={() => movePreview('next')}>
                <ChevronRight size={24} aria-hidden="true" />
              </button>
            </>
          ), selectedPost.id === linkedPostId ? targetComment : null)}
        </dialog>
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
  const [loaded, setLoaded] = useState(false);
  const shouldLoad = !defer || requested;
  const src = !useLocalImage && imageUrl ? imageUrl : post.image;

  useEffect(() => {
    const element = image.current;
    if (!element) return;
    if (shouldLoad) {
      if (element.complete) {
        if (element.naturalWidth) setLoaded(true);
        else if (src !== post.image) setUseLocalImage(true);
      }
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
      fetchPriority={eager ? 'high' : undefined} data-loaded={loaded || undefined} onLoad={() => setLoaded(true)}
      onError={shouldLoad && src !== post.image ? () => setUseLocalImage(true) : undefined} />
  );
}

function PostCard({ post, imageUrl, eager, imageControls, activity, comments, pendingAction, signedIn, targetComment, onLoadComments, onInteract }: {
  post: Post;
  imageUrl?: string;
  eager: boolean;
  imageControls?: ReactNode;
  activity: PostActivity;
  comments: PostComment[] | null;
  pendingAction?: CommunityAction | null;
  signedIn: boolean;
  targetComment?: string | null;
  onLoadComments: (signal: AbortSignal) => Promise<void>;
  onInteract: (action: CommunityAction) => Promise<boolean>;
}) {
  const [commentsState, setCommentsState] = useState<'idle' | 'open' | 'closed'>(targetComment ? 'open' : 'idle');
  const [reactionError, setReactionError] = useState('');
  const commentsId = useId();
  const commentTrigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLButtonElement>(null);
  const date = <time dateTime={post.date}>{formatDate.format(new Date(post.date))}</time>;

  function openComments(event: MouseEvent<HTMLButtonElement>) {
    if (commentsState === 'open') return;
    returnFocus.current = event.currentTarget;
    setCommentsState('open');
  }

  async function changeReaction() {
    setReactionError('');
    const saved = await onInteract({ type: 'reaction', commentId: null, liked: !activity.liked });
    if (!saved) setReactionError(interactionError);
  }

  return (
    <article className="post-card">
      <header className="post-byline">
        {post.published ? (
          <div className="post-author"><span><strong>{post.authorName ?? 'Thành viên'}</strong>{date}</span></div>
        ) : (
          <a className="post-author" href={gotMocProfileUrl} aria-label="Hồ sơ Gót Mộc">
            <img src="/got-moc/bieu-tuong.webp" alt="" width={44} height={44} loading="lazy" decoding="async" />
            <span><strong>Gót Mộc</strong>{date}</span>
          </a>
        )}
        {post.shoe ? <a className="post-shoe" href={shoeLink(post.shoe.id)}>{post.shoe.name}</a> : <span>{post.lookbookName ?? customShoeName}</span>}
      </header>
      <div className="post-image-frame" style={{ backgroundColor: post.imageColor ?? undefined }}>
        <PostImage post={post} imageUrl={imageUrl} eager={eager} className="post-image" />
        {imageControls}
      </div>
      <div className="post-body">
        <div className="post-actions">
          {signedIn ? (
            <button type="button" aria-label={activity.liked ? 'Bỏ thích bài viết' : 'Thích bài viết'} aria-pressed={activity.liked}
              disabled={Boolean(pendingAction)} onClick={changeReaction}>
              <Heart size={23} strokeWidth={1.65} aria-hidden="true" /> <span>{activity.likes}</span>
            </button>
          ) : (
            <Link href="/dang-nhap" aria-label="Đăng nhập để thích bài viết">
              <Heart size={23} strokeWidth={1.65} aria-hidden="true" /> <span>{activity.likes}</span>
            </Link>
          )}
          <button ref={commentTrigger} type="button" aria-label={activity.comments ? `${activity.comments} bình luận` : 'Bình luận'}
            aria-expanded={commentsState === 'open'} aria-controls={commentsState !== 'idle' ? commentsId : undefined} aria-haspopup="dialog" onClick={openComments}>
            <MessageCircle size={23} strokeWidth={1.65} aria-hidden="true" /> <span>{activity.comments}</span>
          </button>
        </div>
        <h3>{post.title}</h3>
        {post.caption && <p className="post-caption">{post.caption}</p>}
        {reactionError && <p role="status" className="community-error">{reactionError}</p>}
        <button type="button" className="text-link comments-link" aria-haspopup="dialog" aria-controls={commentsState !== 'idle' ? commentsId : undefined} onClick={openComments}>
          {activity.comments ? `Xem ${activity.comments} bình luận` : 'Viết bình luận đầu tiên'}
        </button>
      </div>
      {commentsState !== 'idle' && (
        <CommentsDialog id={commentsId} title={post.title} signedIn={signedIn} targetComment={targetComment}
          comments={comments} pendingAction={pendingAction} onLoad={onLoadComments} onInteract={onInteract}
          open={commentsState === 'open'} onClose={() => {
            setCommentsState('closed');
            (returnFocus.current ?? commentTrigger.current)?.focus({ preventScroll: true });
          }} />
      )}
    </article>
  );
}
