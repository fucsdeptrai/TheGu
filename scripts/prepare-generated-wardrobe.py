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
SHOE_JOINS = {"shape-1": .880, "shape-2": .890, "shape-3": .860, "shape-4": .886}
WIDTH = 480
GUIDE_X = [192, 216, 240, 264, 288]
WAIST_SPANS = {"shape-1": (183, 303), "shape-2": (177, 297), "shape-3": (180, 300), "shape-4": (180, 312)}
LONG_SLEEVES = {"shirt-3", "shirt-4", "shirt-6", "shirt-7", "shirt-9"}
# Inner forearm edges in the aligned pose: (row, left arm right edge, right arm left edge).
# Stop at the wrists, where the fingers and thighs meet in the reference photo.
FOREARM_EDGES = {
    "shape-1": [(210, 191, 294), (250, 190, 294), (290, 178, 300), (330, 169, 305), (374, 170, 303)],
    "shape-2": [(208, 184, 291), (250, 174, 295), (290, 165, 299), (330, 158, 299), (368, 154, 293)],
    "shape-3": [(208, 190, 281), (250, 187, 282), (290, 183, 286), (330, 176, 296), (382, 172, 298)],
    "shape-4": [(207, 187, 299), (255, 182, 304), (302, 179, 308), (350, 170, 319), (408, 168, 324)],
}
# Dáng 3 is narrow through the hips. Each fit gives the width reduction at
# the hem and the row where the fabric ends in the 480px-wide cutout.
SHAPE_3_BOTTOM_FITS = {
    "pants-1": (.10, 646),
    "pants-2": (.068, 646),
    "pants-3": (.08, 637),
    "pants-4": (.08, 640),
    "pants-5": (.10, 632),
    "pants-6": (.055, 645),
    "pants-7": (.068, 641),
    "pants-8": (.09, 648),
    "pants-9": (.06, 423),
    "pants-10": (.135, 518),
    "skirt-1": (.13, 449),
    "skirt-2": (.07, 415),
    "skirt-3": (.065, 424),
    "skirt-4": (.09, 427),
    "skirt-5": (.09, 433),
    "skirt-6": (.09, 491),
    "skirt-7": (.11, 646),
    "skirt-8": (.11, 640),
}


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


def edge_below_blue_top(image, edge, seam_x):
    # Cover the few mixed pixels where the original blue tank meets the waistband.
    offsets = np.arange(-2, 7)
    rows = np.rint(edge).astype(int)[:, None] + offsets
    columns = np.array(seam_x)[:, None] + np.arange(-1, 2)
    blue, green, red = image[rows[:, :, None], columns[:, None, :]].astype(np.int16).transpose(3, 0, 1, 2)
    blue_edge = ((blue - red > 24) & (blue - green > 12)).any(axis=2)
    last_blue = np.where(blue_edge, rows, 0).max(axis=1)
    return np.maximum(edge, last_blue + 1).tolist()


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


def clear_navy_arm_gaps(image, mask):
    # In Dáng 3 the narrow gaps beside the navy shirt retain the studio
    # backdrop. Compare those pixels to the backdrop just beyond each arm.
    gap_guides = [
        ([(232, 189), (270, 191), (305, 185), (331, 180), (336, 179)], 144),
        ([(244, 281), (265, 280), (283, 282), (301, 289)], 338),
    ]
    x = np.arange(mask.shape[1])
    for guide, sample_x in gap_guides:
        rows, centers = zip(*guide)
        y = np.arange(rows[0], rows[-1] + 1)
        center = np.interp(y, rows, centers)
        backdrop = np.median(image[y, sample_x - 2:sample_x + 3], axis=1)
        distance = np.linalg.norm(image[y] - backdrop[:, None], axis=2)
        gap = np.abs(x - center[:, None]) <= 6
        limit = np.where(gap, feather((distance - 15) / 33) * 255, 255)
        mask[y] = np.minimum(mask[y], np.rint(limit)).astype(np.uint8)


def skin_pixels(image):
    blue, green, red = image.astype(np.int16).transpose(2, 0, 1)
    return (red - green > 7) & (red - blue > 15)


