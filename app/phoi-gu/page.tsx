import type { Metadata } from 'next';
import { lookKey, parseLook } from './look';
import { Studio } from './studio';

export const metadata: Metadata = { title: 'Phối gu' };

export default async function StudioPage({ searchParams }: {
  searchParams: Promise<{ phoi?: string | string[] }>;
}) {
  const look = parseLook((await searchParams).phoi);
  return (
    <div className="wrap subpage studio-page">
      <header className="studio-heading">
        <h1>Phối gu</h1>
      </header>
      <Studio key={look ? lookKey(look) : 'default'} initialLook={look} />
    </div>
  );
}
