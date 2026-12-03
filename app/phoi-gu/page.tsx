import type { Metadata } from 'next';
import { Studio } from './studio';

export const metadata: Metadata = { title: 'Phối gu' };

export default function StudioPage() {
  return (
    <div className="wrap subpage studio-page">
      <header className="page-heading">
        <h1>Phối gu</h1>
        <p>Chọn trang phục, phụ kiện và guốc mộc. Kéo thanh răng để xem bản phối từ năm góc.</p>
      </header>
      <Studio />
    </div>
  );
}
