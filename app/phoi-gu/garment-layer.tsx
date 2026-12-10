'use client';

import { useEffect, useRef, useState } from 'react';
import type { Shoe } from '../catalog';
import seams from '../../public/wardrobe/studio-generated/seams.json';
import { sceneFraming } from './look';
import { bareForearms, sleeveFits, type Point } from './sleeve-fits';
import type { Body, WardrobePhoto } from './wardrobe';

type WaistJoin = {
  columns: number[];
  edge: number[];
  topOverBottom: boolean;
  hasOverlap: boolean;
  bodyId: Body['id'];
  shirtId: string;
  ties?: number[][][];
};

type ModelProps = {
  body: Body;
  shoe: Shoe;
  top: WardrobePhoto | null;
  bottom: WardrobePhoto | null;
};

const canvasWidth = 480;
const maxCachedImages = 24;
const fabricEdges: Record<Body['id'], Record<string, number[]>> = seams.poses;
const fabricTies: Record<Body['id'], Record<string, number[][][]>> = seams.ties;
const assets = new Map<string, Promise<HTMLImageElement>>();

// Keep decorative waistbands visible with fitted shirts. Peplums, corsets and ties hang free.
const tuckedBottoms: Record<string, readonly string[]> = {
  'shirt-2': [
    'pants-1', 'pants-2', 'pants-3', 'pants-4', 'pants-7', 'pants-8', 'pants-9', 'pants-10',
    'skirt-1', 'skirt-3', 'skirt-6', 'skirt-8',
  ],
  'shirt-8': [
    'pants-1', 'pants-2', 'pants-3', 'pants-7', 'pants-8', 'pants-9', 'pants-10',
    'skirt-1', 'skirt-6',
  ],
  'shirt-9': [
    'pants-1', 'pants-2', 'pants-3', 'pants-4', 'pants-6', 'pants-7', 'pants-8', 'pants-9', 'pants-10',
    'skirt-1', 'skirt-2', 'skirt-3', 'skirt-4', 'skirt-6', 'skirt-7', 'skirt-8',
  ],
  'shirt-10': [
    'pants-1', 'pants-2', 'pants-3', 'pants-4', 'pants-7', 'pants-8', 'pants-9', 'pants-10',
    'skirt-1', 'skirt-2', 'skirt-6',
  ],
};

function surface(width: number, height: number, willReadFrequently = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently });
  if (!context) throw new Error('Unable to draw outfit');
  return context;
}

function loadImage(src: string) {
  const cached = assets.get(src);
  if (cached) {
    assets.delete(src);
    assets.set(src, cached);
    return cached;
  }

  const image = new Image();
  image.src = src;
  const pending = image.decode().then(() => image).catch(error => {
    if (assets.get(src) === pending) assets.delete(src);
    throw error;
  });
  assets.set(src, pending);
  const oldest = assets.keys().next().value;
  if (assets.size > maxCachedImages && oldest) assets.delete(oldest);
  return pending;
}

function loadGenerated(body: Body, itemId: string) {
  return loadImage(`/wardrobe/studio-generated/${body.id}/${itemId}.webp`);
}

function seamPath(context: CanvasRenderingContext2D, columns: number[], edge: number[], offset = 0) {
  columns.forEach((x, i) => context.lineTo(x, edge[i] + offset));
}

function sleevePath(context: CanvasRenderingContext2D, edge: readonly Point[], side: number,
  outside: readonly Point[] = []) {
  const outer = side * context.canvas.width;
  const points: Point[] = [[outer, edge[0][1]], ...edge, ...outside];
  points.push([outer, points[points.length - 1][1]]);
  if (side === 0) points.reverse();
  context.moveTo(...points[0]);
  for (const [x, y] of points.slice(1)) context.lineTo(x, y);
  context.closePath();
}

function armEdgeAt(path: readonly Point[], row: number) {
  const next = path.findIndex(([, y]) => y >= row);
  if (next === 0) return path[0][0];
  if (next === -1) return path[path.length - 1][0];
  const [leftX, start] = path[next - 1];
  const [rightX, end] = path[next];
  return leftX + (rightX - leftX) * (row - start) / (end - start);
}

function skinOrTransparent(pixels: Uint8ClampedArray, i: number) {
  return pixels[i + 3] < 32 || (pixels[i] - pixels[i + 1] >= 12 && pixels[i] - pixels[i + 2] >= 22);
}

