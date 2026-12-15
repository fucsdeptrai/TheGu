'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gotMocUrl, samplePosts, temperamentQuizUrl } from './catalog';
import type { CommunityInbox, CommunityNotice } from './community-contracts';
import { markQuizInviteRead } from './dang-nhap/actions';
import type { TryOnJob } from './thu-guoc/contracts';
import { jobNoticeEvent, jobNoticePrefix, readJobNotices, removeJobNotice, saveJobNotice } from './thu-guoc/job-notices';

type Notice = { id: string; title: string; description: string; href: string; external?: boolean };

const latestPost = samplePosts.reduce((latest, post) => post.date > latest.date ? post : latest);
const publicNotices: Notice[] = [
  {
    id: 'ghe-tham-got-moc',
    title: 'Mời bạn ghé thăm Gót Mộc',
    description: 'Khám phá các mẫu guốc gỗ và tự phối đế, quai trong Xưởng Thử Đồ 360°.',
    href: gotMocUrl,
    external: true,
  },
  {
    id: 'phoi-gu-nam-mau-guoc',
    title: '5 mẫu guốc đã có trong Phối gu',
    description: 'Chọn mẫu guốc rồi mở Thử guốc AI từ bản phối.',
    href: '/phoi-gu',
  },
  {
    id: `ban-phoi-${latestPost.id}`,
    title: 'Bản phối mới từ Gót Mộc',
    description: latestPost.title,
    href: '/',
  },
];
const readPrefix = 'the-gu:notification-read:';
const panelId = 'site-notifications';
const noticeActions = {
  comment: 'đã bình luận trong bài viết của bạn',
  reply: 'đã trả lời bình luận của bạn',
  post_like: 'đã thích bài viết của bạn',
  comment_like: 'đã thích bình luận của bạn',
};
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export function Notifications({ quizInviteId, signedIn, noticeScope }: { quizInviteId?: string; signedIn: boolean; noticeScope: string }) {
  const [jobNotices, setJobNotices] = useState<Notice[]>([]);
  const siteNotices = useMemo<Notice[]>(() => quizInviteId ? [
    {
      id: `trac-nghiem-khi-chat-${quizInviteId}`,
      title: 'Mời bạn làm trắc nghiệm tính cách',
      description: 'Khám phá khí chất của bạn cùng Gót Mộc.',
      href: temperamentQuizUrl,
      external: true,
    },
    ...publicNotices,
  ] : publicNotices, [quizInviteId]);
  const notices = useMemo(() => [...jobNotices, ...siteNotices], [jobNotices, siteNotices]);
  const panel = useRef<HTMLElement>(null);
  const [readIds, setReadIds] = useState<Set<string> | null>(null);
  const [inbox, setInbox] = useState<CommunityInbox | null>(null);
  const [inboxError, setInboxError] = useState('');
  const reads = useRef<AbortController | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const lifetime = useRef<AbortController | null>(null);
  const unreadCount = (readIds ? notices.filter(notice => !readIds.has(notice.id)).length : 0) + (inbox?.unreadCount ?? 0);

  const refreshInbox = useCallback(async () => {
    if (document.hidden || reads.current || lifetime.current?.signal.aborted) return;
    const controller = new AbortController();
    reads.current = controller;
    try {
      const response = await fetch('/api/thong-bao', { signal: controller.signal });
      if (!response.ok) throw new Error();
      const list: CommunityInbox = await response.json();
      if (!controller.signal.aborted) {
        setInbox(list);
        setInboxError('');
      }
    } catch {
      if (!controller.signal.aborted) setInboxError('Chưa tải được thông báo cá nhân.');
    } finally {
      if (reads.current === controller) reads.current = null;
    }
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    lifetime.current = controller;
    const popover = panel.current;
    function refreshOnOpen(event: Event) {
      if ((event as ToggleEvent).newState === 'open') void refreshInbox();
    }
    void refreshInbox();
    const timer = window.setInterval(refreshInbox, 30_000);
    document.addEventListener('visibilitychange', refreshInbox);
    window.addEventListener('focus', refreshInbox);
    popover?.addEventListener('toggle', refreshOnOpen);
    return () => {
      controller.abort();
      reads.current?.abort();
      reads.current = null;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshInbox);
      window.removeEventListener('focus', refreshInbox);
      popover?.removeEventListener('toggle', refreshOnOpen);
    };
  }, [signedIn, refreshInbox]);

  useEffect(() => {
    const controller = new AbortController();
    let checking = false;

    function syncJobNotices() {
      const tracked = readJobNotices(noticeScope);
      setJobNotices(tracked.flatMap(({ id, title, description, href }) => title && description ? [{
        id: `try-on:${noticeScope}:${id}`, title, description, href,
      }] : []));
      return tracked;
    }

    async function checkJobs() {
      const tracked = syncJobNotices();
      if (checking || document.hidden) return;
      checking = true;
      try {
        for (const { id, href, title } of tracked) {
          if (title || controller.signal.aborted) continue;
          try {
            const response = await fetch(`/api/thu-guoc/${id}`, { signal: controller.signal });
            if (response.status === 404) removeJobNotice(noticeScope, id);
            if (!response.ok) continue;
            const job: TryOnJob = await response.json();
            if (!controller.signal.aborted && job.status === 'done') saveJobNotice(noticeScope, id, href, job);
          } catch {
            // The next check can retry when the service is available.
          }
        }
      } finally {
        checking = false;
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(jobNoticePrefix(noticeScope))) syncJobNotices();
    }

    void checkJobs();
    const timer = window.setInterval(checkJobs, 30_000);
    window.addEventListener(jobNoticeEvent, syncJobNotices);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', checkJobs);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener(jobNoticeEvent, syncJobNotices);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', checkJobs);
    };
  }, [noticeScope]);

  useEffect(() => {
    function syncReadIds() {
      try {
        setReadIds(new Set(notices.filter(notice => localStorage.getItem(readPrefix + notice.id)).map(notice => notice.id)));
      } catch {
        setReadIds(current => current ?? new Set());
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(readPrefix)) syncReadIds();
    }

    syncReadIds();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [notices]);

  function markRead(ids: string[]) {
    if (quizInviteId && ids.includes(`trac-nghiem-khi-chat-${quizInviteId}`)) {
      void markQuizInviteRead(quizInviteId).catch(() => {});
    }
    setReadIds(current => new Set([...(current ?? []), ...ids]));
    try {
      for (const id of ids) localStorage.setItem(readPrefix + id, '1');
    } catch {
      // The current tab still keeps read state when storage is unavailable.
    }
  }

  function markCommunityRead(notice: CommunityNotice, all: boolean) {
    const signal = lifetime.current?.signal;
    if (!signal) return;
    writes.current = writes.current.then(async () => {
      if (signal.aborted) return;
      try {
        const response = await fetch('/api/thong-bao', {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: notice.id, all }), keepalive: true, signal,
        });
        if (!response.ok) throw new Error();
        const list: CommunityInbox = await response.json();
        if (signal.aborted) return;
        reads.current?.abort();
        reads.current = null;
        setInbox(list);
        setInboxError('');
      } catch {
        if (!signal.aborted) setInboxError('Chưa đánh dấu được thông báo. Bạn thử lại nhé.');
      }
    });
  }

  return (
    <>
      <button type="button" className="notification-bell" popoverTarget={panelId}
        aria-label={unreadCount ? `Thông báo · ${unreadCount} chưa đọc` : 'Thông báo'}>
        <Bell size={19} strokeWidth={1.65} aria-hidden="true" />
        {unreadCount > 0 && <span className="notification-badge" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      <section ref={panel} popover="auto" id={panelId} className="notification-panel" aria-labelledby="notifications-title">
        <div className="notification-heading">
          <h2 id="notifications-title">Thông báo</h2>
          <button type="button" className="text-link notification-read-all" disabled={!unreadCount}
            onClick={() => {
              markRead(notices.map(notice => notice.id));
              const latest = inbox?.notices[0];
              if (latest && inbox.unreadCount) markCommunityRead(latest, true);
            }}>
            Đánh dấu tất cả đã đọc
          </button>
        </div>
        {inboxError && <p className="notification-error" role="status">{inboxError}</p>}
        <ul className="notification-list">
          {inbox?.notices.map(notice => {
            const target = new URLSearchParams({ bai: notice.postId });
            if (notice.commentId) target.set('binh-luan', notice.commentId);
            const title = `${notice.actor} ${noticeActions[notice.kind]}`;
            return (
              <li key={notice.id}>
                <Link className="notification-entry" href={`/?${target}#ban-phoi`} prefetch={false} data-unread={!notice.read || undefined}
                  aria-label={`${title}${notice.read ? '' : ' · Chưa đọc'}`}
                  onClick={() => {
                    if (!notice.read) markCommunityRead(notice, false);
                    panel.current?.hidePopover();
                  }}>
                  <strong>{title}</strong>
                  <span className="notification-description">{notice.description}</span>
                  <time dateTime={new Date(notice.createdAt).toISOString()}>{dateFormat.format(notice.createdAt)}</time>
                </Link>
              </li>
            );
          })}
          {notices.map(notice => {
            const unread = readIds !== null && !readIds.has(notice.id);
            return (
              <li key={notice.id}>
                <Link className="notification-entry" href={notice.href} prefetch={false} data-unread={unread || undefined}
                  target={notice.external ? '_blank' : undefined} rel={notice.external ? 'noreferrer' : undefined}
                  aria-label={unread ? `${notice.title}. ${notice.description} · Chưa đọc` : undefined}
                  onClick={() => {
                    markRead([notice.id]);
                    panel.current?.hidePopover();
                  }}>
                  <strong>{notice.title}</strong>
                  <span>{notice.description}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      {signedIn && <span role="status" className="notification-status">{inbox?.unreadCount ? `${inbox.unreadCount} thông báo cá nhân chưa đọc` : ''}</span>}
    </>
  );
}
