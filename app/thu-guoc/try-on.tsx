'use client';

import Link from 'next/link';
import { Camera, ClipboardPaste, ImagePlus, Sparkles, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { shoeImage, shoeLink, type Shoe } from '../catalog';
import { jobIdPattern, photoFormats, photoLimit, type TryOnJob } from './contracts';

const endpoint = '/api/thu-guoc';

function updateJobUrl(jobId: string | null) {
  const url = new URL(window.location.href);
  if (jobId) url.searchParams.set('luot', jobId);
  else url.searchParams.delete('luot');
  window.history.replaceState(null, '', url);
}

function submitErrorMessage(error?: string) {
  switch (error) {
    case 'invalid_photo': return 'Không đọc được ảnh. Hãy chọn ảnh tĩnh JPG, PNG hoặc WebP.';
    case 'photo_too_large': return 'Ảnh vượt quá 10 MB. Hãy chọn ảnh nhỏ hơn.';
    case 'quota_exhausted': return 'Đã hết lượt thử hôm nay. Bạn có thể thử lại sau 0 giờ, giờ Việt Nam.';
    case 'login_required': return 'Phiên đăng nhập đã hết. Hãy đăng nhập lại để tạo ảnh.';
    default: return 'Chưa thể tạo ảnh lúc này. Hãy thử lại sau ít phút.';
  }
}

export function TryOn({ shoes, access, initialJobId }: {
  shoes: Shoe[];
  access: 'disabled' | 'guest' | 'member';
  initialJobId: string | null;
}) {
  const [jobId, setJobId] = useState(initialJobId);
  const [job, setJob] = useState<TryOnJob | null>(null);
  const [statusError, setStatusError] = useState('');
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [readingClipboard, setReadingClipboard] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const requestId = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const clipboardRead = useRef<AbortController | null>(null);
  const active = !!jobId && job?.status !== 'done';
  const locked = submitting || active || readingClipboard;

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  useEffect(() => () => clipboardRead.current?.abort(), []);

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      let delay = 3000;
      try {
        const response = await fetch(`${endpoint}/${jobId}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 404 || response.status === 401) {
          setStatusError(response.status === 404 ? 'Lượt thử đã hết hạn hoặc không còn mở được.' : 'Hãy đăng nhập lại để xem kết quả.');
          setJob(null);
          setJobId(null);
          if (response.status === 404) updateJobUrl(null);
          return;
        }
        if (!response.ok) throw new Error('Status unavailable');
        const current: TryOnJob = await response.json();
        if (controller.signal.aborted) return;
        setJob(current);
        setStatusError('');
        if (current.expiresAt !== null) delay = Math.max(3000, current.expiresAt - Date.now());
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

  const showFile = useCallback((file?: File) => {
    if (!file) return;
    if (file.size > photoLimit) {
      setError(submitErrorMessage('photo_too_large'));
      return;
    }
    if (!photoFormats.includes(file.type) || !file.size) {
      setError(submitErrorMessage('invalid_photo'));
      return;
    }
    requestId.current = null;
    setPreview({ file, url: URL.createObjectURL(file) });
    setError('');
  }, []);

  async function pastePhoto() {
    if (locked || clipboardRead.current) return;
    const shortcut = 'Hãy thử dán bằng ⌘V hoặc Ctrl+V.';
    if (!navigator.clipboard?.read) {
      setError(`Trình duyệt chưa hỗ trợ nút dán ảnh. ${shortcut}`);
      return;
    }

    const read = new AbortController();
    clipboardRead.current = read;
    setReadingClipboard(true);
    setError('');
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const format = item.types.find(type => photoFormats.includes(type));
        if (!format) continue;
        const blob = await item.getType(format);
        if (!read.signal.aborted) showFile(new File([blob], 'anh-da-dan', { type: format }));
        return;
      }
      if (!read.signal.aborted) setError('Hãy sao chép ảnh JPG, PNG hoặc WebP rồi dán lại.');
    } catch {
      if (!read.signal.aborted) setError(`Không đọc được ảnh từ bộ nhớ tạm. ${shortcut}`);
    } finally {
      clipboardRead.current = null;
      if (!read.signal.aborted) setReadingClipboard(false);
    }
  }

  async function generate() {
    if (!preview || loadedUrl !== preview.url || locked || submittingRef.current || access !== 'member') return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');

    try {
      requestId.current ??= crypto.randomUUID();
      const form = new FormData();
      form.set('requestId', requestId.current);
      form.set('photo', preview.file, 'photo');
      const response = await fetch(endpoint, { method: 'POST', body: form });
      const data: { id?: string; error?: string } = await response.json();
      if ((response.ok || response.status === 409) && data.id && jobIdPattern.test(data.id)) {
        setJob(null);
        setJobId(data.id);
        setStatusError('');
        updateJobUrl(data.id);
        requestId.current = null;
        if (response.status === 409) setError('Bạn có một lượt đang xử lý. Kết quả của lượt đó sẽ hiện bên dưới.');
        return;
      }
      setError(submitErrorMessage(data.error));
    } catch {
      setError(submitErrorMessage());
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const readyCount = job?.slots.filter(slot => slot.status === 'ready').length ?? 0;
  const progress = job?.status === 'done'
    ? `Đã hoàn tất ${readyCount}/${shoes.length} ảnh.`
    : job?.status === 'queued'
      ? 'Lượt thử đang chờ xử lý.'
      : job?.status === 'running'
        ? `Đang xử lý · ${readyCount}/${shoes.length} ảnh đã xong.`
        : jobId || submitting ? 'Đang gửi lượt thử…' : '';

  return (
    <div className="try-on">
      <section className="panel photo-panel" aria-labelledby="photo-title">
        <h2 id="photo-title">Ảnh của bạn</h2>
        <p className="panel-note">Dùng ảnh toàn thân của một người, thấy rõ cả hai bàn chân.</p>
        <input ref={fileInput} type="file" accept={photoFormats.join(',')} hidden disabled={locked} onChange={event => {
          showFile(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }} />
        <PhotoCapture locked={locked} chooseFile={() => fileInput.current?.click()} onCapture={showFile} pastePhoto={pastePhoto}
          removePhoto={preview ? () => { setPreview(null); setError(''); requestId.current = null; } : undefined}
          submitControls={access === 'member' && (
            <div className="try-on-submit">
              <p className="panel-note" id="try-on-privacy">Khi bạn bấm tạo, Codex nhận toàn bộ ảnh để xử lý. Chỉ bạn xem được kết quả trong 24 giờ.</p>
              <button type="button" className="button" aria-describedby="try-on-privacy" disabled={!preview || loadedUrl !== preview.url || locked} onClick={generate}>
                <Sparkles size={16} aria-hidden="true" /> {submitting ? 'Đang gửi ảnh…' : 'Tạo ảnh'}
              </button>
            </div>
          )}>
          {preview && (
            <div className="uploaded-preview">
              <img key={preview.url} src={preview.url} alt="Ảnh cá nhân đã chọn" onLoad={() => setLoadedUrl(preview.url)} onError={() => {
                setPreview(current => current?.url === preview.url ? null : current);
                setError(submitErrorMessage('invalid_photo'));
              }} />
            </div>
          )}
        </PhotoCapture>
        {access === 'guest' && <Link className="button try-on-login" href="/dang-nhap">Đăng nhập để tạo ảnh</Link>}
        {access === 'disabled' && <p className="panel-note">Tính năng tạo ảnh đang tạm đóng.</p>}
        {error && <p className="feedback" role="alert">{error}</p>}
      </section>

      {(progress || statusError) && (
        <section className="panel" aria-labelledby="try-on-results">
          <h2 id="try-on-results">Kết quả thử guốc</h2>
          {progress && <p className="panel-note" role="status">{progress}</p>}
          {statusError && <p className="feedback" role="alert">{statusError}</p>}
          {job && (
            <ul className="try-on-results">
              {shoes.map(shoe => {
                const status = job.slots.find(slot => slot.shoeId === shoe.id)?.status;
                const resultUrl = status === 'ready' ? `${endpoint}/${job.id}/${shoe.id}` : null;
                return (
                  <li key={shoe.id} className="try-on-result">
                    {resultUrl ? (
                      <a className="try-on-result-image" href={resultUrl} target="_blank" rel="noreferrer" aria-label={`Mở ảnh thử ${shoe.name} ở tab mới`}>
                        <img src={resultUrl} alt={`Ảnh của bạn khi thử guốc ${shoe.name}`} />
                      </a>
                    ) : (
                      <div className="try-on-product">
                        <img src={shoeImage(shoe.id)} alt={`Guốc ${shoe.name}`} loading="lazy" />
                      </div>
                    )}
                    <a className="text-link try-on-product-link" href={shoeLink(shoe.id)}>{shoe.name}</a>
                    {status === 'running' && <small className="panel-note">Đang tạo ảnh</small>}
                    {status === 'failed' && <small className="feedback">Chưa tạo được ảnh</small>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function PhotoCapture({ locked, chooseFile, onCapture, pastePhoto, removePhoto, submitControls, children }: {
  locked: boolean;
  chooseFile: () => void;
  onCapture: (file: File) => void;
  pastePhoto: () => void;
  removePhoto?: () => void;
  submitControls: React.ReactNode;
  children: React.ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const attempt = useRef(0);
  const [camera, setCamera] = useState<'closed' | 'opening' | 'live'>('closed');
  const [canCapture, setCanCapture] = useState(false);
  const [cameraError, setCameraError] = useState('');

  useEffect(() => () => {
    attempt.current++;
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);

  useEffect(() => {
    if (camera === 'live' && video.current) video.current.srcObject = stream.current;
  }, [camera]);

  useEffect(() => {
    if (locked || camera !== 'closed') return;

    function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented) return;
      const image = Array.from(event.clipboardData?.files ?? []).find(file => file.type.startsWith('image/'));
      if (!image) return;
      event.preventDefault();
      setCameraError('');
      onCapture(image);
    }

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [camera, locked, onCapture]);

  function closeCamera() {
    attempt.current++;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setCamera('closed');
    setCanCapture(false);
  }

  async function openCamera() {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt chưa truy cập được camera. Bạn có thể chọn ảnh từ thiết bị.');
      return;
    }

    const current = ++attempt.current;
    setCamera('opening');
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
    canvas.toBlob(blob => {
      if (current !== attempt.current) return;
      closeCamera();
      if (!blob) setCameraError('Không chụp được ảnh. Hãy chọn ảnh từ thiết bị.');
      else onCapture(new File([blob], 'anh-camera.jpg', { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  }

  return (
    <>
      {camera === 'closed' ? (
        <>
          <div className={removePhoto ? 'try-on-photo' : 'upload-area'}>
            {removePhoto ? children : <ImagePlus size={36} strokeWidth={1.3} aria-hidden="true" />}
            <div className="panel-actions try-on-photo-actions">
              <button type="button" className="button button-secondary" disabled={locked} onClick={() => { setCameraError(''); chooseFile(); }}>
                <Upload size={16} aria-hidden="true" /> {removePhoto ? 'Đổi ảnh' : 'Chọn ảnh từ thiết bị'}
              </button>
              <button type="button" className="button button-secondary" disabled={locked} onClick={openCamera}>
                <Camera size={16} aria-hidden="true" /> {removePhoto ? 'Chụp lại' : 'Chụp ảnh'}
              </button>
              <button type="button" className="button button-secondary" disabled={locked} onClick={() => { setCameraError(''); pastePhoto(); }}>
                <ClipboardPaste size={16} aria-hidden="true" /> Dán ảnh
              </button>
              {removePhoto && <button type="button" className="text-link" disabled={locked} onClick={removePhoto}>Bỏ ảnh</button>}
            </div>
            {!removePhoto && <p className="panel-note">JPG, PNG hoặc WebP, tối đa 10 MB.</p>}
          </div>
          {submitControls}
        </>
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
      {cameraError && <p className="feedback" role="alert">{cameraError}</p>}
    </>
  );
}
