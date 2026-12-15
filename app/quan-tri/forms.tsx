'use client';

import { useActionState, useState } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { maxPhotoLimitMb, photoFormatLabels, type TryOnSettings } from '../thu-guoc/contracts';
import { cloudflareModelPath, cloudflareModels, type CloudflareModel } from '../thu-guoc/cloudflare-models';
import { deleteExplorePost, saveCloudflareConfig, saveLocalWorker, saveLocalWorkerModel, saveTryOnSettings } from './actions';
import styles from './admin.module.css';

export function LocalWorkerForm({ origin }: { origin: string }) {
  const [state, action, pending] = useActionState(saveLocalWorker, {});

  return (
    <form className={styles.settingsForm} action={action}>
      <fieldset className={styles.fields} disabled={pending}>
        <label className={styles.connectionField}>
          <span>URL worker</span>
          <input type="url" name="origin" required defaultValue={origin} placeholder="http://127.0.0.1:3011" autoComplete="off" />
        </label>
        <label className={styles.connectionField}>
          <span>Token worker</span>
          <input type="password" name="token" autoComplete="new-password" minLength={32} maxLength={256}
            aria-describedby="local-worker-token-help" />
        </label>
        <p id="local-worker-token-help" className="panel-note">Có thể để trống token khi giữ nguyên URL.</p>
      </fieldset>
      <div className="panel-actions">
        <button className="button" disabled={pending}>
          <Save size={17} aria-hidden="true" /> {pending ? 'Đang kiểm tra…' : 'Kiểm tra và lưu'}
        </button>
        {state.success && <p className="panel-note" role="status">{state.success}</p>}
      </div>
      {state.error && <p className="feedback" role="alert">{state.error}</p>}
    </form>
  );
}

export function LocalWorkerModelForm({ model }: { model: string }) {
  const [state, action, pending] = useActionState(saveLocalWorkerModel, {});
  const [selectedModel, setSelectedModel] = useState(() =>
    (Object.keys(cloudflareModels) as CloudflareModel[]).find(id => cloudflareModelPath(id) === model) ?? '');

  return (
    <form className={styles.settingsForm} action={action}>
      <label className={styles.connectionField}>
        <span>Model tạo ảnh</span>
        <select name="model" required disabled={pending} value={selectedModel}
          onChange={event => setSelectedModel(event.target.value as CloudflareModel)}>
          {!selectedModel && <option value="" disabled>{model} (đang dùng)</option>}
          {Object.entries(cloudflareModels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <div className="panel-actions">
        <button className="button" disabled={pending || !selectedModel}>
          <Save size={17} aria-hidden="true" /> {pending ? 'Đang lưu…' : 'Lưu model'}
        </button>
        {state.success && <p className="panel-note" role="status">{state.success}</p>}
      </div>
      {state.error && <p className="feedback" role="alert">{state.error}</p>}
    </form>
  );
}

export function CloudflareForm({ account, model }: { account: string; model: CloudflareModel | null }) {
  const [state, action, pending] = useActionState(saveCloudflareConfig, {});
  const [inputAccount, setInputAccount] = useState(account);
  const [selectedModel, setSelectedModel] = useState(model ?? '9b');

  return (
    <form className={styles.settingsForm} action={action}>
      <fieldset className={styles.fields} disabled={pending}>
        <label className={styles.connectionField}>
          <span>Cloudflare Account ID</span>
          <input name="account" required minLength={32} maxLength={32} value={inputAccount} autoComplete="off"
            spellCheck={false} onChange={event => setInputAccount(event.target.value)} />
        </label>
        <label className={styles.connectionField}>
          <span>API key Cloudflare</span>
          <input type="password" name="token" autoComplete="new-password" minLength={20} maxLength={256}
            required={!model || inputAccount.trim().toLowerCase() !== account} aria-describedby="cloudflare-key-help" />
        </label>
        <p id="cloudflare-key-help" className="panel-note">Dùng API token có quyền Workers AI. Bạn có thể để trống khi chỉ đổi model.</p>
        <label className={styles.connectionField}>
          <span>Model tạo ảnh</span>
          <select name="model" value={selectedModel} onChange={event => setSelectedModel(event.target.value as CloudflareModel)}>
            {Object.entries(cloudflareModels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </fieldset>
      <div className="panel-actions">
        <button className="button" disabled={pending}>
          <Save size={17} aria-hidden="true" /> {pending ? 'Đang lưu…' : 'Lưu cấu hình Cloudflare'}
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
