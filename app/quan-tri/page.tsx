import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Images, Settings2 } from 'lucide-react';
import { getAdminUser } from '../auth/admin';
import { samplePosts, shoes } from '../catalog';
import { customShoeId, type ExplorePosts } from '../thu-guoc/contracts';
import { getTryOnSettings, tryOnConfigured, tryOnWorker } from '../thu-guoc/server';
import { DeletePostForm, SettingsForm } from './forms';
import styles from './admin.module.css';

export const metadata: Metadata = { title: 'Quản trị', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium' });

async function loadPosts(): Promise<ExplorePosts | null> {
  if (!tryOnConfigured()) return null;
  const response = await tryOnWorker(null, '/posts?catalog=1');
  const data = response.ok ? await response.json().catch(() => null) : null;
  return Array.isArray(data?.posts) && Array.isArray(data.hiddenSampleIds) ? data : null;
}

export default async function AdminPage() {
  const user = await getAdminUser();
  if (!user) notFound();
  const [settings, feed] = await Promise.all([getTryOnSettings(), loadPosts()]);
  const memberPosts = (feed?.posts ?? []).map(post => ({
    id: post.id,
    title: post.shoeId === customShoeId ? 'Thử guốc tự chọn' : `Thử guốc ${shoes.find(shoe => shoe.id === post.shoeId)?.name ?? 'AI'}`,
    image: `/api/kham-pha/${post.id}`,
    author: post.authorName || 'Thành viên',
    date: new Date(post.createdAt),
  }));
  const catalogPosts = feed ? samplePosts.filter(post => !feed.hiddenSampleIds.includes(post.id)).map(post => ({
    ...post, author: 'Gót Mộc · Bài mẫu', date: new Date(post.date),
  })) : [];
  const posts = [...memberPosts, ...catalogPosts];

  return (
    <div className={`wrap subpage ${styles.page}`}>
      <header className={`page-heading ${styles.pageHeader}`}>
        <div>
          <h1>Quản trị The Gu</h1>
          <p>{user.email}</p>
        </div>
        <Link href="/dang-nhap" className="button button-secondary">Tài khoản</Link>
      </header>
      <div className={styles.sections}>
        <section className="panel" aria-labelledby="admin-settings">
          <h2 id="admin-settings" className={styles.sectionTitle}><Settings2 size={21} aria-hidden="true" /> Thử guốc AI</h2>
          <p className={styles.connection} data-connected={Boolean(settings)} role="status">
            {settings ? 'Worker đã kết nối' : tryOnConfigured() ? 'Chưa kết nối được worker' : 'Worker chưa được cấu hình'}
          </p>
          {settings ? <SettingsForm settings={settings} /> : (
            <p className="panel-note">
              Kiểm tra <code>TRY_ON_WORKER_URL</code>, <code>TRY_ON_WORKER_TOKEN</code> và đảm bảo worker đang chạy bản mới.
            </p>
          )}
        </section>
        <section className="panel" aria-labelledby="admin-posts">
          <header className={styles.postsHeader}>
            <h2 id="admin-posts" className={styles.sectionTitle}><Images size={21} aria-hidden="true" /> Bài viết Khám phá</h2>
            {feed && <span className="panel-note" role="status">{posts.length} bài</span>}
          </header>
          {!feed ? <p className="panel-note">Chưa tải được danh sách bài viết từ worker.</p> :
            posts.length === 0 ? <p className="panel-note">Chưa có bài viết.</p> : (
              <ul className={styles.posts}>
                {posts.map(post => (
                  <li key={post.id} className={styles.post}>
                    <a className={styles.preview} href={post.image} target="_blank" rel="noreferrer" aria-label={`Mở ảnh bài ${post.title}`}>
                      <img src={post.image} alt="" width={72} height={80} loading="lazy" decoding="async" />
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                    <div className={styles.postDetails}>
                      <h3>{post.title}</h3>
                      <p className="panel-note">{post.author}</p>
                      <time className="panel-note" dateTime={post.date.toISOString()}>{dateFormat.format(post.date)}</time>
                    </div>
                    <DeletePostForm id={post.id} title={post.title} />
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>
    </div>
  );
}