function fitWhiteShirtWaist(upper: HTMLImageElement, lower: HTMLImageElement, edge: number[]) {
  const { naturalWidth: width, naturalHeight: height } = upper;
  const fit = surface(width, height, true);
  const center = width / 2;
  const start = 205;
  const waist = Math.min(edge[0], edge[edge.length - 1]);
  const stop = Math.ceil(Math.max(...edge)) + 1;

  // Dáng 2's white shirt was generated wider than the waist. Find the
  // waistband between the two arm gaps and taper the shirt's torso to it.
  fit.drawImage(lower, 0, 0);
  const bandRow = Math.round(waist) + 5;
  const band = fit.getImageData(0, bandRow, width, 1).data;
  let left = center;
  let right = center;
  while (left > 189 && band[(left - 1) * 4 + 3] >= 160) left--;
  while (right < 296 && band[right * 4 + 3] >= 160) right++;
  if (left === 189) left = 194;
  if (right === 296) right = 287;

  const armGap = Math.round(armEdgeAt(bareForearms['shape-2'][0], bandRow));
  let armEnd = armGap;
  while (armEnd > 175 && band[(armEnd - 1) * 4 + 3] < 160) armEnd--;

  fit.clearRect(0, 0, width, height);
  fit.drawImage(upper, 0, 0);
  const pixels = fit.getImageData(0, start, width, stop - start).data;
  for (let y = start + 1; y < stop; y++) {
    const row = (y - start) * width;
    const isShirt = (x: number) => {
      const i = (row + x) * 4;
      return pixels[i + 3] > 160 && pixels[i + 2] > 112
        && pixels[i] - pixels[i + 1] < 24 && pixels[i] - pixels[i + 2] < 24;
    };
    let from = 175;
    let to = 294;
    while (from < 207 && !isShirt(from)) from++;
    while (to > 267 && !isShirt(to)) to--;
    const t = Math.min(1, (y - start) / (waist - start));
    const strength = t * t * (3 - 2 * t);
    const fittedLeft = from + (left - from) * strength;
    const fittedRight = to + (right - to) * strength;
    // The shirt touches the left arm in the source. Align the newly exposed
    // inner arm edge with the lower photo before blending the two layers.
    const armTarget = armEnd > 175 && band[armGap * 4 + 3] < 160 ? armEnd : from;
    const armStart = Math.min(from, armTarget) - 8;
    const fittedArmEnd = Math.min(fittedLeft, from + (armTarget - from) * strength);
    fit.clearRect(armStart, y, to - armStart + 1, 1);
    fit.drawImage(upper, armStart, y, from - armStart, 1, armStart, y, fittedArmEnd - armStart, 1);
    fit.drawImage(upper, from, y, center - from, 1, fittedLeft, y, center - fittedLeft, 1);
    fit.drawImage(upper, center, y, to + 1 - center, 1, center, y, fittedRight + 1 - center, 1);
  }
  return fit.canvas;
}

function blendBareArms(context: CanvasRenderingContext2D, upper: CanvasImageSource, lower: HTMLImageElement,
  bodyId: Body['id'], joins: Point) {
  // Both photos contain the same bare arms, with slightly different lighting
  // and silhouettes. Fade between them only in the exposed skin beside the waist.
  const radius = 19;
  const start = Math.floor(Math.min(...joins)) - radius;
  const height = Math.ceil(Math.max(...joins)) + radius - start;
  const { width } = context.canvas;
  const sample = surface(width, height, true);
  sample.drawImage(upper, 0, -start);
  const top = sample.getImageData(0, 0, width, height).data;
  sample.clearRect(0, 0, width, height);
  sample.drawImage(lower, 0, -start);
  const bottom = sample.getImageData(0, 0, width, height).data;
  const result = context.getImageData(0, start, width, height);

  bareForearms[bodyId].forEach((arm, side) => {
    const join = joins[side];
    for (let row = Math.ceil(join - radius); row < join + radius; row++) {
      const t = (row - join + radius) / (2 * radius);
      const mix = t * t * (3 - 2 * t);
      const limit = Math.round(armEdgeAt(arm, row));
      const left = side === 0 ? 0 : limit;
      const right = side === 0 ? limit : width;
      for (let x = left; x < right; x++) {
        const i = ((row - start) * width + x) * 4;
        if (!skinOrTransparent(top, i) || !skinOrTransparent(bottom, i)) continue;
        const a = top[i + 3] * (1 - mix);
        const b = bottom[i + 3] * mix;
        const alpha = a + b;
        if (alpha === 0) continue;
        for (let c = 0; c < 3; c++) result.data[i + c] = (top[i + c] * a + bottom[i + c] * b) / alpha;
        result.data[i + 3] = alpha;
      }
    }
  });
  context.putImageData(result, 0, start);
}

