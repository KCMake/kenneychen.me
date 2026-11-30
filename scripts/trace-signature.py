#!/usr/bin/env python3
"""
Step 1 of the signature pipeline (spec section 7).

    python3 scripts/trace-signature.py scripts/.cache/signature-trace.json

Traces src/assets/signature-source.png into one outline set per letter of the
name, and lays the name out in EB Garamond (weight 400) as the typeset target.
Writes:
  - the JSON given on the command line (input to scripts/build-signature.ts)
  - scripts/.cache/signature-letters.png   debug image, one tint per letter
  - scripts/.cache/signature-masks.npz     per-letter ink masks (for suggest-strokes.py)

Needs: numpy, scipy, scikit-image, pillow, fonttools (brotli only for woff2).

Re-tuning for a new signature: the ink is skeletonized and cut into branches at
junctions; LETTER_SEEDS puts each branch on a letter by naming points that lie
on it (in crop px, after upscaling). Every ink pixel then joins the letter of
its nearest assigned skeleton pixel. Run with --branches to get a numbered
branch map (scripts/.cache/signature-branches.png) and adjust the seeds.
"""

import json
import math
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import splev, splprep
from skimage.measure import find_contours
from skimage.morphology import skeletonize

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "src/assets/signature-source.png"
CACHE = ROOT / "scripts/.cache"
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/ebgaramond/EBGaramond%5Bwght%5D.ttf"
FONT_PATH = CACHE / "EBGaramond-wght.ttf"

NAME = "Kenney Chen"
LETTERS = [c for c in NAME if c != " "]  # "KenneyChen"
MIN_INK_WIDTH = 1400  # px; smaller scans are upscaled before tracing
LETTER_SPACING = -55  # font units: CSS letter-spacing -0.055em at 1000 upem

# One list of on-stroke points per letter, in order (crop px at the traced scale).
LETTER_SEEDS = [
    ("K", [[198, 167], [412, 41], [200, 248], [20, 442], [143, 368], [237, 286], [321, 216], [406, 170], [411, 161], [417, 169], [338, 228], [533, 84]]),
    ("e", [[261, 285], [348, 288], [389, 332]]),
    ("n", [[455, 295], [481, 316]]),
    ("n", [[517, 285], [550, 259], [547, 275], [544, 291], [569, 288]]),
    ("e", [[589, 294], [620, 289], [708, 309]]),
    ("y", [[765, 289], [784, 306], [833, 296], [784, 334], [747, 361], [757, 361], [763, 358], [753, 370], [680, 405]]),
    ("C", [[853, 323], [1103, 164], [895, 333], [852, 387], [958, 328]]),
    ("h", [[1070, 271], [1058, 295], [1038, 324], [1091, 301]]),
    ("e", [[1150, 292], [1174, 285], [1162, 308], [1193, 295]]),
    ("n", [[1222, 285], [1218, 299], [1255, 305], [1323, 297], [1475, 294]]),
]

TINTS = [(220, 50, 47), (38, 139, 210), (133, 153, 0), (211, 54, 130), (42, 161, 152),
         (203, 75, 22), (108, 113, 196), (181, 137, 0), (88, 110, 117), (220, 120, 180)]


# ---------------------------------------------------------------- handwriting

def load_ink():
    """Grayscale source on white, upscaled so the ink is at least MIN_INK_WIDTH wide."""
    image = Image.open(SOURCE)
    if image.mode in ("RGBA", "LA", "P"):
        rgba = image.convert("RGBA")
        white = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        white.alpha_composite(rgba)
        image = white
    gray = image.convert("L")
    raw = np.array(gray) < 128
    ys, xs = np.where(raw)
    ink_width = xs.max() - xs.min() + 1
    scale = max(1, math.ceil(MIN_INK_WIDTH / ink_width))
    if scale > 1:
        gray = gray.resize((gray.width * scale, gray.height * scale), Image.BICUBIC)
    arr = np.array(gray)
    ink = arr < 128
    ys, xs = np.where(ink)
    x0, y0 = max(xs.min() - 6, 0), max(ys.min() - 6, 0)
    x1, y1 = min(xs.max() + 7, arr.shape[1]), min(ys.max() + 7, arr.shape[0])
    return ink[y0:y1, x0:x1], scale


