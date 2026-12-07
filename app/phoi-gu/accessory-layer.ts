import type { Body } from './wardrobe';

type Point = readonly [x: number, y: number];
type AccessoryFit = {
  glasses: readonly [x: number, y: number, width: number];
  ears: readonly [Point, Point];
  hairOverEars: boolean;
  shoulder: Point;
  wrist: Point;
};

// Landmarks are measured on the 480-pixel-wide studio photos.
const fits: Record<Body['id'], AccessoryFit> = {
  'shape-1': {
    glasses: [237, 77, 62], ears: [[209, 101], [265, 101]],
    hairOverEars: true, shoulder: [293, 147], wrist: [311, 349],
  },
  'shape-2': {
    glasses: [232, 69, 62], ears: [[204, 95], [261, 96]],
    hairOverEars: true, shoulder: [288, 142], wrist: [303, 352],
  },
  'shape-3': {
    glasses: [233, 91, 58], ears: [[211, 104], [256, 103]],
    hairOverEars: false, shoulder: [284, 154], wrist: [308, 353],
  },
  'shape-4': {
    glasses: [241, 97, 62], ears: [[216, 108], [269, 107]],
    hairOverEars: false, shoulder: [298, 166], wrist: [324, 374],
  },
};

function paintEarrings(context: CanvasRenderingContext2D, image: HTMLImageElement, fit: AccessoryFit) {
  const sourceWidth = image.naturalWidth / 2;
  const height = fit.hairOverEars ? 15 : 19;
  const width = height * sourceWidth / image.naturalHeight;
  fit.ears.forEach(([x, y], side) => {
    context.save();
    context.beginPath();
    context.rect(x - width / 2, y + (fit.hairOverEars ? 2 : 0), width, height);
    context.clip();
    context.drawImage(image, side * sourceWidth, 0, sourceWidth, image.naturalHeight, x - width / 2, y, width, height);
    context.restore();
  });
}

function paintBag(context: CanvasRenderingContext2D, image: HTMLImageElement, [x, y]: Point, cream: boolean) {
  const layer = document.createElement('canvas');
  layer.width = context.canvas.width;
  layer.height = context.canvas.height;
  const bag = layer.getContext('2d');
  if (!bag) return;

  const width = cream ? 91 : 98;
  const height = width * image.naturalHeight / image.naturalWidth;
  const handleTop = width * (cream ? .47 : .48);
  const shoulder = context.getImageData(x - 3, y - 17, 7, 34).data;
  for (let row = 0; row < 34; row++) {
    if (shoulder[(row * 7 + 3) * 4 + 3] < 220) continue;
    y += row - 16;
    break;
  }

  // The return of the strap and the bag pass behind the arm. Use the rendered
  // silhouette so a wide sleeve hides more of the bag than a bare arm does.
  bag.setTransform(1, 0, .42, 1, x - handleTop, y);
  bag.drawImage(image, 0, 0, width, height);
  bag.beginPath();
  bag.moveTo(0, height * .29);
  bag.lineTo(handleTop, height * .24);
  bag.lineTo(handleTop + 7, 4);
  bag.lineTo(width, height * .19);
  bag.lineTo(width, height);
  bag.lineTo(0, height);
  bag.closePath();
  bag.resetTransform();
  bag.clip();
  bag.globalCompositeOperation = 'destination-out';
  bag.drawImage(context.canvas, 0, 0);
  context.drawImage(layer, 0, 0);
}

function paintWatch(context: CanvasRenderingContext2D, image: HTMLImageElement, [x, y]: Point) {
  const left = x - 13;
  const top = y - 4;
  const scanWidth = 28;
  const scanHeight = 38;
  const pixels = context.getImageData(left, top, scanWidth, scanHeight).data;
  const isSkin = (row: number, column: number) => {
    const index = (row * scanWidth + column) * 4;
    const [r, g, b, a] = pixels.subarray(index, index + 4);
    return a > 228 && r - g > 9 && r - b > 18;
  };
  let span = 16;
  let best = -Infinity;

  // Find the exposed wrist just below the cuff, including when a longer sleeve moves the join.
  for (let row = 4; row < scanHeight - 4; row++) {
    let first = 0;
    for (let end = 0; end <= scanWidth; end++) {
      if (end < scanWidth && isSkin(row - 4, end) && isSkin(row, end) && isSkin(row + 4, end)) continue;
      const width = end - first;
      const center = (first + end - 1) / 2;
      const offset = Math.abs(center - 13);
      const score = width - offset * 1.4 - (row - 4) * .55;
      if (width >= 10 && offset <= 9 && score > best) {
        best = score;
        x = left + center;
        y = top + row;
        span = width;
      }
      first = end + 1;
    }
  }

  const band = Math.min(span, 22);
  const face = band * image.naturalWidth / image.naturalHeight;
  context.save();
  context.translate(x, y);
  context.rotate(-Math.PI * .46);
  context.drawImage(image, -face / 2, -band / 2, face, band);
  context.restore();
}

export function paintAccessory(context: CanvasRenderingContext2D, image: HTMLImageElement, id: string, body: Body['id']) {
  const fit = fits[body];
  switch (id) {
    case 'accessory-1': {
      const [x, y, width] = fit.glasses;
      const height = width * image.naturalHeight / image.naturalWidth;
      context.drawImage(image, x - width / 2, y - height / 2, width, height);
      break;
    }
    case 'accessory-2':
    case 'accessory-3':
      paintBag(context, image, fit.shoulder, id === 'accessory-3');
      break;
    case 'accessory-4':
      paintEarrings(context, image, fit);
      break;
    case 'accessory-5':
      paintWatch(context, image, fit.wrist);
      break;
  }
}
