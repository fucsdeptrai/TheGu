'use client';

import { UserRound } from 'lucide-react';

export function AvatarPortrait({ className, initial, src }: { className: string; initial?: string; src: string }) {
  return (
    <span className={`avatar-portrait ${className}`} aria-hidden="true">
      {initial ?? <UserRound size={16} strokeWidth={1.65} />}
      <img key={src} src={src} alt="" decoding="async" onError={event => { event.currentTarget.hidden = true; }} />
    </span>
  );
}
