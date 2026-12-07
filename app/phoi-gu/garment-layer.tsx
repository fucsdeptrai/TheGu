'use client';

import { useEffect, useRef, useState } from 'react';
import type { Shoe } from '../catalog';
import seams from '../../public/wardrobe/studio-generated/seams.json';
import { paintAccessory } from './accessory-layer';
import type { Body, WardrobePhoto } from './wardrobe';

type Point = readonly [x: number, y: number];
type Rect = readonly [left: number, top: number, width: number, height: number];
type Hand = { edge: readonly [Point, Point, Point]; outside?: readonly Point[] };
type WaistJoin = {
  columns: number[];
  edge: number[];
  topOverBottom: boolean;
  hasOverlap: boolean;
  longSleeves: boolean;
  ties?: number[][][];
};
export type Pose = {
  armEdges: Point;
  hands: readonly [Hand, Hand];
  ground: readonly [Rect, Rect];
};

type ModelProps = {
  body: Body;
  pose: Pose;
  shoe: Shoe;
  top: WardrobePhoto | null;
  bottom: WardrobePhoto | null;
  accessory: WardrobePhoto | null;
};

const canvasWidth = 480;
const maxCachedImages = 24;
const fabricEdges: Record<Body['id'], Record<string, number[]>> = seams.poses;
const fabricTies: Record<Body['id'], Record<string, number[][][]>> = seams.ties;
const assets = new Map<string, Promise<HTMLImageElement>>();

// Keep decorative waistbands visible with fitted shirts. Peplums, corsets and ties hang free.
const tuckedBottoms: Record<string, readonly string[]> = {
  'shirt-2': ['pants-2', 'pants-3', 'pants-4', 'pants-8', 'pants-9', 'skirt-1', 'skirt-3', 'skirt-6', 'skirt-8'],
  'shirt-8': ['pants-3', 'pants-8', 'skirt-1', 'skirt-6'],
  'shirt-9': ['pants-3', 'pants-4', 'pants-6', 'pants-8', 'skirt-1', 'skirt-2', 'skirt-3', 'skirt-4', 'skirt-6', 'skirt-7', 'skirt-8'],
  'shirt-10': ['pants-4', 'pants-8', 'skirt-1', 'skirt-2', 'skirt-6'],
};

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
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

function paintShadow(context: CanvasRenderingContext2D, [left, top, span, length]: Rect) {
  const { width, height } = context.canvas;
  context.save();
  context.translate((left + span / 2) * width, (top + length - .004) * height);
  context.scale(span * width * .53, height * .014);
  const shadow = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(41, 30, 24, .38)');
  shadow.addColorStop(1, 'rgba(41, 30, 24, 0)');
  context.fillStyle = shadow;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function seamPath(context: CanvasRenderingContext2D, columns: number[], edge: number[], offset = 0) {
  columns.forEach((x, i) => context.lineTo(x, edge[i] + offset));
}

function paintOutfit(context: CanvasRenderingContext2D, upper: HTMLImageElement, lower: HTMLImageElement,
  pose: Pose, { columns, edge, topOverBottom, hasOverlap, longSleeves, ties }: WaistJoin) {
  const { width, height } = context.canvas;
  const left = edge[0];
  const right = edge[edge.length - 1];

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

  if (longSleeves) {
    // Keep the cuffs and hands from the generated top across the waist join.
    pose.hands.forEach(({ edge, outside }, side) => {
      const waist = (side === 0 ? left : right) / height;
      const outline = outside ?? [[side, edge[2][1]]];
      const points: Point[] = [[side, waist - .002], [pose.armEdges[side], waist - .002], ...edge, ...outline];
      if (side === 0) points.reverse();
      const [[firstX, firstY], ...rest] = points;
      context.moveTo(firstX * width, firstY * height);
      for (const [x, y] of rest) context.lineTo(x * width, y * height);
      context.closePath();
    });
  }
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
    shadow.addColorStop(0, 'transparent');
    shadow.addColorStop(.18, 'rgba(31, 21, 19, .21)');
    shadow.addColorStop(.82, 'rgba(31, 21, 19, .21)');
    shadow.addColorStop(1, 'transparent');
    context.save();
    context.globalCompositeOperation = 'source-atop';
    context.beginPath();
    seamPath(context, columns, edge, topOverBottom ? 1 : -1);
    context.strokeStyle = shadow;
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }
}

async function renderModel({ body, pose, top, bottom, shoe, accessory }: ModelProps) {
  const [upper, lower, feet, decoration] = await Promise.all([
    top && loadGenerated(body, top.id),
    loadGenerated(body, bottom?.id ?? 'base'),
    loadGenerated(body, shoe.id),
    accessory && loadImage(`/wardrobe/studio-generated/accessories/${accessory.id}.webp`),
  ]);
  const context = surface(canvasWidth, Math.round(canvasWidth * body.image.height / body.image.width));
  const { width, height } = context.canvas;

  for (const foot of pose.ground) paintShadow(context, foot);
  context.drawImage(feet, 0, 0, width, height);

  if (top && upper) {
    const edges = fabricEdges[body.id];
    const hem = edges[top.id];
    const band = bottom && edges[bottom.id];
    const topOverBottom = !bottom || !tuckedBottoms[top.id]?.includes(bottom.id);
    const edge = hem.map((y, i) => topOverBottom || !band ? y - 1 : Math.min(y - 1, band[i] + 1.5));
    const middle = Math.floor(hem.length / 2);
    const hasOverlap = !!band && hem[middle] > band[middle] + 3;
    paintOutfit(context, upper, lower, pose, {
      columns: seams.x[body.id], edge, topOverBottom, hasOverlap,
      longSleeves: ['shirt-3', 'shirt-4', 'shirt-6', 'shirt-7', 'shirt-9'].includes(top.id),
      ties: topOverBottom ? fabricTies[body.id][top.id] : undefined,
    });
  } else {
    context.drawImage(lower, 0, 0, width, height);
  }
  if (accessory && decoration) paintAccessory(context, decoration, accessory.id, body.id);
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
      const items = [model.top?.name, model.bottom?.name, model.accessory?.name];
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
      <div className="studio-model" style={{ aspectRatio: rendered?.aspectRatio ?? aspectRatio }}>
        <canvas ref={canvas} className="studio-garment" role="img" aria-label={rendered?.label ?? 'Đang tải bản phối'} />
      </div>
      {failed && <p className="studio-render-status" role="status">Không tải được ảnh bản phối.</p>}
    </>
  );
}
