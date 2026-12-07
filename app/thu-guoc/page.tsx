import type { Metadata } from 'next';
import { getAuthUser } from '../auth/server';
import { shoes } from '../catalog';
import { jobIdPattern } from './contracts';
import { tryOnLocalMode } from './server';
import { TryOn } from './try-on';
import { getWorkerConnection } from './worker-connection';

export const metadata: Metadata = { title: 'Thử guốc AI' };

export default async function TryOnPage({ searchParams }: {
  searchParams: Promise<{ mau?: string | string[]; luot?: string | string[] }>;
}) {
  const [{ mau, luot }, user, local] = await Promise.all([
    searchParams, getAuthUser(), tryOnLocalMode(),
  ]);
  const preferred = shoes.find(shoe => shoe.id === mau);
  const orderedShoes = preferred ? [preferred, ...shoes.filter(shoe => shoe.id !== preferred.id)] : [...shoes];
  const member = Boolean(user || local);
  const initialJobId = member && typeof luot === 'string' && jobIdPattern.test(luot) && (await getWorkerConnection()).connection ? luot : null;

  return (
    <div className="wrap subpage try-on-page">
      <header className="page-heading">
        <h1>Thử guốc AI</h1>
      </header>
      <TryOn shoes={orderedShoes} member={member} initialJobId={initialJobId} />
    </div>
  );
}
