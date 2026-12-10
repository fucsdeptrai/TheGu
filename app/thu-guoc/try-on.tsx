'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Camera, Check, ChevronDown, ClipboardPaste, ImagePlus, Sparkles, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { shoeLink, type Shoe, type ShoeId } from '../catalog';
import { FrontPreview } from '../phoi-gu/front-preview';
import { lookKey, type StudioLook } from '../phoi-gu/look';
import { ShoeThumbnail } from '../shoe-thumbnail';
import { bytesPerMiB, customShoeId, customShoeName, defaultTryOnSettings, jobIdPattern, maxPhotoLimitMb, photoFormatLabels, tryOnPriorities, validTryOnSettings, type TryOnJob, type TryOnPriority, type TryOnSettings, type TryOnShoeId } from './contracts';

const endpoint = '/api/thu-guoc';
const unavailableSettings = defaultTryOnSettings(false);
const previewSettings = { ...unavailableSettings, photoLimitMb: maxPhotoLimitMb };
const uploadThreshold = 1_800_000;
const ResultsStack = dynamic(() => import('./results-stack'), {
  loading: () => <div className="try-on-deck-placeholder" aria-busy="true" aria-label="Đang tải kết quả" />,
});
type PhotoTarget = 'person' | 'shoe';
type PhotoPreview = { file: File; url: string; loaded: boolean };

function updateJobUrl(jobId: string | null) {
  const url = new URL(window.location.href);
  if (jobId) url.searchParams.set('luot', jobId);
  else url.searchParams.delete('luot');
  window.history.replaceState(null, '', url);
}

function formatNames(formats: string[]) {
  return formats.map(format => photoFormatLabels[format as keyof typeof photoFormatLabels]).join(', ');
}

function photoError(file: File, settings: TryOnSettings) {
  if (file.size > settings.photoLimitMb * bytesPerMiB) return 'photo_too_large';
  if (!file.size || !settings.formats.includes(file.type)) return 'invalid_photo';
}

function submitErrorMessage(settings: TryOnSettings, error?: string) {
  switch (error) {
    case 'invalid_photo': return `Không đọc được ảnh. Hãy chọn ảnh tĩnh ${formatNames(settings.formats)}.`;
    case 'invalid_shoe_photo': return `Không đọc được ảnh guốc. Hãy chọn ảnh tĩnh ${formatNames(settings.formats)}.`;
    case 'invalid_outfit': return 'Chưa đọc được ảnh bản phối. Hãy tải lại trang và thử lại.';
    case 'invalid_selection': return 'Hãy chọn ít nhất một mẫu guốc hoặc thêm ảnh guốc của bạn.';
    case 'invalid_priorities': return 'Các tùy chọn nâng cao không hợp lệ. Hãy tải lại trang và thử lại.';
    case 'photo_too_large': return `Chưa thể gửi ảnh. Hãy chọn ảnh nhỏ hơn (tối đa ${settings.photoLimitMb} MB mỗi ảnh).`;
    case 'job_expired': return 'Lượt thử trước đã hết hạn. Bạn có thể bấm Tạo ảnh để thử lại.';
    case 'login_required': return 'Phiên đăng nhập đã hết. Hãy đăng nhập lại để tạo ảnh.';
    case 'admin_required': return 'Hãy đăng nhập bằng tài khoản quản trị để tạo ảnh.';
    default: return 'Chưa thể tạo ảnh lúc này. Hãy thử lại sau ít phút.';
  }
}

