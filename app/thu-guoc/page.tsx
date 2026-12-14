import type { Metadata } from 'next';
import { getAdminUser, isAdminEmail } from '../auth/admin';
import { getAuthUser } from '../auth/server';
import { shoes } from '../catalog';
import { lookKey, parseLook } from '../phoi-gu/look';
import { jobIdPattern } from './contracts';
import { tryOnLocalOwner } from './server';
import { TryOn } from './try-on';

type PageProps = {
  searchParams: Promise<{ mau?: string | string[]; luot?: string | string[]; phoi?: string | string[]; tu?: string | string[] }>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  return { title: parseLook((await searchParams).phoi) ? 'Thử bản phối trên ảnh' : 'Thử guốc AI' };
}

export default async function TryOnPage({ searchParams }: PageProps) {
  const [{ mau, luot, phoi, tu }, user, local] = await Promise.all([
    searchParams, getAuthUser(), tryOnLocalOwner(),
  ]);
  const preferred = shoes.find(shoe => shoe.id === mau);
  const orderedShoes = preferred ? [preferred, ...shoes.filter(shoe => shoe.id !== preferred.id)] : [...shoes];
  const canCreate = Boolean(local) || (isAdminEmail(user?.email) && Boolean(await getAdminUser()));
  const initialJobId = (user || local) && typeof luot === 'string' && jobIdPattern.test(luot) ? luot : null;
  const look = parseLook(phoi);
  const key = look ? lookKey(look) : null;

  return (
    <div className={look ? 'wrap subpage try-on-page outfit-try-on-page' : 'wrap subpage try-on-page'}>
      <header className="page-heading">
        <h1>{look ? 'Thử bản phối trên ảnh' : 'Thử guốc AI'}</h1>
      </header>
      <TryOn key={`${key ?? 'shoe'}:${initialJobId ?? ''}`} fromAtelier={!look && tu === 'xuong'} noticeScope={user?.id ?? 'guest'} shoes={orderedShoes} look={look} signedIn={Boolean(user)} canCreate={canCreate} initialJobId={initialJobId} />
    </div>
  );
}
