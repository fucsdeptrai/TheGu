"""Align the generated photos to each original pose and apply the Vision mattes."""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data/wardrobe/generated"
ORIGINALS = ROOT / "data/wardrobe/studio"
OUTPUT = ROOT / "public/wardrobe/studio-generated"
HEAD_Y = {"shape-1": .104, "shape-2": .097, "shape-3": .126, "shape-4": .133}
SHOE_JOINS = {"shape-1": .926, "shape-2": .934, "shape-3": .879, "shape-4": .886}
WIDTH = 480
GUIDE_X = [192, 216, 240, 264, 288]
WAIST_SPANS = {"shape-1": (183, 303), "shape-2": (177, 297), "shape-3": (180, 300), "shape-4": (180, 312)}
LONG_SLEEVES = {"shirt-3", "shirt-4", "shirt-6", "shirt-7", "shirt-9"}


def read_image(path, flags=cv2.IMREAD_COLOR):
    image = cv2.imread(str(path), flags)
    if image is None:
        raise ValueError(f"Unreadable image: {path}")
    return image


def alignment(original, image, head_y):
    height, width = original.shape[:2]
    left, right = round(.42 * width), round(.56 * width)
    top, bottom = round((head_y - .05) * height), round((head_y + .048) * height)
    x_pad, y_pad = round(.033 * width), round(.028 * height)
    template = cv2.cvtColor(original[top:bottom, left:right], cv2.COLOR_BGR2GRAY)
    search = cv2.cvtColor(image[top-y_pad:bottom+y_pad, left-x_pad:right+x_pad], cv2.COLOR_BGR2GRAY)
    _, score, _, (x, y) = cv2.minMaxLoc(cv2.matchTemplate(search, template, cv2.TM_CCOEFF_NORMED))
    if score < .7:
        raise ValueError(f"Pose alignment confidence too low: {score:.2f}")
    return np.float32([[1, 0, x_pad - x], [0, 1, y_pad - y]])


def fabric_edge(image, guide, seam_x):
    # Follow the fabric edge near the guide. A continuity cost rejects isolated buttons and folds.
    x, y = zip(*guide) if isinstance(guide[0], list) else (GUIDE_X, guide)
    anchor = np.rint(np.interp(seam_x, x, y)).astype(int)
    offsets = np.arange(-7, 8)
    rows = anchor[:, None] + offsets
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB).astype(np.float32)
    lab = cv2.GaussianBlur(lab, (5, 3), 1)
    columns = np.array(seam_x)[:, None]
    edge = np.linalg.norm(lab[rows + 2, columns] - lab[rows - 2, columns], axis=-1)
    gain = np.log1p(edge / 6) - np.abs(offsets) * .12
    change = np.abs(offsets[:, None] - offsets[None, :]) * .55
    score = gain[0]
    path = []
    for column in gain[1:]:
        choices = score[:, None] - change
        path.append(np.argmax(choices, axis=0))
        score = np.max(choices, axis=0) + column

    offset = int(np.argmax(score))
    seam = [int(rows[-1, offset])]
    for index in range(len(path) - 1, -1, -1):
        offset = path[index][offset]
        seam.append(int(rows[index, offset]))
    seam = seam[::-1]
    return [seam[0], *[round((a + 2 * b + c) / 4, 1) for a, b, c in zip(seam, seam[1:], seam[2:])], seam[-1]]


def nearest_color(image, samples):
    _, labels = cv2.distanceTransformWithLabels(
        (~samples).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL,
    )
    colors = np.zeros((labels.max() + 1, 3), dtype=np.float32)
    colors[labels[samples]] = image[samples]
    return colors[labels]


