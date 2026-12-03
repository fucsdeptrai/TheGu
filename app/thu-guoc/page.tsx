import type { Metadata } from 'next';
import { getAuthUser } from '../auth/server';
import { shoes } from '../catalog';
import { jobIdPattern } from './contracts';
import { tryOnEnabled, tryOnLocalMode } from './server';
import { TryOn } from './try-on';

export const metadata: Metadata = { title: 'Thử guốc AI' };

export default async function TryOnPage({ searchParams }: {
  searchParams: Promise<{ mau?: string | string[]; luot?: string | string[] }>;
}) {
  const [{ mau, luot }, user, local] = await Promise.all([searchParams, getAuthUser(), tryOnLocalMode()]);
  const preferred = shoes.find(shoe => shoe.id === mau);
  const orderedShoes = preferred ? [preferred, ...shoes.filter(shoe => shoe.id !== preferred.id)] : [...shoes];
  const access = !tryOnEnabled() ? 'disabled' : user || local ? 'member' : 'guest';
  const initialJobId = access === 'member' && typeof luot === 'string' && jobIdPattern.test(luot) ? luot : null;

  return (
    <div className="wrap subpage try-on-page">
      <header className="page-heading">
        <h1>Thử guốc AI</h1>
        <p>Thử cả năm mẫu guốc Gót Mộc trên một ảnh của bạn.</p>
      </header>
      <TryOn shoes={orderedShoes} access={access} initialJobId={initialJobId} />
    </div>
  );
}