def fit_arms(original, original_mask, image, mask, arm_edges=None):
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
    arm_weight = 1
    if arm_edges is not None:
        rows, left, right = zip(*arm_edges)
        left = np.interp(y, rows, left)
        right = np.interp(y, rows, right)
        arm_weight = feather(np.maximum(left - x, x - right) / 5) * feather((rows[-1] - y) / 12)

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
        map_x += shift * blend * falloff * arm_weight

    image = cv2.remap(image, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    mask = cv2.remap(mask, map_x, map_y, cv2.INTER_LINEAR)
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB).astype(np.float32)
    reference = cv2.cvtColor(original, cv2.COLOR_BGR2LAB).astype(np.float32)
    delta = reference - lab
    eligible = region & (arm_weight > 0) & original_skin & skin_pixels(image) & (np.abs(delta[:, :, 1:]).max(axis=2) < 23)
    samples = (eligible & (original_mask > 235) & (mask > 235)).astype(np.float32)
    support = cv2.GaussianBlur(samples, (0, 0), 5)
    correction = cv2.GaussianBlur(delta * samples[:, :, None], (0, 0), 5)
    correction /= np.maximum(support[:, :, None], .12)
    # Keep fabric, cuffs and the original lighting detail out of the grade.
    strength = cv2.GaussianBlur(eligible.astype(np.float32), (3, 3), .6) * blend * arm_weight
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


def fit_shape_3_bottom(rgba, item, waist):
    reduction, hem = SHAPE_3_BOTTOM_FITS[item]
    height, width = rgba.shape[:2]
    y, x = np.mgrid[:height, :width].astype(np.float32)
    # Ease out of the waistband and back into the legs below the hem.
    hips = .032 * feather((y - waist - 3) / 52)
    drape_end = min(hem - 10, 475)
    drape = (reduction - .032) * feather((y - 354) / (drape_end - 354))
    narrowing = (hips + drape) * feather((hem + 22 - y) / 22)
    # The sleeves from a top can overlap these hands. Keep the hands in
    # their original positions so the two layers still line up.
    hand_distance = np.minimum(np.abs(x - 174), np.abs(x - 304))
    hands = feather((29 - hand_distance) / 14) * feather((445 - y) / 40)
    narrowing *= 1 - hands
    # Hold the center of the garment and the gap between the legs in place.
    distance = x - 237
    map_x = x + distance * feather((np.abs(distance) - 16) / 38) * narrowing / (1 - narrowing)
    return cv2.remap(rgba, map_x, y, cv2.INTER_LINEAR)


def trim_above_ankles(rgba, join):
    rows = np.arange(rgba.shape[0]) / rgba.shape[0]
    blend = feather((rows - (join - .042)) / .02)
    rgba[:, :, 3] = np.rint(rgba[:, :, 3] * blend[:, None]).astype(np.uint8)


def ankle_spans(mask, row):
    opaque = np.median(mask[row - 2:row + 3], axis=0) > 170
    edges = np.flatnonzero(np.diff(opaque, prepend=False, append=False))
    return [(left, right) for left, right in zip(edges[::2], edges[1::2]) if right - left >= 10]


def spread_shape_1_stance(rgba, center=247):
    y, x = np.mgrid[:rgba.shape[0], :rgba.shape[1]].astype(np.float32)
    # Spread both feet and calves together below the knees.
    offset = 9 * np.clip((x - center) / 12, -1, 1) * feather((y - 430) / 200)
    return cv2.remap(rgba, x - offset, y, cv2.INTER_LINEAR)


def fit_shape_2_trouser_legs(rgba, hem, original_mask):
    row = int(hem.min()) - 27
    reference = ankle_spans(original_mask, 626)
    legs = ankle_spans(rgba[:, :, 3], row)
    if len(reference) != 2 or len(legs) != 2:
        return rgba

    y, x = np.mgrid[:rgba.shape[0], :rgba.shape[1]].astype(np.float32)
    left, right = np.asarray(reference).mean(axis=1) - np.asarray(legs).mean(axis=1)
    left, right = np.clip([left, right], -28, 28)
    split = (legs[0][1] + legs[1][0] + left + right) / 2
    offset = left + (right - left) * feather((x - split + 19) / 38)
    offset *= feather((y - 455) / (row - 455))
    return cv2.remap(rgba, (x - offset).astype(np.float32), y, cv2.INTER_LINEAR)