def cutout(image, mask):
    alpha = mask.astype(np.float32) / 255
    distance = cv2.distanceTransform((alpha > .5).astype(np.uint8), cv2.DIST_L2, 5)
    foreground = nearest_color(image, (distance >= 4) & (alpha > .96))
    outside = cv2.erode((alpha < .035).astype(np.uint8), np.ones((3, 3), dtype=np.uint8))
    background = nearest_color(image, outside > 0)

    # Estimate how much of an edge pixel came from the original studio backdrop.
    contrast = foreground - background
    contrast_squared = (contrast ** 2).sum(axis=2)
    pixel = image.astype(np.float32)
    fraction = np.clip(((pixel - background) * contrast).sum(axis=2) / np.maximum(contrast_squared, 1), 0, 1)
    mixed = background + contrast * fraction[:, :, None]
    residual = np.linalg.norm(pixel - mixed, axis=2)
    reliable = (distance < 3.6) & (contrast_squared > 24 ** 2) & (residual < 20)
    alpha = np.where(reliable, np.minimum(alpha, np.clip((fraction - .08) / .86, 0, 1)), alpha)
    inset = cv2.erode(alpha, cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3)))
    alpha = np.clip((alpha * .68 + inset * .32 - .035) / .965, 0, 1)
    spill = np.where(distance < 4, np.clip((1 - alpha) * 1.6, 0, 1), 0)
    rgb = np.rint(pixel + (foreground - pixel) * spill[:, :, None]).astype(np.uint8)
    return np.dstack((rgb, np.rint(alpha * 255).astype(np.uint8)))


def feather(weight):
    weight = np.clip(weight, 0, 1)
    return weight * weight * (3 - 2 * weight)


def skin_pixels(image):
    blue, green, red = image.astype(np.int16).transpose(2, 0, 1)
    return (red - green > 7) & (red - blue > 15)


def fit_arms(original, original_mask, image, mask):
    height, width = mask.shape
    x = np.arange(width, dtype=np.float32)[None, :]
    y = np.arange(height, dtype=np.float32)[:, None]
    original_skin = skin_pixels(original)
    source_skin = skin_pixels(image)
    start = round(height * .29)
    stop = round(height * .583)
    blend = feather((y - start) / 18) * feather((stop - y) / 18)
    region = np.zeros(mask.shape, dtype=bool)
    map_x = np.broadcast_to(x, mask.shape).copy()
    map_y = np.broadcast_to(y, mask.shape)

    # Fit the skin at each exposed arm to the original silhouette. Nearby cloth
    # and any garment that extends beyond the original pose retain their shape.
    for direction in (1, -1):
        shift = np.zeros(height, dtype=np.float32)
        contour = np.zeros(height, dtype=np.float32)
        for row in range(start, stop):
            edges = np.flatnonzero(original_mask[row] > 128)
            edge = int(edges[0 if direction == 1 else -1])
            contour[row] = edge
            inward = direction * (x[0] - edge)
            region[row] |= (inward >= -4) & (inward <= 25)
            if not original_skin[row, edge + direction * 5]:
                continue
            for delta in (0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5):
                candidate = edge + delta
                if (mask[row, candidate] > 128 >= mask[row, candidate - direction]
                        and source_skin[row, candidate + direction * 5]):
                    shift[row] = delta
                    break
        shift = cv2.GaussianBlur(shift[:, None], (1, 15), 3)
        falloff = feather((31 - np.abs(x - contour[:, None])) / 19)
        map_x += shift * blend * falloff

    image = cv2.remap(image, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    mask = cv2.remap(mask, map_x, map_y, cv2.INTER_LINEAR)
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB).astype(np.float32)
    reference = cv2.cvtColor(original, cv2.COLOR_BGR2LAB).astype(np.float32)
    delta = reference - lab
    eligible = region & original_skin & skin_pixels(image) & (np.abs(delta[:, :, 1:]).max(axis=2) < 23)
    samples = (eligible & (original_mask > 235) & (mask > 235)).astype(np.float32)
    support = cv2.GaussianBlur(samples, (0, 0), 5)
    correction = cv2.GaussianBlur(delta * samples[:, :, None], (0, 0), 5)
    correction /= np.maximum(support[:, :, None], .12)
    # Keep fabric, cuffs and the original lighting detail out of the grade.
    strength = cv2.GaussianBlur(eligible.astype(np.float32), (3, 3), .6) * blend
    corrected = np.clip(lab + np.clip(correction, -32, 32) * strength[:, :, None], 0, 255)
    corrected_image = cv2.cvtColor(np.rint(corrected).astype(np.uint8), cv2.COLOR_LAB2BGR)
    image[strength > 0] = corrected_image[strength > 0]
    return image, mask


