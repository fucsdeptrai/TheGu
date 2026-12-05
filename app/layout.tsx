import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { getAuthUser } from './auth/server';
import { gotMocUrl } from './catalog';
import { Notifications } from './notifications';
import { SiteNav } from './site-nav';
import './globals.css';

const googleFonts = 'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,500;0,600;1,400&family=Plus+Jakarta+Sans:wght@400..700&display=swap&subset=vietnamese';
const enableFontStyles = `(() => {
  const stylesheet = document.getElementById('the-gu-fonts');
  if (stylesheet) {
    if (stylesheet.sheet) stylesheet.media = 'all';
    else stylesheet.addEventListener('load', () => { stylesheet.media = 'all'; }, { once: true });
  }
})();`;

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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link id="the-gu-fonts" rel="stylesheet" href={googleFonts} media="print" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: enableFontStyles }} />
        <noscript><link rel="stylesheet" href={googleFonts} /></noscript>
      </head>
      <body>
        <a className="skip-link" href="#noi-dung">Đến nội dung</a>
        <SiteNav
          brand={(
            <Link className="brand" href="/">
              <img src="/got-moc/bieu-tuong.webp" alt="" width={36} height={36} />
              <span>The Gu</span>
            </Link>
          )}
          actions={(
            <div className="header-actions">
              <Notifications key={user?.id ?? 'guest'} quizInviteId={user?.quizInviteId} signedIn={Boolean(user)} />
              <Link className="header-account" href="/dang-nhap" aria-label={user ? 'Tài khoản' : undefined}>
                {user ? (
                  <span className="header-avatar" aria-hidden="true">
                    {avatarInitial?.toLocaleUpperCase('vi') ?? <UserRound size={16} strokeWidth={1.65} />}
                  </span>
                ) : <><UserRound size={16} aria-hidden="true" /> Đăng nhập</>}
              </Link>
            </div>
          )}
        >
          {children}
        </SiteNav>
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
