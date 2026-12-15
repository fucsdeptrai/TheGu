import Image from 'next/image';
import { memo } from 'react';
import { ModelLayer } from './garment-layer';
import { sceneFramingFor, type StudioLook } from './look';

export const FrontPreview = memo(function FrontPreview(
  { body, scene, outfit, shoe }: StudioLook,
) {
  const { top, bottom } = outfit;
  const framing = sceneFramingFor(scene.id);
  const focus = `50% ${framing.verticalFocus * 100}%`;

  return (
    <div className="studio-stage">
      <Image src={scene.image} alt={scene.name} fill sizes="(max-width: 760px) 95vw, (max-width: 1300px) 50vw, 665px"
        loading="eager" className="studio-scene" data-scene-id={scene.id}
        style={{ objectPosition: focus, transformOrigin: focus, transform: `scale(${framing.zoom})` }} />
      <ModelLayer body={body} top={top} bottom={bottom} shoe={shoe} />
    </div>
  );
});