def fit_ankles(original, original_mask, image, mask, join):
    height, width = mask.shape
    seam = round(join * height)
    sample = seam - round(.025 * height)
    reference = ankle_spans(original_mask, sample)
    generated = ankle_spans(mask, sample)
    if len(reference) != 2 or len(generated) != 2:
        return image, mask

    x, y = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(height, dtype=np.float32))
    map_x = x.copy()
    correction = np.zeros_like(image, dtype=np.float32)
    blend = feather((seam - y) / 12)
    for (left, right), (source_left, source_right) in zip(reference, generated):
        center = (left + right) / 2
        fitted_x = source_left + (x - left) * (source_right - source_left) / (right - left)
        # Match the original shin through the join, with the actual footwear below it.
        weight = blend * feather((22 - np.abs(x - center)) / 5)
        map_x += np.clip(fitted_x - x, -6, 6) * weight
        ref_color = np.median(original[sample - 3:sample + 4, left + 3:right - 3], axis=(0, 1))
        src_color = np.median(image[sample - 3:sample + 4, source_left + 3:source_right - 3], axis=(0, 1))
        correction += weight[:, :, None] * np.clip(ref_color - src_color, -24, 24)

    image = cv2.remap(image, map_x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    mask = cv2.remap(mask, map_x, y, cv2.INTER_LINEAR)
    skin = skin_pixels(image) & (mask > 180)
    image[skin] = np.rint(np.clip(image[skin] + correction[skin], 0, 255)).astype(np.uint8)
    return image, mask


def add_contact_shadows(rgba):
    alpha = rgba[:, :, 3].astype(np.float32) / 255
    _, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > .72).astype(np.uint8))
    y, x = np.ogrid[:alpha.shape[0], :alpha.shape[1]]
    shadow = np.zeros_like(alpha)
    for index, (left, top, width, height, area) in enumerate(stats[1:], start=1):
        if area < 150:
            continue
        floor_y = top + height - 1
        _, sole_x = np.nonzero(labels[floor_y - 6:floor_y + 1, left:left + width] == index)
        inner, outer = np.percentile(sole_x + left, [8, 92])
        center = (inner + outer) / 2
        radius = max((outer - inner) / 2, 6)
        contact = .33 * np.exp(-.5 * (((x - center) / (.68 * radius)) ** 2 + ((y - floor_y) / 2.2) ** 2))
        ambient = .16 * np.exp(-.5 * (((x - center) / (1.18 * radius)) ** 2 + ((y - floor_y - 1) / 4.0) ** 2))
        shadow = np.maximum(shadow, contact + ambient)

    behind = shadow * (1 - alpha)
    combined = alpha + behind
    shadow_bgr = np.array([23, 27, 35])
    color = alpha[:, :, None] * rgba[:, :, :3] + behind[:, :, None] * shadow_bgr
    rgba[:, :, :3] = np.rint(color / np.maximum(combined[:, :, None], 1e-6)).astype(np.uint8)
    rgba[:, :, 3] = np.rint(combined * 255).astype(np.uint8)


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
        if shape == "shape-1":
            base = spread_shape_1_stance(base)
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
                arm_edges = FOREARM_EDGES[shape] if category in ("pants", "skirt") else None
                image, mask = fit_arms(original, original_mask, image, mask, arm_edges)
            elif category not in ("shirt", "pants", "skirt"):
                image, mask = fit_ankles(original, original_mask, image, mask, SHOE_JOINS[shape])
            if shape == "shape-3" and source.stem == "shirt-10":
                clear_navy_arm_gaps(image, mask)
            rgba = cutout(image, mask)
            if category == "shirt":
                joins[shape][source.stem] = fabric_edge(image, guide["shirts"][int(number) - 1], waist_columns[shape])
            elif category in ("pants", "skirt"):
                waistband = guide["pants" if category == "pants" else "skirts"][int(number) - 1]
                if isinstance(waistband, int):
                    waistband = [waistband + offset for offset in (-6, -2, 0, -2, -6)]
                edge = fabric_edge(image, waistband, waist_columns[shape])
                if shape == "shape-4":
                    edge = edge_below_blue_top(image, edge, waist_columns[shape])
                joins[shape][source.stem] = edge
                hem = hem_boundary(hems[shape], source.stem)
                trim_base_feet(rgba, SHOE_JOINS[shape], hem)
                if shape == "shape-1":
                    rgba = spread_shape_1_stance(rgba)
                if shape == "shape-2" and category == "pants" and hem is not None:
                    rgba = fit_shape_2_trouser_legs(rgba, hem, original_mask)
                if shape == "shape-3" and source.stem in SHAPE_3_BOTTOM_FITS:
                    rgba = fit_shape_3_bottom(rgba, source.stem, max(edge))
            else:
                trim_above_ankles(rgba, SHOE_JOINS[shape])
                if shape == "shape-1":
                    rgba = spread_shape_1_stance(rgba, 240 if source.stem == "uyen-moc" else 247)
                add_contact_shadows(rgba)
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
