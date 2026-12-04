'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';

export default function CommentsDialog({ id, title, comments, open, onClose, onComment }: {
  id: string;
  title: string;
  comments: string[];
  open: boolean;
  onClose: () => void;
  onComment: (text: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const swipeStart = useRef<number | null>(null);
  const swiped = useRef(false);

  useEffect(() => {
    const sheet = dialog.current;
    if (!open || !sheet) return;
    sheet.showModal();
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
  );
}
