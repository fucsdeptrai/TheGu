'use client';

import { ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { avatarFormats, avatarSize } from '../auth/avatar';
import { AvatarPortrait } from '../avatar-portrait';
import { saveAvatar } from './avatar-action';

const maxSourceBytes = 15 * 1024 * 1024;

async function prepareAvatar(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = avatarSize;
    const context = canvas.getContext('2d');
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!context || !side) throw new Error('Unable to crop avatar');
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side,
      0, 0, avatarSize, avatarSize);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Unable to encode avatar')), 'image/webp', .9);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AvatarEditor({ initial, src }: { initial?: string; src: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ image: Blob; url: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const busy = preparing || pending;

  useEffect(() => {
    if (draft) return () => URL.revokeObjectURL(draft.url);
  }, [draft]);

  async function select(file: File) {
    setError('');
    setSaved(false);
    if (!file.size || !avatarFormats.some(type => type === file.type)) {
      setError('Hãy chọn ảnh JPG, PNG hoặc WebP.');
      return;
    }
    if (file.size > maxSourceBytes) {
      setError('Hãy chọn ảnh dung lượng tối đa 15 MB.');
      return;
    }
    setPreparing(true);
    try {
      const image = await prepareAvatar(file);
      setDraft({ image, url: URL.createObjectURL(image) });
    } catch {
      setError('Không đọc được ảnh. Hãy chọn ảnh khác.');
    } finally {
      setPreparing(false);
    }
  }

  function save() {
    if (!draft || busy) return;
    setError('');
    const form = new FormData();
    form.set('avatar', draft.image, 'avatar');
    startTransition(async () => {
      try {
        const result = await saveAvatar(form);
        if (result.error) {
          setError(result.error);
          return;
        }
        setDraft(null);
        setSaved(true);
      } catch {
        setError('Chưa lưu được ảnh đại diện. Hãy thử lại.');
      }
    });
  }

  return (
    <div className="account-avatar-editor" role="group" aria-label="Ảnh đại diện">
      <AvatarPortrait className="account-avatar" initial={initial} src={draft?.url ?? src} />
      <div className="account-avatar-controls">
        <input ref={input} type="file" hidden disabled={busy} accept={avatarFormats.join(',')} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void select(file);
        }} />
        <div className="panel-actions">
          {draft ? (
            <>
              <button type="button" className="button" disabled={busy} onClick={save}>{pending ? 'Đang lưu…' : 'Lưu ảnh'}</button>
              <button type="button" className="text-link" disabled={busy} onClick={() => { setDraft(null); setError(''); }}>Hủy</button>
            </>
          ) : (
            <button type="button" className="button button-secondary" disabled={busy} onClick={() => input.current?.click()}>
              <ImagePlus size={17} aria-hidden="true" /> {preparing ? 'Đang mở ảnh…' : 'Đổi ảnh đại diện'}
            </button>
          )}
        </div>
        {error && <p className="feedback" role="alert">{error}</p>}
        {saved && <p className="panel-note" role="status">Đã lưu ảnh đại diện.</p>}
      </div>
    </div>
  );
}
