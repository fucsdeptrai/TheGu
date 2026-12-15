'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { signInWithGoogleToken } from './actions';

type GoogleIdentity = {
  initialize(options: {
    client_id: string;
    nonce: string;
    use_fedcm_for_prompt: boolean;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(element: HTMLElement, options: { theme: 'outline'; size: 'large' }): void;
  prompt(): void;
  cancel(): void;
};

export function GoogleSignIn({ clientId, returnQuery }: { clientId: string; returnQuery: { phoi?: string; tu?: string } }) {
  const button = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const { phoi, tu } = returnQuery;

  useEffect(() => {
    if (!ready || !button.current) return;
    const element = button.current;
    const identity = (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google?.accounts.id;
    if (!identity) {
      setFailed(true);
      return;
    }

    let active = true;
    let signingIn = false;
    const nonce = crypto.randomUUID();

    async function initialize(google: GoogleIdentity) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
      if (!active) return;

      google.initialize({
        client_id: clientId,
        nonce: Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''),
        use_fedcm_for_prompt: true,
        async callback({ credential }) {
          if (!active || signingIn) return;
          signingIn = true;
          setFailed(false);

          const form = new FormData();
          if (phoi) form.set('phoi', phoi);
          if (tu) form.set('tu', tu);
          try {
            await signInWithGoogleToken(credential, nonce, form);
            if (active) setFailed(true);
          } catch {
            if (active) setFailed(true);
          } finally {
            signingIn = false;
          }
        },
      });
      google.renderButton(element, { theme: 'outline', size: 'large' });
      google.prompt();
    }

    void initialize(identity).catch(() => {
      if (active) setFailed(true);
    });

    return () => {
      active = false;
      identity.cancel();
      element.replaceChildren();
    };
  }, [clientId, phoi, ready, tu]);

  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" onReady={() => setReady(true)} onError={() => setFailed(true)} />
      <div ref={button} />
      {failed && <p className="feedback" role="alert">Đăng nhập Google chưa hoàn tất. Bạn có thể thử lại.</p>}
    </>
  );
}