def branch_labels(ink):
    skeleton = skeletonize(ink)
    kernel = np.ones((3, 3))
    kernel[1, 1] = 0
    neighbours = ndi.convolve(skeleton.astype(int), kernel, mode="constant") * skeleton
    junctions = ndi.binary_dilation((neighbours >= 3) & skeleton, iterations=2) & skeleton
    labels, count = ndi.label(skeleton & ~junctions, structure=np.ones((3, 3)))
    return labels, count


def letter_masks(ink):
    labels, _ = branch_labels(ink)
    branch_pixels = np.argwhere(labels > 0)  # (row, col)
    owner = np.zeros(ink.shape, dtype=np.int32)  # letter index + 1 on assigned skeleton pixels
    for index, (_, seeds) in enumerate(LETTER_SEEDS):
        for x, y in seeds:
            d = (branch_pixels[:, 0] - y) ** 2 + (branch_pixels[:, 1] - x) ** 2
            r, c = branch_pixels[np.argmin(d)]
            owner[labels == labels[r, c]] = index + 1
    # Every ink pixel joins the letter of its nearest assigned skeleton pixel.
    _, (ri, ci) = ndi.distance_transform_edt(owner == 0, return_indices=True)
    nearest = owner[ri, ci]
    return [(nearest == i + 1) & ink for i in range(len(LETTER_SEEDS))]


def signed_area(ring):
    x, y = ring[:, 0], ring[:, 1]
    return 0.5 * float(np.dot(x, np.roll(y, -1)) - np.dot(np.roll(x, -1), y))


def smooth_ring(ring):
    """Periodic spline through the contour, resampled about every 3 px (min 16 points)."""
    ring = ring[:-1] if np.allclose(ring[0], ring[-1]) else ring
    keep = np.r_[True, np.any(np.diff(ring, axis=0) != 0, axis=1)]
    ring = ring[keep]
    n = len(ring)
    tck, _ = splprep([ring[:, 0], ring[:, 1]], s=1.7 * n, per=1)
    fine = np.array(splev(np.linspace(0, 1, n * 8, endpoint=False), tck)).T
    length = float(np.sum(np.hypot(*np.diff(np.vstack([fine, fine[:1]]), axis=0).T)))
    count = max(16, round(length / 3))
    return np.array(splev(np.linspace(0, 1, count, endpoint=False), tck)).T


def classify(rings):
    if not rings:
        return {"outer": [], "holes": []}
    rings = sorted(rings, key=lambda r: -abs(signed_area(r)))
    sign = math.copysign(1, signed_area(rings[0]))
    outer = [r for r in rings if math.copysign(1, signed_area(r)) == sign]
    holes = [r for r in rings if math.copysign(1, signed_area(r)) != sign]
    return {"outer": outer, "holes": holes}


def trace_letter(mask):
    blurred = ndi.gaussian_filter(mask.astype(float), 1.1)
    padded = np.pad(blurred, 2)
    rings = []
    for contour in find_contours(padded, 0.42):
        ring = contour[:, ::-1] - 2  # (row, col) -> (x, y), undo padding
        if len(ring) < 12 or abs(signed_area(ring)) < 5:
            continue
        rings.append(smooth_ring(ring))
    return classify(rings)


# ---------------------------------------------------------------- typeset

def ensure_font():
    if not FONT_PATH.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        print(f"Downloading EB Garamond from {FONT_URL}")
        urllib.request.urlretrieve(FONT_URL, FONT_PATH)
    return FONT_PATH


