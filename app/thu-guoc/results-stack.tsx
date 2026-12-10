'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { TransitionLink } from '../transition-link';
import type { TryOnShoeId } from './contracts';

type Result = {
  id: TryOnShoeId;
  name: string;
  url: string;
  published: boolean;
  removed?: boolean;
  productUrl?: string;
};
type PublishState = 'pending' | 'published' | 'removed' | 'failed';

export default function ResultsStack({ results }: { results: Result[] }) {
  const [selected, setSelected] = useState(results[0]?.id);
  const [errors, setErrors] = useState<Partial<Record<TryOnShoeId, number>>>({});
  const [publishing, setPublishing] = useState<Partial<Record<TryOnShoeId, PublishState>>>({});
  const index = Math.max(0, results.findIndex(result => result.id === selected));
  const result = results[index];
  if (!result) return null;

  const more = results.length > 1;
  const attempts = errors[result.id] ?? 0;
  const imageUrl = attempts ? `${result.url}?local=1` : result.url;
  const publishState = publishing[result.id];

  function movePhoto(offset: -1 | 1) {
    setSelected(results[(index + offset + results.length) % results.length].id);
  }

  async function publish(card: Result) {
    setPublishing(current => ({ ...current, [card.id]: 'pending' }));
    try {
      const response = await fetch(card.url, { method: 'POST' });
      if (response.status === 410) {
        setPublishing(current => ({ ...current, [card.id]: 'removed' }));
        return;
      }
      if (!response.ok) throw new Error('Could not publish');
      setPublishing(current => ({ ...current, [card.id]: 'published' }));
    } catch {
      setPublishing(current => ({ ...current, [card.id]: 'failed' }));
    }
  }

  const preview = attempts < 2
    ? <img key={result.id} src={imageUrl} alt={`Ảnh của bạn khi thử ${result.name}`} loading="lazy" decoding="async"
        referrerPolicy="no-referrer" onError={() => setErrors(current => ({ ...current, [result.id]: attempts + 1 }))} />
    : <span className="feedback">Chưa tải được ảnh.</span>;

  return (
    <div className="try-on-deck">
      <div className="try-on-deck-cards" data-stacked={more || undefined}>
        {more ? (
          <>
            <button type="button" className="try-on-deck-arrow" data-direction="previous" aria-label="Ảnh trước" onClick={() => movePhoto(-1)}>
              <ChevronLeft size={24} aria-hidden="true" />
            </button>
            <button type="button" className="try-on-deck-face" aria-label="Lật sang ảnh tiếp theo" onClick={() => movePhoto(1)}>
              {preview}
            </button>
            <button type="button" className="try-on-deck-arrow" data-direction="next" aria-label="Ảnh tiếp theo" onClick={() => movePhoto(1)}>
              <ChevronRight size={24} aria-hidden="true" />
            </button>
          </>
        ) : (
          <a className="try-on-deck-face" href={imageUrl} target="_blank" rel="noreferrer" aria-label="Mở ảnh lớn">{preview}</a>
        )}
      </div>
      <div className="try-on-deck-caption" aria-live="polite">
        {result.productUrl
          ? <a className="text-link try-on-product-link" href={result.productUrl}>{result.name}</a>
          : <span className="try-on-result-name">{result.name}</span>}
        {more && <span className="panel-note">{index + 1}/{results.length}</span>}
      </div>
      <div className="panel-actions try-on-deck-actions">
        {more && <a className="text-link" href={imageUrl} target="_blank" rel="noreferrer">Mở ảnh lớn</a>}
        {result.removed || publishState === 'removed' ? (
          <span className="panel-note" role="status">Bài đã được gỡ khỏi Khám phá.</span>
        ) : result.published || publishState === 'published' ? (
          <TransitionLink className="text-link try-on-product-link" href="/">Đã đăng lên Khám phá</TransitionLink>
        ) : (
          <button type="button" className="button button-secondary" disabled={publishState === 'pending'} onClick={() => void publish(result)}>
            {publishState === 'pending' ? 'Đang đăng…' : 'Đăng lên Khám phá'}
          </button>
        )}
      </div>
      {publishState === 'failed' && <p className="feedback" role="alert">Chưa đăng được. Hãy thử lại khi ảnh còn hạn.</p>}
    </div>
  );
}
