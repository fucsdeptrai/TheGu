import type { Metadata } from 'next';
import { getAuthUser } from '../auth/server';
import { shoes } from '../catalog';
import { defaultTryOnSettings, jobIdPattern } from './contracts';
import { getTryOnSettings, tryOnLocalMode } from './server';
import { TryOn } from './try-on';
import { getWorkerConnection } from './worker-connection';

export const metadata: Metadata = { title: 'Thử guốc AI' };

export default async function TryOnPage({ searchParams }: {
  searchParams: Promise<{ mau?: string | string[]; luot?: string | string[] }>;
}) {
  const [{ mau, luot }, user, local, storedSettings, { connection }] = await Promise.all([
    searchParams, getAuthUser(), tryOnLocalMode(), getTryOnSettings(), getWorkerConnection(),
  ]);
  const preferred = shoes.find(shoe => shoe.id === mau);
  const orderedShoes = preferred ? [preferred, ...shoes.filter(shoe => shoe.id !== preferred.id)] : [...shoes];
  const settings = storedSettings ?? defaultTryOnSettings(false);
  const member = user || local;
  const access = !settings.enabled ? 'disabled' : member ? 'member' : 'guest';
  const initialJobId = member && connection && typeof luot === 'string' && jobIdPattern.test(luot) ? luot : null;

  return (
    <div className="wrap subpage try-on-page">
      <header className="page-heading">
        <h1>Thử guốc AI</h1>
      </header>
      <TryOn shoes={orderedShoes} access={access} initialJobId={initialJobId} settings={settings} />
    </div>
  );
}
