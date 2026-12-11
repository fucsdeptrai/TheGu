'use client';

import Link from 'next/link';
import { Heart, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { commentLimit, type CommunityAction, type PostComment } from './community-contracts';

export default function CommentsDialog({ id, title, open, signedIn, targetComment, comments, pendingAction, onClose, onLoad, onInteract }: {
  id: string;
  title: string;
  open: boolean;
  signedIn: boolean;
  targetComment?: string | null;
  comments: PostComment[] | null;
  pendingAction?: CommunityAction | null;
  onClose: () => void;
  onLoad: (signal: AbortSignal) => Promise<void>;
  onInteract: (action: CommunityAction) => Promise<boolean>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [submitError, setSubmitError] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(targetComment ?? null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const highlightedComment = useRef<HTMLLIElement>(null);
  const pendingComment = useRef<Extract<CommunityAction, { type: 'comment' }> | null>(null);
  const swipeStart = useRef<number | null>(null);
  const swiped = useRef(false);
  const loadThread = useEffectEvent(onLoad);
  const pending = Boolean(pendingAction);

  useEffect(() => {
    const sheet = dialog.current;
    if (!open || !sheet) return;
    if (!sheet.open) sheet.showModal();
    closeButton.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    if (!viewport) return;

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
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoadError(false);
    loadThread(controller.signal).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [open, reload]);

  useEffect(() => {
    if (open && highlight && comments) highlightedComment.current?.scrollIntoView({ block: 'nearest' });
  }, [comments, highlight, open]);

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

  async function interact(action: CommunityAction) {
    setSubmitError(false);
    const saved = await onInteract(action);
    if (saved) setLoadError(false);
    else setSubmitError(true);
    return saved;
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || pending) return;
    const parentId = replyTo?.id ?? null;
    if (pendingComment.current?.text !== text || pendingComment.current.parentId !== parentId) {
      pendingComment.current = { type: 'comment', id: crypto.randomUUID(), text, parentId };
    }
    const action = pendingComment.current;
    setDraft('');
    setReplyTo(null);
    setHighlight(action.id);
    if (await interact(action)) {
      pendingComment.current = null;
    } else {
      setDraft(draft);
      setReplyTo(replyTo);
      setHighlight(highlight);
    }
  }

  const byParent = new Map<string | null, PostComment[]>();
  const byId = new Map(comments?.map(comment => [comment.id, comment]));
  for (const comment of comments ?? []) {
    const siblings = byParent.get(comment.parentId) ?? [];
    siblings.push(comment);
    byParent.set(comment.parentId, siblings);
  }
  const orderedComments: PostComment[] = [];
  const remaining = [...(byParent.get(null) ?? [])].reverse();
  while (remaining.length) {
    const comment = remaining.pop()!;
    orderedComments.push(comment);
    const replies = byParent.get(comment.id) ?? [];
    for (let index = replies.length - 1; index >= 0; index--) remaining.push(replies[index]);
  }

  return (
    <dialog ref={dialog} id={id} className="comments-dialog" data-expanded={expanded}
      aria-labelledby={`${id}-title`} onClose={() => { setExpanded(false); onClose(); }}>
      <button className="sheet-grip" type="button" aria-expanded={expanded}
        aria-label={expanded ? 'Thu gọn bình luận' : 'Mở rộng bình luận'}
        onPointerDown={startSwipe} onPointerUp={finishSwipe} onPointerCancel={() => { swipeStart.current = null; }}
        onClick={event => {
          if (event.detail === 0 || !swiped.current) setExpanded(current => !current);
          swiped.current = false;
        }} />
      <div className="comments-drawer">
        <header className="comments-heading">
          <div><h2 id={`${id}-title`}>Bình luận</h2><p>{title}</p></div>
          <button ref={closeButton} type="button" className="dialog-close" aria-label="Đóng bình luận" onClick={() => dialog.current?.close()}>
            <X size={23} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </header>
        <div className="comments-list" aria-live="polite">
          {loadError && <div className="community-error" role="status">Chưa tải được bình luận. <button type="button" className="text-link" onClick={() => setReload(current => current + 1)}>Thử lại</button></div>}
          {comments === null ? !loadError && <p role="status">Đang tải bình luận…</p> : !comments.length ? (
            !loadError && <p>Hãy viết bình luận đầu tiên.</p>
          ) : (
            <ul>{orderedComments.map(comment => (
              <li key={comment.id} data-reply={Boolean(comment.parentId) || undefined} data-highlight={highlight === comment.id || undefined}
                ref={highlight === comment.id ? highlightedComment : undefined}>
                <strong>{comment.author}</strong>
                {comment.parentId && <span className="comment-reply-label"> trả lời {byId.get(comment.parentId)?.author}</span>}
                {pendingAction?.type === 'comment' && pendingAction.id === comment.id && <span className="comment-reply-label"> · Đang gửi…</span>}
                <p>{comment.text}</p>
                <div className="post-actions comment-actions">
                  {signedIn ? (
                    <>
                      <button type="button" disabled={pending} aria-pressed={comment.liked}
                        aria-label={comment.liked ? 'Bỏ thích bình luận' : 'Thích bình luận'}
                        onClick={() => void interact({ type: 'reaction', commentId: comment.id, liked: !comment.liked })}>
                        <Heart size={17} aria-hidden="true" /> <span>{comment.likes}</span>
                      </button>
                      <button type="button" disabled={pending} onClick={() => { setReplyTo(comment); input.current?.focus(); }}>Trả lời</button>
                    </>
                  ) : <span><Heart size={17} aria-hidden="true" /> {comment.likes}</span>}
                </div>
              </li>
            ))}</ul>
          )}
        </div>
        {submitError && <p role="status" className="community-error comment-status">Chưa gửi được tương tác. Bạn thử lại nhé.</p>}
        {signedIn ? (
          <>
            {replyTo && <div className="comment-reply-banner">
              <span>Đang trả lời <strong>{replyTo.author}</strong></span>
              <button type="button" className="text-link" disabled={pending} onClick={() => setReplyTo(null)}>Hủy</button>
            </div>}
            <form className="comments-form" onSubmit={submitComment}>
              <input ref={input} aria-label={replyTo ? 'Viết trả lời' : 'Viết bình luận'} placeholder={replyTo ? 'Viết trả lời…' : 'Viết bình luận…'}
                value={draft} maxLength={commentLimit} readOnly={pendingAction?.type === 'comment'} onChange={event => setDraft(event.target.value)} />
              <button className="button" type="submit" disabled={!draft.trim() || pending}>Gửi</button>
            </form>
          </>
        ) : <div className="comments-form"><Link href="/dang-nhap">Đăng nhập để bình luận và thả tim</Link></div>}
      </div>
    </dialog>
  );
}
