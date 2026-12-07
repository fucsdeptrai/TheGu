import type { Metadata } from 'next';
import { Studio } from './studio';

export const metadata: Metadata = { title: 'Phối gu' };

export default function StudioPage() {
  return (
    <div className="wrap subpage studio-page">
      <header className="page-heading">
        <h1>Phối gu</h1>
        <p>Chọn vóc dáng, khung cảnh và trang phục để xem bản phối chính diện.</p>
      </header>
      <Studio />
    </div>
  );
}
