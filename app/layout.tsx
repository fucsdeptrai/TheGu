import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { getAuthUser } from './auth/server';
import { gotMocUrl } from './catalog';
import { Notifications } from './notifications';
import { SiteNav } from './site-nav';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'The Gu', template: '%s · The Gu' },
  description: 'Phối đồ với guốc mộc, thử trên ảnh cá nhân và khám phá bản phối của cộng đồng Gót Mộc.',
  icons: { icon: '/got-moc/bieu-tuong.webp' },
};

export const viewport: Viewport = { viewportFit: 'cover' };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getAuthUser();
  const avatarInitial = user?.name?.trim().split(/\s+/).at(-1)?.[0] ?? user?.email?.[0];

  return (
    <html lang="vi">
      <body>
        <a className="skip-link" href="#noi-dung">Đến nội dung</a>
        <header className="site-header">
          <div className="wrap header-inner">
            <Link className="brand" href="/">
              <img src="/got-moc/bieu-tuong.webp" alt="" width={24} height={24} />
              <span>The Gu</span>
            </Link>
            <div className="header-actions">
              <Notifications quizInviteId={user?.quizInviteId} />
              <Link className="header-account" href="/dang-nhap" aria-label={user ? 'Tài khoản' : undefined}>
                {user ? (
                  <span className="header-avatar" aria-hidden="true">
                    {avatarInitial?.toLocaleUpperCase('vi') ?? <UserRound size={16} strokeWidth={1.65} />}
                  </span>
                ) : 'Đăng nhập'}
              </Link>
            </div>
          </div>
        </header>
        <SiteNav />
        <main id="noi-dung">{children}</main>
        <footer className="site-footer">
          <div className="wrap footer-inner">
            <span>The Gu</span>
            <a href={gotMocUrl}>Gót Mộc Việt Nam</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
