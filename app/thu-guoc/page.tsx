import type { Metadata } from 'next';
import Link from 'next/link';
import { getAuthUser } from '../auth/server';
import { shoes } from '../catalog';
import { lookKey, parseLook } from '../phoi-gu/look';
import { jobIdPattern } from './contracts';
import { tryOnLocalMode } from './server';
import { TryOn } from './try-on';
import { getWorkerConnection } from './worker-connection';

type PageProps = {
  searchParams: Promise<{ mau?: string | string[]; luot?: string | string[]; phoi?: string | string[] }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  return { title: parseLook((await searchParams).phoi) ? 'Thử bản phối trên ảnh' : 'Thử guốc AI' };
}

export default async function TryOnPage({ searchParams }: PageProps) {
  const [{ mau, luot, phoi }, user, local] = await Promise.all([
    searchParams, getAuthUser(), tryOnLocalMode(),
  ]);
  const preferred = shoes.find(shoe => shoe.id === mau);
  const orderedShoes = preferred ? [preferred, ...shoes.filter(shoe => shoe.id !== preferred.id)] : [...shoes];
  const member = Boolean(user || local);
  const initialJobId = member && typeof luot === 'string' && jobIdPattern.test(luot) && (await getWorkerConnection()).connection ? luot : null;
  const look = parseLook(phoi);
  const key = look ? lookKey(look) : null;

  return (
    <div className={look ? 'wrap subpage try-on-page outfit-try-on-page' : 'wrap subpage try-on-page'}>
      <header className="page-heading">
        {key && <Link className="text-link outfit-back" href={{ pathname: '/phoi-gu', query: { phoi: key } }}>← Về Phối gu</Link>}
        <h1>{look ? 'Thử bản phối trên ảnh' : 'Thử guốc AI'}</h1>
      </header>
      <TryOn key={key ?? 'shoe'} shoes={orderedShoes} look={look} member={member} initialJobId={initialJobId} />
    </div>
  );
}