def trim_base_feet(rgba, join, hem=None):
    height, width = rgba.shape[:2]
    alpha = rgba[:, :, 3]
    rows = np.arange(height) / height
    fade = feather((join - rows) / .022)[:, None]
    if hem is not None:
        # The ankle fade applies to exposed skin. Fabric can hang well past it.
        start = int(hem.min()) - 22
        stop = min(height, int(hem.max()) + 12)
        photo = np.ascontiguousarray(rgba[start:stop, :, :3])
        foreground = alpha[start:stop]
        distance = hem - np.arange(start, stop)[:, None]
        seed = np.where(distance >= 0, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
        seed[(distance > 8) & (foreground > 235)] = cv2.GC_FGD
        seed[(distance < -6) | (foreground < 20)] = cv2.GC_BGD

        if np.any(seed == cv2.GC_FGD):
            cv2.grabCut(photo, seed, None, None, None, 2, cv2.GC_INIT_WITH_MASK)
            garment = np.isin(seed, [cv2.GC_FGD, cv2.GC_PR_FGD]).astype(np.float32)
            fade = np.broadcast_to(fade, (height, width)).copy()
            fade[:start] = 1
            garment = cv2.GaussianBlur(garment, (3, 3), .6)
            fade[start:stop] = np.maximum(fade[start:stop], garment)

    alpha[:] = np.rint(alpha * fade).astype(np.uint8)


def hem_boundary(guide, item):
    x = np.arange(WIDTH)
    category, _, number = item.partition("-")
    if category == "pants" and int(number) <= len(guide["pants"]):
        left, right = guide["pants"][int(number) - 1]
        return np.where(x < guide["legSplit"], left, right)
    if item in guide["skirts"]:
        points, rows = zip(*guide["skirts"][item])
        return np.interp(x, points, rows)
    return None


def trim_above_ankles(rgba, join):
    rows = np.arange(rgba.shape[0]) / rgba.shape[0]
    blend = feather((rows - (join - .042)) / .02)
    rgba[:, :, 3] = np.rint(rgba[:, :, 3] * blend[:, None]).astype(np.uint8)


def prepare(masks):
    joins = {}
    waist_columns = {shape: list(range(left, right + 1, 3)) for shape, (left, right) in WAIST_SPANS.items()}
    guides = json.loads((SOURCE / "waist-guides.json").read_text(encoding="utf-8"))
    hems = json.loads((SOURCE / "hem-guides.json").read_text(encoding="utf-8"))
    for shape, guide in guides.items():
        original = read_image(ORIGINALS / f"{shape}.jpg")
        height = round(WIDTH * original.shape[0] / original.shape[1])
        size = (WIDTH, height)
        original = cv2.resize(original, size, interpolation=cv2.INTER_AREA)
        original_mask_path = ROOT / "public/wardrobe/studio-masks" / f"{shape}.webp"
        original_mask = cv2.resize(read_image(original_mask_path, cv2.IMREAD_UNCHANGED)[:, :, 3], size)
        out = OUTPUT / shape
        out.mkdir(parents=True, exist_ok=True)
        joins[shape] = {}
        base = cutout(original, original_mask)
        trim_base_feet(base, SHOE_JOINS[shape])
        save_cutout(out / "base.webp", base)

        for source in sorted((SOURCE / shape).glob("*.webp")):
            image = cv2.resize(read_image(source), size, interpolation=cv2.INTER_AREA)
            mask = read_image(masks / shape / (source.stem + ".png"), cv2.IMREAD_GRAYSCALE)
            mask = cv2.resize(mask, size, interpolation=cv2.INTER_AREA)
            transform = alignment(original, image, HEAD_Y[shape])
            image = cv2.warpAffine(image, transform, size, borderMode=cv2.BORDER_REPLICATE)
            mask = cv2.warpAffine(mask, transform, size)
            category, _, number = source.stem.partition("-")
            if category in ("shirt", "pants", "skirt") and source.stem not in LONG_SLEEVES:
                image, mask = fit_arms(original, original_mask, image, mask)
            rgba = cutout(image, mask)
            if category == "shirt":
                joins[shape][source.stem] = fabric_edge(image, guide["shirts"][int(number) - 1], waist_columns[shape])
            elif category in ("pants", "skirt"):
                center = guide["pants" if category == "pants" else "skirts"][int(number) - 1]
                joins[shape][source.stem] = fabric_edge(
                    image, [center - 6, center - 2, center, center - 2, center - 6], waist_columns[shape],
                )
                trim_base_feet(rgba, SHOE_JOINS[shape], hem_boundary(hems[shape], source.stem))
            else:
                trim_above_ankles(rgba, SHOE_JOINS[shape])
            save_cutout(out / source.name, rgba)

        print(f"{shape}: {len(list(out.glob('*.webp')))} cutouts")

    metadata = {"x": waist_columns, "poses": joins, "ties": {shape: guide["ties"] for shape, guide in guides.items()}}
    (OUTPUT / "seams.json").write_text(json.dumps(metadata, separators=(",", ":")) + "\n", encoding="utf-8")


def save_cutout(path, rgba):
    rgba[rgba[:, :, 3] == 0, :3] = 0
    if not cv2.imwrite(str(path), rgba, [cv2.IMWRITE_WEBP_QUALITY, 90]):
        raise ValueError(f"Could not save {path.name}")


def crop_alpha(rgba):
    y, x = np.where(rgba[:, :, 3] > 24)
    return rgba[y.min():y.max() + 1, x.min():x.max() + 1].copy()


def prepare_accessories():
    output = OUTPUT / "accessories"
    output.mkdir(parents=True, exist_ok=True)
    # The eyewear source for the preview is already frontal and has its own alpha.
    glasses = read_image(SOURCE / "glasses-front.webp", cv2.IMREAD_UNCHANGED)
    save_cutout(output / "accessory-1.webp", crop_alpha(glasses))

    for number in (2, 3, 4, 5):
        item = f"accessory-{number}"
        mask = read_image(ROOT / "public/wardrobe/studio-masks" / f"{item}.webp", cv2.IMREAD_UNCHANGED)[:, :, 3]
        image = read_image(ORIGINALS / f"acessories-{number}.jpg")
        image = cv2.resize(image, (mask.shape[1], mask.shape[0]), interpolation=cv2.INTER_AREA)
        rgba = cutout(image, mask)

        if number == 4:
            # Give each original earring an equal space in the sprite.
            split = rgba.shape[1] // 2
            pair = [crop_alpha(rgba[:, :split]), crop_alpha(rgba[:, split:])]
            width = max(piece.shape[1] for piece in pair)
            height = max(piece.shape[0] for piece in pair)
            rgba = np.zeros((height, width * 2, 4), dtype=np.uint8)
            for side, piece in enumerate(pair):
                x = side * width + (width - piece.shape[1]) // 2
                rgba[:piece.shape[0], x:x + piece.shape[1]] = piece
        elif number == 5:
            # The rest of the beaded band wraps around the back of the wrist.
            height = rgba.shape[0]
            rgba = crop_alpha(rgba[round(height * .328):round(height * .680)])
        else:
            rgba = crop_alpha(rgba)
        save_cutout(output / f"{item}.webp", rgba)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("masks", type=Path)
    prepare(parser.parse_args().masks)
    prepare_accessories()
