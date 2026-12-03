'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, Plus } from 'lucide-react';

const destinations = [
  { href: '/', name: 'Khám phá', Icon: Compass },
  { href: '/phoi-gu', name: 'Phối gu', Icon: Hanger },
  { href: '/thu-guoc', name: 'Thử guốc AI', Icon: Clogs },
];

export function SiteNav() {
  const pathname = usePathname();

  return (
    <nav className="site-nav" aria-label="Điều hướng chính">
      {destinations.map(({ href, name, Icon }) => (
        <Link key={href} href={href} aria-label={name} aria-current={pathname === href ? 'page' : undefined}>
          <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
          {pathname === href && (
            <svg className="site-nav-mark" width="22" height="5" viewBox="0 0 22 5" aria-hidden="true">
              <path d="M1 4C4 4 5 1 10 1c4 0 6 2 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          )}
        </Link>
      ))}
      <Link className="site-nav-create" href="/phoi-gu" aria-label="Tạo bản phối">
        <span><Plus size={20} strokeWidth={1.6} aria-hidden="true" /></span>
      </Link>
    </nav>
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

function Clogs({ size, strokeWidth }: { size: number; strokeWidth: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.5 11.5c1-2.3 2.5-4.5 4.5-5.1 2.8-.8 3.5 4.7 7.4 3.9l1.6-.3v3.5l-1.5.4M2 16c1.1 1 4.2 1.4 7.3.8 3.7-.7 5.4-2 9.7-2.3v3.7l-3.2.8-.7-1.3c-2.5.2-5.4 2-9.6 1.7C3.3 19.3 2 18 2 16Z" />
      <path d="M5 17c1-2.7 2.6-5.2 4.6-5.7 2.4-.6 2.8 4 4.7 4.1" />
    </svg>
  );
}
