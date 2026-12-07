import Image from 'next/image';
import { memo } from 'react';
import type { Shoe } from '../catalog';
import { ModelLayer, type Pose } from './garment-layer';
import type { Body, WardrobePhoto } from './wardrobe';

export type Outfit = { top: WardrobePhoto | null; bottom: WardrobePhoto | null; accessory: WardrobePhoto | null };

// Positions are fractions of the canonical photo, also used by the prepared cutouts.
const modelFits: Record<Body['id'], Pose> = {
  'shape-1': {
    armEdges: [.388, .613],
    hands: [
      { edge: [[.354, .480], [.367, .534], [.371, .573]] },
      { edge: [[.628, .481], [.619, .535], [.603, .569]] },
    ],
    ground: [[.430, .890, .090, .087], [.512, .893, .093, .087]],
  },
  'shape-2': {
    armEdges: [.358, .618],
    hands: [
      { edge: [[.322, .498], [.339, .552], [.354, .596]] },
      { edge: [[.614, .490], [.594, .541], [.585, .574]],
        outside: [[.610, .574], [.636, .560], [.653, .547], [.660, .530], [.658, .490]] },
    ],
    ground: [[.401, .905, .098, .077], [.623, .907, .164, .078]],
  },
  'shape-3': {
    armEdges: [.378, .618],
    hands: [
      { edge: [[.360, .495], [.372, .540], [.382, .584]] },
      { edge: [[.624, .485], [.625, .545], [.602, .580]] },
    ],
    ground: [[.407, .850, .092, .093], [.487, .853, .092, .093]],
  },
  'shape-4': {
    armEdges: [.374, .641],
    hands: [
      { edge: [[.353, .520], [.373, .575], [.392, .619]] },
      { edge: [[.661, .512], [.651, .551], [.634, .614]] },
    ],
    ground: [[.392, .867, .105, .114], [.528, .872, .104, .109]],
  },
};

export const FrontPreview = memo(function FrontPreview(
  { body, scene, outfit, shoe }: { body: Body; scene: WardrobePhoto; outfit: Outfit; shoe: Shoe },
) {
  const pose = modelFits[body.id];
  const { top, bottom, accessory } = outfit;

  return (
    <div className="studio-stage">
      <Image src={scene.image} alt={scene.name} fill sizes="(max-width: 660px) 90vw, 590px"
        loading="eager" className="studio-scene" />
      <ModelLayer body={body} pose={pose} top={top} bottom={bottom} shoe={shoe} accessory={accessory} />
    </div>
  );
});
