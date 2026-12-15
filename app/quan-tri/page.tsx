import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowUpRight, Images, Settings2 } from 'lucide-react';
import { getAdminUser, getDevAdminMode } from '../auth/admin';
import { samplePosts, shoes } from '../catalog';
import { getExploreFeed } from '../community-server';
import { customShoeId } from '../thu-guoc/contracts';
import { hostedCloudflareConfig, hostedTryOnSettings, useHostedTryOn } from '../thu-guoc/hosted';
import { readTryOnWorkerSettings } from '../thu-guoc/server';
import { getLocalWorkerConnection, getWorkerConnection } from '../thu-guoc/worker-connection';
import { CloudflareForm, DeletePostForm, LocalWorkerForm, LocalWorkerModelForm, SettingsForm } from './forms';
import styles from './admin.module.css';

export const metadata: Metadata = { title: 'Quản trị', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium' });

async function TryOnConfiguration({ local }: { local: boolean }) {
  if (!local && useHostedTryOn()) {
    const [hosted, cloudflare] = await Promise.all([hostedTryOnSettings(), hostedCloudflareConfig()]);
    return (
      <>
        <div className={styles.connectionDetails}>
          <h3>Kết nối worker</h3>
          <p className="panel-note" role="status">{hosted?.online ? 'Worker hàng đợi đã kết nối.' : 'Chưa nhận heartbeat từ worker hàng đợi.'}</p>
        </div>
        {cloudflare ? (
          <div className={styles.connectionDetails}>
            <CloudflareForm account={cloudflare.account} model={cloudflare.model} />
          </div>
        ) : <p className="panel-note">Chưa tải được cấu hình Cloudflare.</p>}
        {hosted ? <SettingsForm settings={hosted.settings} /> : <p className="panel-note">Chưa tải được cấu hình Thử guốc.</p>}
      </>
    );
  }
  const connection = local ? await getLocalWorkerConnection() : (await getWorkerConnection()).connection;
  const { settings, provider, model } = await readTryOnWorkerSettings(connection);
  return (
    <>
      <div className={styles.connectionDetails}>
        <h3>Kết nối worker</h3>
        <p className="panel-note" role="status">
          {settings ? 'Worker đã kết nối.' : connection ? 'Chưa kết nối được worker.' : 'Worker chưa được cấu hình.'}
        </p>
        {local ? <LocalWorkerForm origin={connection?.origin ?? ''} /> : connection && <p className="panel-note">{connection.origin}</p>}
      </div>
      {local && <div className={styles.connectionDetails}>
        <h3>Cloudflare Workers AI</h3>
        {provider === 'cloudflare' && model ? (
          <LocalWorkerModelForm model={model} />
        ) : <p className="panel-note">{provider === 'antigravity'
          ? 'Worker đang dùng Antigravity.' : 'Chưa đọc được model. Kiểm tra kết nối và phiên bản worker.'}</p>}
      </div>}
      {settings ? <SettingsForm settings={settings} /> : <p className="panel-note">Chưa tải được cấu hình Thử guốc.</p>}
    </>
  );
}

export default async function AdminPage() {
  const dev = await getDevAdminMode();
  const user = dev ? null : await getAdminUser();
  if (!dev && !user) notFound();
  const catalog = await getExploreFeed();
  const feed = catalog === 'unavailable' ? null : catalog;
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
          <p>{dev ? 'Phát triển cục bộ' : user?.email}</p>
        </div>
        <Link href={dev ? '/thu-guoc' : '/dang-nhap'} className="button button-secondary">{dev ? 'Thử guốc AI' : 'Tài khoản'}</Link>
      </header>
      <div className={styles.sections}>
        <section className="panel" aria-labelledby="admin-settings">
          <h2 id="admin-settings" className={styles.sectionTitle}><Settings2 size={21} aria-hidden="true" /> Thử guốc AI</h2>
          <Suspense fallback={<p className="panel-note" role="status">Đang tải cấu hình Thử guốc…</p>}>
            <TryOnConfiguration local={dev === 'worker'} />
          </Suspense>
        </section>
        <section className="panel" aria-labelledby="admin-posts">
          <header className={styles.postsHeader}>
            <h2 id="admin-posts" className={styles.sectionTitle}><Images size={21} aria-hidden="true" /> Bài viết Khám phá</h2>
            {feed && <span className="panel-note" role="status">{posts.length} bài</span>}
          </header>
          {dev === 'worker' && <p className="panel-note">Kết nối Supabase local để quản lý bài viết Khám phá.</p>}
          {!feed ? <p className="panel-note">Chưa tải được danh sách bài viết.</p> :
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
                    {dev !== 'worker' && <DeletePostForm id={post.id} title={post.title} />}
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>
    </div>
  );
}
