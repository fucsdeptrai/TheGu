'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Compass, Plus } from 'lucide-react';
import { startTransition, useOptimistic, type ReactNode } from 'react';

const destinations = [
  { href: '/', name: 'Khám phá', Icon: Compass },
  { href: '/thu-guoc', name: 'Thử guốc AI', Icon: Plus },
  { href: '/phoi-gu', name: 'Phối gu', Icon: Hanger },
];

export function SiteNav({ brand, actions, children }: { brand: ReactNode; actions: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [activePath, setActivePath] = useOptimistic(pathname);
  const pending = activePath === pathname ? undefined : destinations.find(page => page.href === activePath);

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          {brand}
          <nav className="site-nav" aria-label="Điều hướng chính">
            {destinations.map(({ href, name, Icon }) => (
              <Link
                key={href}
                href={href}
                className={Icon === Plus ? 'site-nav-try-on' : undefined}
                aria-label={name}
                aria-current={activePath === href ? 'page' : undefined}
                title={name}
                onNavigate={event => {
                  event.preventDefault();
                  startTransition(() => {
                    setActivePath(href);
                    router.push(href);
                  });
                }}
              >
                <span className="site-nav-icon"><Icon size={20} strokeWidth={1.6} aria-hidden="true" /></span>
                <span className="site-nav-label">{name}</span>
                {activePath === href && (
                  <svg className="site-nav-mark" width="22" height="5" viewBox="0 0 22 5" aria-hidden="true">
                    <path d="M1 4C4 4 5 1 10 1c4 0 6 2 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                )}
              </Link>
            ))}
          </nav>
          {actions}
        </div>
      </header>
      <main id="noi-dung" aria-busy={pending ? true : undefined}>
        <div hidden={Boolean(pending)}>{children}</div>
        {pending && <TabSkeleton key={pending.href} page={pending} />}
      </main>
    </>
  );
}

export function SiteLoading() {
  const pathname = usePathname();
  return <TabSkeleton page={destinations.find(page => page.href === pathname)} />;
}

function TabSkeleton({ page }: { page?: (typeof destinations)[number] }) {
  if (page?.href === '/') return (
    <section className="feed-page" aria-busy="true">
      <div className="feed-wrap">
        <div className="feed">
          <header className="feed-heading"><h2>Bản phối cộng đồng</h2></header>
          <div className="feed-gallery route-skeleton" aria-hidden="true">
            {Array.from({ length: 4 }, (_, index) => <div key={index} className="gallery-tile" />)}
          </div>
        </div>
      </div>
    </section>
  );

  const studio = page?.href === '/phoi-gu';
  return (
    <section className={`wrap subpage ${studio ? 'studio-page' : 'try-on-page'}`} aria-busy="true" aria-label={page?.name ?? 'Đang tải'}>
      {page && <header className={studio ? 'studio-heading' : 'page-heading'}><h1>{page.name}</h1></header>}
      <div className={studio ? 'workbench route-skeleton' : 'route-skeleton'} aria-hidden="true">
        {studio && <div className="studio-preview"><div className="studio-stage" /></div>}
        <div className="panel">
          <div className="skeleton-line" />
          <div className="upload-area skeleton-area" />
        </div>
      </div>
    </section>
  );
}

function Hanger({ size, strokeWidth }: { size: number; strokeWidth: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 6.5a2.5 2.5 0 1 1 4.2 1.8c-1.1 1-1.7 1.6-1.7 2.7m0 0 8.5 5a1.5 1.5 0 0 1-.8 2.8H4.3a1.5 1.5 0 0 1-.8-2.8l8.5-5Z" />
    </svg>
  );
}
