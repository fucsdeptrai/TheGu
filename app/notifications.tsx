'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { samplePosts } from './catalog';

type Notice = { id: string; title: string; description: string; href: string; external?: boolean };

const latestPost = samplePosts[0];
const publicNotices: Notice[] = [
  {
    id: 'phoi-gu-nam-mau-guoc',
    title: '5 mẫu guốc đã có trong Phối gu',
    description: 'Chọn mẫu guốc rồi xem bản phối ở 5 góc.',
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

export function Notifications({ quizInviteId }: { quizInviteId?: string }) {
  const notices = useMemo<Notice[]>(() => quizInviteId ? [
    {
      id: `trac-nghiem-khi-chat-${quizInviteId}`,
      title: 'Mời bạn làm trắc nghiệm tính cách',
      description: 'Khám phá khí chất của bạn cùng Gót Mộc.',
      href: 'https://gotmoc-trac-nghiem-khi-chat.netlify.app/',
      external: true,
    },
    ...publicNotices,
  ] : publicNotices, [quizInviteId]);
  const panel = useRef<HTMLElement>(null);
  const [readIds, setReadIds] = useState<Set<string> | null>(null);
  const unreadCount = readIds ? notices.filter(notice => !readIds.has(notice.id)).length : 0;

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
    setReadIds(current => new Set([...(current ?? []), ...ids]));
    try {
      for (const id of ids) localStorage.setItem(readPrefix + id, '1');
    } catch {
      // The current tab still keeps read state when storage is unavailable.
    }
  }

  return (
    <>
      <button type="button" className="notification-bell" popoverTarget={panelId}
        aria-label={unreadCount ? `Thông báo · ${unreadCount} chưa đọc` : 'Thông báo'}>
        <Bell size={19} strokeWidth={1.65} aria-hidden="true" />
        {unreadCount > 0 && <span className="notification-badge" aria-hidden="true">{unreadCount}</span>}
      </button>
      <section ref={panel} popover="auto" id={panelId} className="notification-panel" aria-labelledby="notifications-title">
        <div className="notification-heading">
          <h2 id="notifications-title">Thông báo</h2>
          <button type="button" className="text-link notification-read-all" disabled={!unreadCount}
            onClick={() => markRead(notices.map(notice => notice.id))}>
            Đánh dấu tất cả đã đọc
          </button>
        </div>
        <ul className="notification-list">
          {notices.map(notice => {
            const unread = readIds !== null && !readIds.has(notice.id);
            return (
              <li key={notice.id}>
                <Link className="notification-entry" href={notice.href} data-unread={unread || undefined}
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
    </>
  );
}
