import { renderModel } from './garment-layer';
import { sceneFramingFor, type StudioLook } from './look';

export async function prepareLook({ body, scene, outfit, shoe }: StudioLook): Promise<Blob> {
  const framing = sceneFramingFor(scene.id);
  const background = new Image();
  background.src = scene.image.src;
  const [, model] = await Promise.all([
    background.decode(),
    renderModel({ body, ...outfit, shoe }),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = 896;
  canvas.height = 1120;
  const { width, height } = canvas;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('invalid_outfit');

  // Match the portrait preview's cover crop and the model's vertical inset.
  const crop = Math.max(width / background.naturalWidth, height / background.naturalHeight) * framing.zoom;
  const bgWidth = background.naturalWidth * crop;
  const bgHeight = background.naturalHeight * crop;
  context.drawImage(background, (width - bgWidth) / 2, (height - bgHeight) * framing.verticalFocus, bgWidth, bgHeight);

  const modelInset = height * .018;
  const modelHeight = (height - 2 * modelInset) * framing.modelScale;
  const modelWidth = modelHeight * model.width / model.height;
  context.drawImage(model, (width - modelWidth) / 2, height - modelInset - modelHeight, modelWidth, modelHeight);

  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob);
    else reject(new Error('invalid_outfit'));
  }, 'image/jpeg', .88));
}
