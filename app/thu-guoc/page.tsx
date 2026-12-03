import type { Metadata } from 'next';
import { shoes } from '../catalog';
import { TryOn } from './try-on';

export const metadata: Metadata = { title: 'Thử guốc AI' };

export default async function TryOnPage({ searchParams }: { searchParams: Promise<{ mau?: string | string[] }> }) {
  const { mau } = await searchParams;
  const initialShoe = shoes.find(shoe => shoe.id === mau) ?? shoes[1];

  return (
    <div className="wrap subpage">
      <header className="page-heading">
        <h1>Thử guốc AI</h1>
        <p>Chọn ảnh toàn thân của bạn và mẫu guốc muốn thử.</p>
      </header>
      <TryOn initialShoe={initialShoe} />
    </div>
  );
}
