'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { shoeImage, shoeLink, type Shoe } from '../catalog';
import { ShoePicker } from '../shoe-picker';

const formats = ['image/jpeg', 'image/png', 'image/webp'];

export function TryOn({ initialShoe }: { initialShoe: Shoe }) {
  const [selectedShoe, setSelectedShoe] = useState(initialShoe);
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  function showFile(file?: File) {
    if (!file) return;
    if (!formats.includes(file.type)) {
      setError('Chọn ảnh JPG, PNG hoặc WebP.');
      return;
    }
    setPreview({ name: file.name, url: URL.createObjectURL(file) });
    setError('');
  }

  return (
    <div className="workbench try-on">
      <section className="panel photo-panel" aria-labelledby="photo-title">
        <h2 id="photo-title">Ảnh của bạn</h2>
        <input ref={fileInput} type="file" accept={formats.join(',')} hidden onChange={event => {
          showFile(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }} />
        {preview ? (
          <>
            <div className="uploaded-preview">
              <img src={preview.url} alt="Ảnh cá nhân đã chọn" onError={() => {
                setPreview(null);
                setError('Không đọc được ảnh này. Hãy thử ảnh khác.');
              }} />
            </div>
            <p className="panel-note file-name">{preview.name}</p>
            <div className="panel-actions">
              <button type="button" className="button button-secondary" onClick={() => fileInput.current?.click()}>Đổi ảnh</button>
              <button type="button" className="text-link" onClick={() => { setPreview(null); setError(''); }}>Bỏ ảnh</button>
            </div>
          </>
        ) : (
          <div className="upload-area">
            <ImagePlus size={35} strokeWidth={1.3} aria-hidden="true" />
            <p>Ảnh toàn thân, thấy rõ cả hai bàn chân.</p>
            <button type="button" className="button" onClick={() => fileInput.current?.click()}>
              <Upload size={16} aria-hidden="true" /> Chọn ảnh
            </button>
          </div>
        )}
        {error && <p className="feedback" role="alert">{error}</p>}
        <p className="panel-note">Ảnh xem trước chỉ mở trên thiết bị này.</p>
      </section>
      <aside className="workbench-side" aria-label="Mẫu guốc thử">
        <section className="panel">
          <h2>Chọn đôi guốc</h2>
          <ShoePicker value={selectedShoe} onChange={setSelectedShoe} />
          <figure className="shoe-feature">
            <img src={shoeImage(selectedShoe.id)} alt={`Ảnh sản phẩm ${selectedShoe.name}`} />
            <figcaption><a className="text-link" href={shoeLink(selectedShoe.id)}>{selectedShoe.name}</a></figcaption>
          </figure>
        </section>
        <p className="preview-note">Bản xem trước hỗ trợ chọn ảnh và mẫu guốc. Tính năng ghép bằng AI đang được hoàn thiện.</p>
      </aside>
    </div>
  );
}
