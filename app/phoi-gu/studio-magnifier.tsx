'use client';

import { useEffect, type RefObject } from 'react';
import { sceneFramingFor } from './look';

const diameter = 160;
const zoom = 2.5;

export function StudioMagnifier({ previewRef }: { previewRef: RefObject<HTMLElement | null> }) {
  useEffect(() => {
    const stage = previewRef.current?.querySelector<HTMLElement>('.studio-stage');
    const scene = stage?.querySelector<HTMLImageElement>('.studio-scene');
    const outfit = stage?.querySelector<HTMLCanvasElement>('.studio-garment');
    if (!stage || !scene || !outfit) return;
    const framing = sceneFramingFor(scene.dataset.sceneId ?? '');

    const lens = document.createElement('canvas');
    lens.width = lens.height = Math.round(diameter * window.devicePixelRatio);
    const context = lens.getContext('2d');
    if (!context) return;

    const scale = zoom * lens.width / diameter;
    const center = lens.width / 2;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let x = 0;
    let y = 0;
    let frame = 0;

    lens.hidden = true;
    lens.setAttribute('aria-hidden', 'true');
    Object.assign(lens.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: `${diameter}px`,
      height: `${diameter}px`,
      zIndex: '2147483647',
      borderRadius: '50%',
      pointerEvents: 'none',
      backgroundColor: getComputedStyle(stage).backgroundColor,
      boxShadow: '0 0 0 2px white, 0 8px 24px rgb(0 0 0 / 25%)',
    });
    document.body.append(lens);

    const draw = () => {
      frame = 0;
      if (!scene.complete || !scene.naturalWidth) {
        lens.hidden = true;
        return;
      }

      const sceneRect = scene.getBoundingClientRect();
      const outfitRect = outfit.getBoundingClientRect();
      const cover = Math.max(sceneRect.width / scene.naturalWidth, sceneRect.height / scene.naturalHeight);
      const width = scene.naturalWidth * cover;
      const height = scene.naturalHeight * cover;

      context.resetTransform();
      context.clearRect(0, 0, lens.width, lens.height);
      context.setTransform(scale, 0, 0, scale, center - x * scale, center - y * scale);
      context.drawImage(scene,
        sceneRect.left + (sceneRect.width - width) / 2,
        sceneRect.top + (sceneRect.height - height) * framing.verticalFocus,
        width, height,
      );
      context.drawImage(outfit, outfitRect.left, outfitRect.top, outfitRect.width, outfitRect.height);

      lens.style.transform = `translate3d(${x - diameter / 2}px, ${y - diameter / 2}px, 0)`;
      lens.hidden = false;
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const hide = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      lens.hidden = true;
    };

    stage.addEventListener('pointerenter', move, options);
    stage.addEventListener('pointermove', move, options);
    stage.addEventListener('pointerleave', hide, options);
    window.addEventListener('scroll', hide, { ...options, capture: true, passive: true });
    window.addEventListener('blur', hide, options);

    return () => {
      listeners.abort();
      hide();
      lens.remove();
    };
  }, [previewRef]);

  return null;
}
