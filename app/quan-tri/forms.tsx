'use client';

import { useActionState, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { maxPhotoLimitMb, photoFormatLabels, type TryOnSettings } from '../thu-guoc/contracts';
import { deleteExplorePost, saveTryOnSettings, saveWorkerConnection } from './actions';
import styles from './admin.module.css';

export function WorkerConnectionForm({ origin, canSave }: { origin: string; canSave: boolean }) {
  const [state, action, pending] = useActionState(saveWorkerConnection, {});
  const [url, setUrl] = useState(origin);

  return (
    <form className={styles.settingsForm} action={action}>
      <fieldset className={styles.fields} disabled={pending}>
        <label className={styles.connectionField}>
          <span>URL worker</span>
          <input type="url" name="origin" required maxLength={300} value={url} placeholder="https://…trycloudflare.com"
            autoComplete="off" spellCheck={false} onChange={event => setUrl(event.target.value)} />
        </label>
        <label className={styles.connectionField}>
          <span>Token worker</span>
          <input type="password" name="token" autoComplete="new-password" minLength={32} maxLength={256}
            required={!origin || url.trim().replace(/\/$/, '') !== origin} aria-describedby="worker-token-help" />
        </label>
        <p id="worker-token-help" className="panel-note">Dùng token đang đặt trên máy chạy worker. Khi giữ nguyên URL, có thể để trống để dùng token đã lưu.</p>
      </fieldset>
      <div className="panel-actions">
        <button className="button" disabled={pending || !canSave}>
          <Save size={17} aria-hidden="true" /> {pending ? 'Đang kiểm tra…' : 'Kiểm tra và lưu'}
        </button>
        {state.success && <p className="panel-note" role="status">{state.success}</p>}
      </div>
      {state.error && <p className="feedback" role="alert">{state.error}</p>}
    </form>
  );
}

export function SettingsForm({ settings }: { settings: TryOnSettings }) {
  const [state, action, pending] = useActionState(saveTryOnSettings, {});
  const [enabled, setEnabled] = useState(settings.enabled);
  const [limit, setLimit] = useState(String(settings.photoLimitMb));
  const [formats, setFormats] = useState(settings.formats);

  return (
    <form className={styles.settingsForm} action={action} onReset={event => event.preventDefault()}>
      <fieldset className={styles.fields} disabled={pending}>
        <label className={styles.control}>
          <input type="checkbox" name="enabled" checked={enabled} onChange={event => setEnabled(event.target.checked)} />
          Cho phép tạo ảnh thử guốc mới
        </label>
        <label className={styles.limit}>
          <span>Giới hạn mỗi ảnh (MB)</span>
          <input type="number" name="photoLimitMb" min={1} max={maxPhotoLimitMb} required value={limit}
            aria-describedby="admin-photo-limit" onChange={event => setLimit(event.target.value)} />
        </label>
        <p id="admin-photo-limit" className="panel-note">Từ 1 đến {maxPhotoLimitMb} MB. Trình duyệt nén ảnh lớn trước khi gửi.</p>
        <fieldset className={styles.formats}>
          <legend>Định dạng ảnh tĩnh</legend>
          <div>
            {Object.entries(photoFormatLabels).map(([format, label]) => (
              <label key={format} className={styles.control}>
                <input type="checkbox" name="formats" value={format} checked={formats.includes(format)}
                  onChange={event => setFormats(current => event.target.checked
                    ? [...current, format] : current.filter(value => value !== format))} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      </fieldset>
      <div className="panel-actions">
        <button className="button" disabled={pending || !formats.length}>
          <Save size={17} aria-hidden="true" /> {pending ? 'Đang lưu…' : 'Lưu cấu hình'}
        </button>
        {state.success && <p className="panel-note" role="status">{state.success}</p>}
      </div>
      {!formats.length && <p className="panel-note">Chọn ít nhất một định dạng ảnh.</p>}
      {state.error && <p className="feedback" role="alert">{state.error}</p>}
    </form>
  );
}

export function DeletePostForm({ id, title }: { id: string; title: string }) {
  const [state, action, pending] = useActionState(deleteExplorePost.bind(null, id), {});

  return (
    <form className={styles.deleteForm} action={action} onSubmit={event => {
      if (!window.confirm(`Xoá bài “${title}” khỏi Khám phá?`)) event.preventDefault();
    }}>
      <button className={`button button-secondary ${styles.deleteButton}`} disabled={pending}
        aria-label={pending ? 'Đang xoá bài' : `Xoá bài ${title}`}>
        <Trash2 size={17} aria-hidden="true" /> {pending ? 'Đang xoá…' : 'Xoá bài'}
      </button>
      {state.error && <p className="feedback" role="alert">{state.error}</p>}
    </form>
  );
}