def pair_kerning(font):
    """{(left, right): xAdvance} from the GPOS 'kern' feature (pair adjustment, formats 1 and 2)."""
    gpos = font["GPOS"].table
    lookup_indices = set()
    for record in gpos.FeatureList.FeatureRecord:
        if record.FeatureTag == "kern":
            lookup_indices.update(record.Feature.LookupListIndex)

    def subtables(lookup):
        for sub in lookup.SubTable:
            if lookup.LookupType == 9:
                yield sub.ExtSubTable.LookupType, sub.ExtSubTable
            else:
                yield lookup.LookupType, sub

    def value(record):
        return getattr(record, "XAdvance", 0) or 0 if record is not None else 0

    def kern(left, right):
        for index in sorted(lookup_indices):
            for kind, sub in subtables(gpos.LookupList.Lookup[index]):
                if kind != 2 or left not in sub.Coverage.glyphs:
                    continue
                if sub.Format == 1:
                    pair_set = sub.PairSet[sub.Coverage.glyphs.index(left)]
                    for pair in pair_set.PairValueRecord:
                        if pair.SecondGlyph == right:
                            return value(pair.Value1)
                elif sub.Format == 2:
                    c1 = sub.ClassDef1.classDefs.get(left, 0)
                    c2 = sub.ClassDef2.classDefs.get(right, 0)
                    return value(sub.Class1Record[c1].Class2Record[c2].Value1)
        return 0

    return kern


class FlattenPen:
    """Collects closed rings, flattening curves to points about every 8 font units."""

    def __init__(self, glyph_set, dx):
        from fontTools.pens.basePen import BasePen

        outer = self

        class Pen(BasePen):
            def _moveTo(self, p):
                outer.current = [(p[0] + dx, p[1])]

            def _lineTo(self, p):
                start = outer.current[-1]
                outer._segment(lambda t: (start[0] + (p[0] + dx - start[0]) * t, start[1] + (p[1] - start[1]) * t))

            def _curveToOne(self, p1, p2, p3):
                s = outer.current[-1]
                c1, c2, e = (p1[0] + dx, p1[1]), (p2[0] + dx, p2[1]), (p3[0] + dx, p3[1])
                outer._segment(lambda t: tuple(
                    (1 - t) ** 3 * s[i] + 3 * (1 - t) ** 2 * t * c1[i] + 3 * (1 - t) * t * t * c2[i] + t ** 3 * e[i]
                    for i in range(2)))

            def _qCurveToOne(self, p1, p2):
                s = outer.current[-1]
                c, e = (p1[0] + dx, p1[1]), (p2[0] + dx, p2[1])
                outer._segment(lambda t: tuple(
                    (1 - t) ** 2 * s[i] + 2 * (1 - t) * t * c[i] + t * t * e[i] for i in range(2)))

            def _closePath(self):
                outer._close()

            def _endPath(self):
                outer._close()

        self.pen = Pen(glyph_set)
        self.rings = []
        self.current = []

    def _segment(self, at):
        coarse = [at(i / 16) for i in range(17)]
        length = sum(math.dist(a, b) for a, b in zip(coarse, coarse[1:]))
        steps = max(1, math.ceil(length / 8))
        self.current.extend(at(i / steps) for i in range(1, steps + 1))

    def _close(self):
        ring = self.current
        if len(ring) > 2 and math.dist(ring[0], ring[-1]) < 1e-6:
            ring = ring[:-1]
        if len(ring) > 2:
            self.rings.append(np.array([(x, -y) for x, y in ring]))  # flip y: y down
        self.current = []


