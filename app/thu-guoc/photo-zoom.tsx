'use client';

import { Maximize, X } from 'lucide-react';
import { useRef, useState } from 'react';

export function PhotoZoom({ src, alt }: { src: string; alt: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="button button-secondary try-on-zoom" aria-label={`Phóng to ${alt.toLowerCase()}`}
        aria-haspopup="dialog" onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}>
        <Maximize size={18} aria-hidden="true" />
      </button>
      <dialog ref={dialog} className="try-on-lightbox" aria-label={alt} onClose={() => setOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div className="try-on-lightbox-content">
          <button type="button" className="button button-secondary try-on-zoom" aria-label="Đóng ảnh phóng to"
            onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
          {open && <img src={src} alt={alt} referrerPolicy="no-referrer" />}
        </div>
      </dialog>
    </>
  );
}
