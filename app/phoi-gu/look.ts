import { shoes, type Shoe } from '../catalog';
import { bodies, pieces, scenes, type Body, type WardrobePhoto } from './wardrobe';

export type Outfit = { top: WardrobePhoto | null; bottom: WardrobePhoto | null };
export type StudioLook = { body: Body; scene: WardrobePhoto; outfit: Outfit; shoe: Shoe };
export const sceneFraming = {
  zoom: 1.25,
  verticalFocus: .58,
  modelScale: .8,
  scenes: {
    office: { zoom: 1.42, verticalFocus: .58 },
    classroom: { zoom: 1.5, verticalFocus: .58 },
    park: { zoom: 1.4, verticalFocus: .58 },
    room: { zoom: 1.38, verticalFocus: .58 },
    'brick-street': { zoom: 1.48, verticalFocus: .58 },
    'sunny-street': { zoom: 1.48, verticalFocus: .58 },
  },
};

export function sceneFramingFor(sceneId: string) {
  return { ...sceneFraming, ...sceneFraming.scenes[sceneId as keyof typeof sceneFraming.scenes] };
}

export function lookKey({ body, scene, outfit, shoe }: StudioLook) {
  return [body.id, scene.id, outfit.top?.id, outfit.bottom?.id, shoe.id].join(',');
}

export function parseLook(value: string | string[] | undefined): StudioLook | null {
  if (typeof value !== 'string') return null;
  const parts = value.split(',');
  if (parts.length !== 5) return null;
  const [bodyId, sceneId, topId, bottomId, shoeId] = parts;
  const body = bodies.find(item => item.id === bodyId);
  const scene = scenes.find(item => item.id === sceneId);
  const top = topId ? pieces.top.find(item => item.id === topId) : null;
  const bottom = bottomId ? [...pieces.pants, ...pieces.skirt].find(item => item.id === bottomId) : null;
  const shoe = shoes.find(item => item.id === shoeId);
  if (!body || !scene || !shoe || top === undefined || bottom === undefined) return null;
  return { body, scene, outfit: { top, bottom }, shoe };
}