function paintOutfit(context: CanvasRenderingContext2D, upper: CanvasImageSource, lower: HTMLImageElement,
  { columns, edge, topOverBottom, hasOverlap, bodyId, shirtId, ties }: WaistJoin) {
  const { width, height } = context.canvas;
  const left = edge[0];
  const right = edge[edge.length - 1];
  const sleeves = sleeveFits[bodyId][shirtId];

  // Leave a two-pixel underlap so the antialiased fabric edge stays opaque.
  context.save();
  context.beginPath();
  context.moveTo(0, left - 2);
  seamPath(context, columns, edge, -2);
  context.lineTo(width, right - 2);
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.closePath();
  context.clip();
  if (sleeves) {
    // Remove the bare forearms from the lower photo before bringing in the sleeves.
    context.beginPath();
    context.rect(0, 0, width, height);
    bareForearms[bodyId].forEach((arm, side) => sleevePath(context, arm, side));
    context.clip('evenodd');
  }
  context.drawImage(lower, 0, 0, width, height);
  context.restore();

  context.save();
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(0, left);
  seamPath(context, columns, edge);
  context.lineTo(width, right);
  context.lineTo(width, 0);
  context.closePath();

  // Keep the cuffs and hands from the generated top across the waist join.
  sleeves?.forEach((sleeve, side) => sleevePath(context, sleeve.edge, side, sleeve.outside));
  for (const tie of ties ?? []) {
    const [first, ...rest] = [...tie].reverse();
    context.moveTo(first[0], first[1]);
    for (const [x, y] of rest) context.lineTo(x, y);
    context.closePath();
  }
  context.clip();
  context.drawImage(upper, 0, 0, width, height);
  context.restore();

  if (hasOverlap) {
    const shadow = context.createLinearGradient(columns[0], 0, columns[columns.length - 1], 0);
    // The seam path also crosses the arms. Keep its shadow inside the waistband.
    shadow.addColorStop(.13, 'transparent');
    shadow.addColorStop(.26, 'rgba(31, 21, 19, .21)');
    shadow.addColorStop(.74, 'rgba(31, 21, 19, .21)');
    shadow.addColorStop(.87, 'transparent');
    context.save();
    context.globalCompositeOperation = 'source-atop';
    context.beginPath();
    seamPath(context, columns, edge, topOverBottom ? 1 : -1);
    context.strokeStyle = shadow;
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }

  if (!sleeves) blendBareArms(context, upper, lower, bodyId, [left, right]);
}

export async function renderModel({ body, top, bottom, shoe }: ModelProps) {
  const [upper, lower, feet] = await Promise.all([
    top && loadGenerated(body, top.id),
    loadGenerated(body, bottom?.id ?? 'base'),
    loadGenerated(body, shoe.id),
  ]);
  const context = surface(canvasWidth, Math.round(canvasWidth * body.image.height / body.image.width));
  const { width, height } = context.canvas;

  context.drawImage(feet, 0, 0, width, height);

  if (top && upper) {
    const edges = fabricEdges[body.id];
    const hem = edges[top.id];
    const band = bottom && edges[bottom.id];
    const topOverBottom = !bottom || !tuckedBottoms[top.id]?.includes(bottom.id);
    // Leave a little more shirt over the high wrap waistband of these trousers.
    const hemOverlap = body.id === 'shape-2' && top.id === 'shirt-2' && bottom?.id === 'pants-4' ? 7 : 1.5;
    const edge = hem.map((y, i) => topOverBottom || !band ? y - 1 : Math.min(y - 1, band[i] + hemOverlap));
    const middle = Math.floor(hem.length / 2);
    const hasOverlap = !!band && hem[middle] > band[middle] + 3;
    const fittedUpper = body.id === 'shape-2' && top.id === 'shirt-2' && !topOverBottom && hasOverlap
      ? fitWhiteShirtWaist(upper, lower, edge) : upper;
    paintOutfit(context, fittedUpper, lower, {
      columns: seams.x[body.id], edge, topOverBottom, hasOverlap,
      bodyId: body.id, shirtId: top.id,
      ties: topOverBottom ? fabricTies[body.id][top.id] : undefined,
    });
  } else {
    context.drawImage(lower, 0, 0, width, height);
  }
  return context.canvas;
}

export function ModelLayer(model: ModelProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState<{ aspectRatio: number; label: string }>();
  const [failed, setFailed] = useState(false);
  const aspectRatio = model.body.image.width / model.body.image.height;

  useEffect(() => {
    let active = true;
    void renderModel(model).then(frame => {
      const target = canvas.current;
      const context = target?.getContext('2d');
      if (!active || !target || !context) return;

      target.width = frame.width;
      target.height = frame.height;
      context.drawImage(frame, 0, 0);
      const items = [model.top?.name, model.bottom?.name];
      setRendered({ aspectRatio,
        label: [model.body.name, ...items, `guốc ${model.shoe.name}`].filter(Boolean).join(', ') });
      setFailed(false);
    }, () => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [model, aspectRatio]);

  return (
    <>
      <div className="studio-model" style={{
        aspectRatio: rendered?.aspectRatio ?? aspectRatio,
        transform: `translateX(-50%) scale(${sceneFraming.modelScale})`,
      }}>
        <canvas ref={canvas} className="studio-garment" role="img" aria-label={rendered?.label ?? 'Đang tải bản phối'} />
      </div>
      {failed && <p className="studio-render-status" role="status">Không tải được ảnh bản phối.</p>}
    </>
  );
}