def typeset():
    from fontTools.ttLib import TTFont

    font = TTFont(ensure_font())
    glyph_set = font.getGlyphSet(location={"wght": 400})
    cmap = font.getBestCmap()
    kern = pair_kerning(font)
    names = [cmap[ord(c)] for c in NAME]
    x = 0.0
    letters = []
    for i, (char, glyph) in enumerate(zip(NAME, names)):
        if char != " ":
            pen = FlattenPen(glyph_set, x)
            glyph_set[glyph].draw(pen.pen)
            letters.append(pen.rings)
        advance = glyph_set[glyph].width
        if i + 1 < len(names):
            advance += kern(glyph, names[i + 1])
        x += advance + LETTER_SPACING
    hhea = font["hhea"]
    return letters, {"unitsPerEm": font["head"].unitsPerEm, "ascent": hhea.ascent, "descent": -hhea.descent}


# ---------------------------------------------------------------- main

def to_lists(rings):
    return [[[round(float(x), 3), round(float(y), 3)] for x, y in ring] for ring in rings]


def save_debug(masks, shape):
    canvas = np.full(shape + (3,), 255, dtype=np.uint8)
    for index, mask in enumerate(masks):
        canvas[mask] = TINTS[index % len(TINTS)]
    image = Image.fromarray(canvas)
    draw = ImageDraw.Draw(image)
    for index, mask in enumerate(masks):
        ys, xs = np.where(mask)
        if len(xs):
            draw.text((xs.min(), max(0, ys.min() - 12)), f"{index}:{LETTERS[index]}", fill=TINTS[index % len(TINTS)])
    image.save(CACHE / "signature-letters.png")


def save_branches(ink):
    labels, count = branch_labels(ink)
    image = Image.fromarray(np.where(ink, 200, 255).astype(np.uint8)).convert("RGB")
    draw = ImageDraw.Draw(image)
    for i in range(1, count + 1):
        ys, xs = np.where(labels == i)
        color = TINTS[i % len(TINTS)]
        for x, y in zip(xs, ys):
            draw.point((int(x), int(y)), fill=color)
        if len(xs) >= 4:
            draw.text((int(xs.mean()) + 3, int(ys.mean()) - 14), str(i), fill=color)
    image.save(CACHE / "signature-branches.png")


def main():
    if len(sys.argv) < 2:
        sys.exit("usage: trace-signature.py out.json [--branches]")
    out = Path(sys.argv[1])
    CACHE.mkdir(parents=True, exist_ok=True)
    ink, scale = load_ink()
    if "--branches" in sys.argv:
        save_branches(ink)
    height, width = ink.shape
    masks = letter_masks(ink)
    unassigned = int(ink.sum() - sum(int(m.sum()) for m in masks))
    if unassigned:
        print(f"warning: {unassigned} ink px not assigned to a letter")
    save_debug(masks, ink.shape)
    np.savez_compressed(CACHE / "signature-masks.npz", *masks)

    handwriting = [trace_letter(mask) for mask in masks]
    typeset_letters, metrics = typeset()
    points = np.vstack([ring for rings in typeset_letters for ring in rings])
    min_xy = points.min(axis=0)
    span = points.max(axis=0) - min_xy
    box = np.array([width, height], dtype=float)
    typeset_rings = [classify([(ring - min_xy) / span * box for ring in rings]) for rings in typeset_letters]

    data = {
        "width": width,
        "height": height,
        "scale": scale,
        "font": {**metrics, "inkBounds": [round(float(v), 3) for v in (*min_xy, *span)]},
        "letters": [
            {
                "name": name,
                "from": {k: to_lists(v) for k, v in hand.items()},
                "to": {k: to_lists(v) for k, v in typed.items()},
            }
            for name, hand, typed in zip(LETTERS, handwriting, typeset_rings)
        ],
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data))
    summary = ", ".join(f"{l['name']} {len(l['from']['outer'])}+{len(l['from']['holes'])}/{len(l['to']['outer'])}+{len(l['to']['holes'])}" for l in data["letters"])
    print(f"crop {width}x{height} (source upscaled x{scale}); rings hand/typeset: {summary}")
    print(f"inkBounds {data['font']['inkBounds']}  -> {out}")


if __name__ == "__main__":
    main()
