import Image from 'next/image';
import { memo } from 'react';
import { ModelLayer, type Pose } from './garment-layer';
import type { StudioLook } from './look';
import type { Body } from './wardrobe';

// Positions are fractions of the canonical photo, also used by the prepared cutouts.
export const modelFits: Record<Body['id'], Pose> = {
  'shape-1': {
    armEdges: [.388, .613],
    hands: [
      { edge: [[.354, .480], [.367, .534], [.371, .573]] },
      { edge: [[.628, .481], [.619, .535], [.603, .569]] },
    ],
  },
  'shape-2': {
    armEdges: [.358, .618],
    hands: [
      { edge: [[.322, .498], [.339, .552], [.354, .596]] },
      { edge: [[.614, .490], [.594, .541], [.585, .574]],
        outside: [[.610, .574], [.636, .560], [.653, .547], [.660, .530], [.658, .490]] },
    ],
  },
  'shape-3': {
    armEdges: [.378, .618],
    hands: [
      { edge: [[.360, .495], [.372, .540], [.382, .584]] },
      { edge: [[.624, .485], [.625, .545], [.602, .580]] },
    ],
  },
  'shape-4': {
    armEdges: [.374, .641],
    hands: [
      { edge: [[.353, .520], [.373, .575], [.392, .619]] },
      { edge: [[.661, .512], [.651, .551], [.634, .614]] },
    ],
  },
};

export const FrontPreview = memo(function FrontPreview(
  { body, scene, outfit, shoe }: StudioLook,
) {
  const pose = modelFits[body.id];
  const { top, bottom } = outfit;

  return (
    <div className="studio-stage">
      <Image src={scene.image} alt={scene.name} fill sizes="(max-width: 760px) 95vw, (max-width: 1300px) 50vw, 665px"
        loading="eager" className="studio-scene" />
      <ModelLayer body={body} pose={pose} top={top} bottom={bottom} shoe={shoe} />
    </div>
  );
});