export function TryOn({ shoes, look, signedIn, canCreate, initialJobId }: {
  shoes: Shoe[];
  look: StudioLook | null;
  signedIn: boolean;
  canCreate: boolean;
  initialJobId: string | null;
}) {
  const [loadedSettings, setLoadedSettings] = useState<TryOnSettings | null>(null);
  const [jobId, setJobId] = useState(initialJobId);
  const [job, setJob] = useState<TryOnJob | null>(null);
  const [statusError, setStatusError] = useState('');
  const [photos, setPhotos] = useState<Record<PhotoTarget, PhotoPreview | null>>({ person: null, shoe: null });
  const [selectedShoes, setSelectedShoes] = useState<ShoeId[]>(() => shoes.map(shoe => shoe.id));
  const [priorities, setPriorities] = useState<TryOnPriority[]>([]);
  const [pasteTarget, setPasteTarget] = useState<PhotoTarget>('person');
  const [busyUpload, setBusyUpload] = useState<PhotoTarget | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const requestId = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const settings = loadedSettings ?? unavailableSettings;
  const active = !!jobId && job?.status !== 'done';
  const locked = submitting || active;
  const hasSelection = Boolean(look) || selectedShoes.length > 0 || photos.shoe !== null;
  const validPhotos = Object.values(photos).every(photo => !photo || !photoError(photo.file, settings));
  const canGenerate = photos.person?.loaded && (!photos.shoe || photos.shoe.loaded) && validPhotos && hasSelection && !locked && !busyUpload;

  useEffect(() => {
    if (!canCreate) return;
    const controller = new AbortController();

    async function loadSettings() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        const data = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setLoadedSettings(validTryOnSettings(data) ? data : unavailableSettings);
      } catch {
        if (!controller.signal.aborted) setLoadedSettings(unavailableSettings);
      }
    }

    void loadSettings();
    return () => controller.abort();
  }, [canCreate]);

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    function clearJob(expired: boolean) {
      setStatusError(expired ? 'Lượt thử đã hết hạn hoặc không còn mở được.' : 'Hãy đăng nhập lại để xem kết quả.');
      setJob(null);
      setJobId(null);
      if (expired) updateJobUrl(null);
    }

    async function poll() {
      let delay = document.hidden ? 3000 : 1000;
      try {
        const response = await fetch(`${endpoint}/${jobId}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 404 || response.status === 401) {
          clearJob(response.status === 404);
          return;
        }
        if (!response.ok) throw new Error('Status unavailable');
        const current: TryOnJob = await response.json();
        if (controller.signal.aborted) return;
        setJob(current);
        setStatusError('');
        if (current.status === 'done') {
          if (current.expiresAt !== null) {
            const serverNow = Date.parse(response.headers.get('Date') ?? '') || Date.now();
            timer = setTimeout(() => clearJob(true), Math.max(0, current.expiresAt - serverNow));
          }
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
        setStatusError('Chưa tải được tiến độ. Trang sẽ tự thử lại.');
        delay = 5000;
      }
      timer = setTimeout(poll, delay);
    }

    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [jobId]);

  function changePhoto(target: PhotoTarget, preview: PhotoPreview | null) {
    requestId.current = null;
    setPhotos(current => ({ ...current, [target]: preview }));
    setError('');
  }

  function toggleShoe(id: ShoeId) {
    requestId.current = null;
    setSelectedShoes(current => current.includes(id) ? current.filter(shoeId => shoeId !== id) : [...current, id]);
    setError('');
  }

  function renderUpload(target: PhotoTarget, label: string) {
    return (
      <PhotoCapture label={label} preview={photos[target]} acceptPaste={pasteTarget === target} settings={loadedSettings}
        locked={locked || (busyUpload !== null && busyUpload !== target)}
        onActivate={() => setPasteTarget(target)} onBusy={busy => setBusyUpload(busy ? target : null)}
        onChange={preview => changePhoto(target, preview)}
        onLoad={url => setPhotos(current => {
          const photo = current[target];
          return photo?.url === url ? { ...current, [target]: { ...photo, loaded: true } } : current;
        })} />
    );
  }

  async function generate() {
    if (!canCreate || !photos.person || !canGenerate || submittingRef.current || !settings.enabled) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');

    try {
      requestId.current ??= crypto.randomUUID();
      const personFile = photos.person.file;
      const shoeFile = photos.shoe?.file;
      const prepare = personFile.size > uploadThreshold || (shoeFile?.size ?? 0) > uploadThreshold
        ? (await import('./prepare-upload')).prepareUpload
        : null;
      const [person, shoe] = await Promise.all([
        prepare && personFile.size > uploadThreshold ? prepare(personFile) : personFile,
        prepare && shoeFile && shoeFile.size > uploadThreshold ? prepare(shoeFile) : shoeFile,
      ]);
      const form = new FormData();
      form.set('requestId', requestId.current);
      form.set('photo', person, 'photo');
      if (look) {
        const { prepareLook } = await import('../phoi-gu/prepare-look');
        const reference = await prepareLook(look).catch(() => { throw new Error('invalid_outfit'); });
        form.set('shoeIds', look.shoe.id);
        form.set('outfitPhoto', reference, 'outfit.jpg');
      } else {
        form.set('shoeIds', selectedShoes.join(','));
        if (shoe) form.set('shoePhoto', shoe, 'shoe');
        if (priorities.length) form.set('priorities', priorities.join(','));
      }
      const response = await fetch(endpoint, { method: 'POST', body: form });
      const data: { id?: string; error?: string } = await response.json().catch(() => response.status === 413 ? { error: 'photo_too_large' } : {});
      if ((response.ok || response.status === 409) && data.id && jobIdPattern.test(data.id)) {
        setJob(current => current?.id === data.id ? current : null);
        setJobId(data.id);
        setStatusError('');
        updateJobUrl(data.id);
        requestId.current = null;
        if (response.status === 409) setError('Bạn có một lượt đang xử lý. Kết quả của lượt đó sẽ hiện bên dưới.');
        return;
      }
      if (data.error === 'job_expired') requestId.current = null;
      setError(submitErrorMessage(settings, data.error));
    } catch (error) {
      setError(submitErrorMessage(settings, error instanceof Error ? error.message : undefined));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const resultShoes: { id: TryOnShoeId; name: string }[] = [...shoes, { id: customShoeId, name: customShoeName }];
  const results = resultShoes.flatMap(shoe => {
    const slot = job?.slots.find(slot => slot.shoeId === shoe.id);
    return slot ? [{ ...shoe, slot }] : [];
  });
  const ready = results.filter(({ slot }) => slot.status === 'ready');
  const remaining = results.filter(({ slot }) => slot.status !== 'ready');
  const readyCount = ready.length;
  const progress = job?.status === 'done'
    ? job.error ? submitErrorMessage(settings, job.error) : `Đã hoàn tất ${readyCount}/${job.slots.length} ảnh.`
    : job?.status === 'queued'
      ? 'Lượt thử đang chờ xử lý.'
      : job?.status === 'running'
        ? `Đang xử lý · ${readyCount}/${job.slots.length} ảnh đã xong.`
        : jobId || submitting ? 'Đang gửi lượt thử…' : '';

  const actions = (
    <>
      {settings.enabled && (
        <button type="button" className="button try-on-submit" disabled={!canGenerate} onClick={generate}>
          <Sparkles size={20} aria-hidden="true" /> {submitting ? 'Đang gửi ảnh…' : 'Tạo ảnh'}
        </button>
      )}
      {loadedSettings && !settings.enabled && <p className="panel-note">Tính năng tạo ảnh đang tạm đóng.</p>}
      {!loadedSettings && <p className="panel-note" role="status">Đang tải cấu hình {look ? 'thử bản phối' : 'thử guốc'}…</p>}
      {error && <p className="feedback" role="alert">{error}</p>}
    </>
  );

  return (
    <div className={look ? 'try-on outfit-try-on' : 'try-on'}>
      {look && (
        <section className="outfit-reference" aria-labelledby="outfit-reference-title">
          <h2 id="outfit-reference-title">Bản phối đã chọn</h2>
          <FrontPreview {...look} />
          <p className="panel-note">{[look.outfit.top?.name, look.outfit.bottom?.name, look.shoe.name, look.scene.name].filter(Boolean).join(' · ')}</p>
        </section>
      )}
      {!canCreate && (
        <section className="panel">
          <p className="panel-note">Tính năng tạo ảnh dành cho tài khoản quản trị.</p>
          {!signedIn && (
            <Link className="button try-on-login" href={look ? { pathname: '/dang-nhap', query: { phoi: lookKey(look) } } : '/dang-nhap'}>
              Đăng nhập
            </Link>
          )}
        </section>
      )}
      {canCreate && <section className="panel photo-panel" aria-labelledby="photo-title">
        <h2 id="photo-title">Ảnh của bạn</h2>
        <p className="panel-note">{look
          ? 'Chọn ảnh toàn thân, thấy rõ khuôn mặt. AI sẽ đặt bạn vào khung cảnh với bản phối đã chọn.'
          : 'Dùng ảnh toàn thân của một người, thấy rõ cả hai bàn chân.'}</p>
        {renderUpload('person', 'Ảnh cá nhân')}
        {look && actions}
      </section>}
      {canCreate && !look && <section className="panel" aria-labelledby="shoe-title">
        <h2 id="shoe-title">Chọn guốc để thử</h2>
        <div className="shoe-picker" role="group" aria-labelledby="shoe-title">
          {shoes.map(shoe => {
            const selected = selectedShoes.includes(shoe.id);
            return (
              <button key={shoe.id} type="button" className="shoe-option" aria-pressed={selected} disabled={locked}
                onClick={() => toggleShoe(shoe.id)}>
                <span className="shoe-photo">
                  <ShoeThumbnail id={shoe.id} />
                  {selected && <span className="shoe-check"><Check size={13} aria-hidden="true" /></span>}
                </span>
                <span>{shoe.name}</span>
              </button>
            );
          })}
        </div>
        <div className="try-on-photo" role="group" aria-labelledby="custom-shoe-title">
          <h3 id="custom-shoe-title">Ảnh guốc của bạn <small>(tùy chọn)</small></h3>
          {renderUpload('shoe', 'Ảnh guốc')}
        </div>
        {!hasSelection && <p className="panel-note">Chọn ít nhất một mẫu hoặc thêm ảnh guốc của bạn.</p>}
        {settings.enabled && (
          <details className="try-on-advanced">
            <summary>
              Tùy chọn nâng cao{priorities.length > 0 && <span> · {priorities.length} đã chọn</span>}
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <fieldset>
              <legend className="panel-note">Dặn AI ưu tiên khi tạo ảnh cho tất cả mẫu đã chọn.</legend>
              {tryOnPriorities.map(({ id, label }) => (
                <label key={id}>
                  <input type="checkbox" checked={priorities.includes(id)} disabled={locked} onChange={event => {
                    const checked = event.currentTarget.checked;
                    requestId.current = null;
                    setPriorities(current => checked ? [...current, id] : current.filter(priority => priority !== id));
                    setError('');
                  }} />
                  {label}
                </label>
              ))}
            </fieldset>
          </details>
        )}
        {actions}
      </section>}

      {(progress || statusError) && (
        <section className="panel try-on-output" aria-labelledby="try-on-results">
          <h2 id="try-on-results">{(job ? job.kind === 'outfit' : look) ? 'Kết quả thử bản phối' : 'Kết quả thử guốc'}</h2>
          {progress && <p className="panel-note" role="status">{progress}</p>}
          {statusError && <p className="feedback" role="alert">{statusError}</p>}
          {readyCount > 0 && <p className="panel-note">Ảnh bạn đăng sẽ hiển thị công khai trên Khám phá.</p>}
          {job && readyCount > 0 && (
            <ResultsStack key={job.id} results={ready.map(({ id, name, slot }) => ({
              id, name, url: `${endpoint}/${job.id}/${id}`, published: slot.published, removed: slot.removed,
              productUrl: id === customShoeId ? undefined : shoeLink(id),
            }))} />
          )}
          {job && remaining.length > 0 && (
            <ul className="try-on-results">
              {remaining.map(({ id, name, slot }) => (
                <li key={id} className="try-on-result">
                  {id === customShoeId ? <span className="try-on-result-name">{name}</span> : (
                    <>
                      <div className="try-on-product"><ShoeThumbnail id={id} alt={`Guốc ${name}`} /></div>
                      <a className="text-link try-on-product-link" href={shoeLink(id)}>{name}</a>
                    </>
                  )}
                  {slot.status === 'running' && <small className="panel-note">Đang tạo ảnh</small>}
                  {slot.status === 'failed' && <small className="feedback">Chưa tạo được ảnh</small>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function PhotoCapture({ label, preview, locked, acceptPaste, settings: loadedSettings, onActivate, onBusy, onChange, onLoad }: {
  label: string;
  preview: PhotoPreview | null;
  locked: boolean;
  acceptPaste: boolean;
  settings: TryOnSettings | null;
  onActivate: () => void;
  onBusy: (busy: boolean) => void;
  onChange: (preview: PhotoPreview | null) => void;
  onLoad: (url: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const attempt = useRef(0);
  const clipboardRead = useRef<AbortController | null>(null);
  const [readingClipboard, setReadingClipboard] = useState(false);
  const [camera, setCamera] = useState<'closed' | 'opening' | 'live'>('closed');
  const [canCapture, setCanCapture] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const settings = loadedSettings ?? previewSettings;
  const previewError = preview && photoError(preview.file, settings);
  const url = preview?.url;

  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  useEffect(() => () => {
    attempt.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    clipboardRead.current?.abort();
  }, []);

  useEffect(() => {
    if (camera === 'live' && video.current) video.current.srcObject = stream.current;
  }, [camera]);

  function showFile(file?: File) {
    if (!file) return;
    const error = photoError(file, settings);
    if (error) return setCameraError(submitErrorMessage(settings, error));
    setCameraError('');
    onChange({ file, url: URL.createObjectURL(file), loaded: false });
  }

  useEffect(() => {
    if (locked || readingClipboard || camera !== 'closed') return;

    function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target.closest('[data-try-on-upload]') : null;
      if (target ? target !== container.current : !acceptPaste) return;
      const image = Array.from(event.clipboardData?.files ?? []).find(file => file.type.startsWith('image/'));
      if (!image) return;
      event.preventDefault();
      showFile(image);
    }

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  async function pastePhoto() {
    if (locked || clipboardRead.current) return;
    const shortcut = 'Hãy thử dán bằng ⌘V hoặc Ctrl+V.';
    if (!navigator.clipboard?.read) {
      setCameraError(`Trình duyệt chưa hỗ trợ nút dán ảnh. ${shortcut}`);
      return;
    }
    const read = new AbortController();
    clipboardRead.current = read;
    setReadingClipboard(true);
    onBusy(true);
    setCameraError('');
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const format = item.types.find(type => settings.formats.includes(type));
        if (!format) continue;
        const blob = await item.getType(format);
        if (!read.signal.aborted) showFile(new File([blob], 'anh-da-dan', { type: format }));
        return;
      }
      if (!read.signal.aborted) setCameraError(`Hãy sao chép ảnh ${formatNames(settings.formats)} rồi dán lại.`);
    } catch {
      if (!read.signal.aborted) setCameraError(`Không đọc được ảnh từ bộ nhớ tạm. ${shortcut}`);
    } finally {
      clipboardRead.current = null;
      if (!read.signal.aborted) {
        setReadingClipboard(false);
        onBusy(false);
      }
    }
  }

  function closeCamera() {
    attempt.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setCamera('closed');
    setCanCapture(false);
    onBusy(false);
  }

  async function openCamera() {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt chưa truy cập được camera. Bạn có thể chọn ảnh từ thiết bị.');
      return;
    }

    const current = ++attempt.current;
    setCamera('opening');
    onBusy(true);
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (current !== attempt.current) {
        next.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = next;
      setCamera('live');
    } catch (error) {
      if (current !== attempt.current) return;
      closeCamera();
      setCameraError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Bạn chưa cấp quyền camera. Hãy cấp quyền hoặc chọn ảnh từ thiết bị.'
        : 'Không mở được camera. Hãy chọn ảnh từ thiết bị.');
    }
  }

  function takePhoto() {
    const player = video.current;
    if (!player?.videoWidth || !player.videoHeight) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(player.videoWidth, player.videoHeight));
    canvas.width = Math.round(player.videoWidth * scale);
    canvas.height = Math.round(player.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      setCameraError('Không chụp được ảnh. Hãy chọn ảnh từ thiết bị.');
      closeCamera();
      return;
    }
    context.drawImage(player, 0, 0, canvas.width, canvas.height);
    setCanCapture(false);
    const current = attempt.current;
    const format = settings.formats.includes('image/jpeg') ? 'image/jpeg' : settings.formats[0];
    canvas.toBlob(blob => {
      if (current !== attempt.current) return;
      closeCamera();
      if (!blob) setCameraError('Không chụp được ảnh. Hãy chọn ảnh từ thiết bị.');
      else showFile(new File([blob], 'anh-camera', { type: blob.type }));
    }, format, 0.92);
  }

  const disabled = locked || readingClipboard;
  return (
    <div ref={container} className="try-on-photo" data-try-on-upload onFocus={onActivate} onPointerDown={onActivate}>
      <input ref={fileInput} type="file" accept={settings.formats.join(',')} hidden disabled={disabled} onChange={event => {
        showFile(event.currentTarget.files?.[0]);
        event.currentTarget.value = '';
      }} />
      {camera === 'closed' ? (
        <div className={preview ? 'try-on-photo' : 'upload-area'}>
          {preview ? (
            <div className="uploaded-preview">
              <img key={preview.url} src={preview.url} alt={`${label} đã chọn`} decoding="async" onLoad={() => onLoad(preview.url)} onError={() => {
                onChange(null);
                setCameraError(submitErrorMessage(settings, 'invalid_photo'));
              }} />
            </div>
          ) : <ImagePlus size={36} strokeWidth={1.3} aria-hidden="true" />}
          <div className="panel-actions try-on-photo-actions">
            <button type="button" className="button button-secondary" disabled={disabled} onClick={() => { setCameraError(''); fileInput.current?.click(); }}>
              <Upload size={16} aria-hidden="true" /> {preview ? 'Đổi ảnh' : 'Chọn ảnh từ thiết bị'}
            </button>
            <button type="button" className="button button-secondary" disabled={disabled} onClick={openCamera}>
              <Camera size={16} aria-hidden="true" /> {preview ? 'Chụp lại' : 'Chụp ảnh'}
            </button>
            <button type="button" className="button button-secondary" disabled={disabled} onClick={pastePhoto}>
              <ClipboardPaste size={16} aria-hidden="true" /> Dán ảnh
            </button>
            {preview && <button type="button" className="text-link" disabled={disabled} onClick={() => { setCameraError(''); onChange(null); }}>Bỏ ảnh</button>}
          </div>
          {!preview && <p className="panel-note upload-note">
            {formatNames(settings.formats)}{loadedSettings && `, tối đa ${settings.photoLimitMb} MB`}.
          </p>}
        </div>
      ) : (
        <div className="try-on-photo">
          {camera === 'opening' ? <p className="panel-note" role="status">Đang mở camera…</p> : (
            <div className="uploaded-preview">
              <video ref={video} autoPlay muted playsInline aria-label="Xem trước từ camera" onCanPlay={() => setCanCapture(true)} />
            </div>
          )}
          <div className="panel-actions">
            {camera === 'live' && <button type="button" className="button" disabled={!canCapture} onClick={takePhoto}><Camera size={16} aria-hidden="true" /> Chụp ảnh</button>}
            <button type="button" className="button button-secondary" onClick={closeCamera}>Hủy</button>
          </div>
        </div>
      )}
      {(cameraError || previewError) && <p className="feedback" role="alert">{cameraError || submitErrorMessage(settings, previewError ?? undefined)}</p>}
    </div>
  );
}
