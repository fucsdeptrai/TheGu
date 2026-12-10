'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Compass, Plus } from 'lucide-react';
import { createContext, startTransition, useContext, useEffect, useLayoutEffect, useOptimistic, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { FeedSkeleton } from './feed-skeleton';
import { PageNavigation, TransitionLink } from './transition-link';

const destinations = [
  { href: '/', name: 'Khám phá', Icon: Compass },
  { href: '/thu-guoc', name: 'Thử guốc AI', Icon: Plus },
  { href: '/phoi-gu', name: 'Phối gu', Icon: Hanger },
];
const splashMinMs = 250;
const splashMaxMs = 1000;
const PageLoading = createContext<Dispatch<SetStateAction<string | null>> | null>(null);

type Splash = { from: string; startedAt: number; minimumMs: number };

export function SiteNav({ brand, actions, children }: { brand: ReactNode; actions: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [activePath, setActivePath] = useOptimistic(pathname);
  const [splash, setSplash] = useState<Splash | null>(null);
  const [loadingPath, setLoadingPath] = useState<string | null>(null);
  const pending = activePath === pathname ? undefined : destinations.find(page => page.href === activePath);

  useEffect(() => {
    if (!splash) return;
    const waiting = pathname === splash.from || loadingPath === pathname;
    const deadline = splash.startedAt + (waiting ? splashMaxMs : splash.minimumMs);
    const timer = window.setTimeout(() => setSplash(current => current === splash ? null : current),
      Math.max(0, deadline - performance.now()));
    return () => window.clearTimeout(timer);
  }, [loadingPath, pathname, splash]);

  useEffect(() => {
    const clearSplash = () => setSplash(null);
    window.addEventListener('popstate', clearSplash);
    return () => window.removeEventListener('popstate', clearSplash);
  }, []);

  function push(href: string, path: string) {
    startTransition(() => {
      setActivePath(path);
      router.push(href);
    });
  }

  function navigate(href: string) {
    const target = new URL(href, window.location.href);
    if (target.origin !== window.location.origin ||
        !destinations.some(page => page.href === pathname) || !destinations.some(page => page.href === target.pathname)) return false;
    if (target.pathname === pathname) {
      setSplash(null);
      return false;
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSplash({ from: pathname, startedAt: performance.now(), minimumMs: reduceMotion ? 0 : splashMinMs });
    push(href, target.pathname);
    return true;
  }

  return (
    <PageNavigation value={navigate}>
      <header className="site-header">
        <div className="header-inner">
          {brand}
          <nav className="site-nav" aria-label="Điều hướng chính">
            {destinations.map(({ href, name, Icon }) => (
              <TransitionLink
                key={href}
                href={href}
                className={Icon === Plus ? 'site-nav-try-on' : undefined}
                aria-label={name}
                aria-current={activePath === href ? 'page' : undefined}
                title={name}
                onNavigate={event => {
                  event.preventDefault();
                  push(href, href);
                }}
              >
                <span className="site-nav-icon"><Icon size={20} strokeWidth={1.6} aria-hidden="true" /></span>
                <span className="site-nav-label">{name}</span>
                {activePath === href && (
                  <svg className="site-nav-mark" width="22" height="5" viewBox="0 0 22 5" aria-hidden="true">
                    <path d="M1 4C4 4 5 1 10 1c4 0 6 2 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                )}
              </TransitionLink>
            ))}
          </nav>
          {actions}
        </div>
      </header>
      <main id="noi-dung" aria-busy={pending ? true : undefined}>
        <div hidden={Boolean(pending)}>
          <PageLoading value={setLoadingPath}>{children}</PageLoading>
        </div>
        {pending && <TabSkeleton key={pending.href} page={pending} />}
      </main>
      <div className="page-splash" data-visible={splash ? '' : undefined} aria-hidden="true">
        <img src="/got-moc/bieu-tuong.webp" alt="" width={112} height={112} />
      </div>
    </PageNavigation>
  );
}

export function SiteLoading() {
  const pathname = usePathname();
  const setLoadingPath = useContext(PageLoading);

  useLayoutEffect(() => {
    setLoadingPath?.(pathname);
    return () => setLoadingPath?.(current => current === pathname ? null : current);
  }, [pathname, setLoadingPath]);

  return <TabSkeleton page={destinations.find(page => page.href === pathname)} />;
}

function TabSkeleton({ page }: { page?: (typeof destinations)[number] }) {
  if (page?.href === '/') return (
    <div className="feed-page">
      <div className="feed-wrap">
        <FeedSkeleton />
      </div>
    </div>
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
