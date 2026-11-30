#!/usr/bin/env python3
"""
Drafts src/data/signature-strokes.ts: the "pen" strokes whose masks write each
handwritten letter during the intro (spec section 7, "Pen strokes").

    python3 scripts/suggest-strokes.py

Run after trace-signature.py (it reads scripts/.cache/signature-masks.npz).
For each letter: skeletonize its ink, take the longest centerline path, cover
the ink around it, repeat until the letter is covered. Strokes follow on from
where the pen last stopped. Each path is simplified and written as a smooth
chain of cubic Beziers in crop px (before sourceXScale). Widths come from the
ink thickness along the stroke; durations are proportional to length and scaled
so the writing takes about 1 s, as on the original.

The output is a draft to review on /dev/signature; edit by hand if a stroke
order looks wrong.
"""

import json
import math
from collections import deque
from pathlib import Path

import numpy as np
from scipy import ndimage as ndi
from skimage.morphology import skeletonize

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts/.cache"
OUT = ROOT / "src/data/signature-strokes.ts"
TARGET_TOTAL_DURATION = 2.41  # sum of durations; writing time = 0.8 x sum - 0.9 (about 1.03 s)
MAIN_REGION_PX = 400  # uncovered ink regions at least this big get a stroke of their own
# Where a letter's first stroke should begin, when the pen isn't simply moving on (x, y crop px).
START_HINTS = {6: (1261, 23)}  # the C starts at its top
NEIGHBOURS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def bfs(skeleton, start):
    """Distances and parents over 8-connected skeleton pixels."""
    dist = {start: 0.0}
    parent = {start: None}
    queue = deque([start])
    h, w = skeleton.shape
    while queue:
        r, c = queue.popleft()
        for dr, dc in NEIGHBOURS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < h and 0 <= nc < w and skeleton[nr, nc] and (nr, nc) not in dist:
                dist[(nr, nc)] = dist[(r, c)] + math.hypot(dr, dc)
                parent[(nr, nc)] = (r, c)
                queue.append((nr, nc))
    return dist, parent


def longest_path(skeleton, seed):
    dist, _ = bfs(skeleton, seed)
    far = max(dist, key=dist.get)
    dist, parent = bfs(skeleton, far)
    end = max(dist, key=dist.get)
    path = []
    node = end
    while node is not None:
        path.append(node)
        node = parent[node]
    return np.array([(c, r) for r, c in path], dtype=float)  # (x, y)


def rdp(points, epsilon):
    if len(points) < 3:
        return points
    start, end = points[0], points[-1]
    seg = end - start
    length = np.hypot(*seg)
    if length == 0:
        d = np.hypot(*(points - start).T)
    else:
        d = np.abs(seg[0] * (points[:, 1] - start[1]) - seg[1] * (points[:, 0] - start[0])) / length
    i = int(np.argmax(d))
    if d[i] > epsilon:
        left = rdp(points[: i + 1], epsilon)
        right = rdp(points[i:], epsilon)
        return np.vstack([left[:-1], right])
    return np.vstack([start, end])


def cubic_chain(points):
    """Catmull-Rom through the points, as cubic Bezier segments."""
    p = [points[0]] + list(points) + [points[-1]]
    d = f"M{points[0][0]:.1f} {points[0][1]:.1f}"
    for i in range(1, len(p) - 2):
        c1 = p[i] + (p[i + 1] - p[i - 1]) / 6
        c2 = p[i + 1] - (p[i + 2] - p[i]) / 6
        d += f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p[i + 1][0]:.1f} {p[i + 1][1]:.1f}"
    return d


def sample_chain(points, step=1.0):
    """Dense points along the Catmull-Rom chain that cubic_chain writes."""
    p = [points[0]] + list(points) + [points[-1]]
    out = [points[0]]
    for i in range(1, len(p) - 2):
        a, b = p[i], p[i + 1]
        c1 = a + (p[i + 1] - p[i - 1]) / 6
        c2 = b - (p[i + 2] - a) / 6
        n = max(2, int(np.hypot(*(b - a)) / step) + 1)
        for t in np.linspace(0, 1, n)[1:]:
            out.append((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t * t * c2 + t ** 3 * b)
    return np.array(out)


def path_length(points):
    return float(np.sum(np.hypot(*np.diff(points, axis=0).T)))


def coverage_of(points, width, shape):
    curve = sample_chain(points)
    line = np.zeros(shape, dtype=bool)
    cols = np.clip(np.round(curve[:, 0]).astype(int), 0, shape[1] - 1)
    rows = np.clip(np.round(curve[:, 1]).astype(int), 0, shape[0] - 1)
    line[rows, cols] = True
    return ndi.distance_transform_edt(~line) <= width / 2 - 1


def main():
    masks = np.load(CACHE / "signature-masks.npz")
    masks = [masks[f"arr_{i}"] for i in range(len(masks.files))]
    strokes = []
    pen = None  # where the pen last stopped (x, y)
    for letter, mask in enumerate(masks):
        # The traced outline is a touch wider than the raw mask (blur + level .42).
        target = ndi.binary_dilation(mask, iterations=2)
        thickness = ndi.distance_transform_edt(target)
        uncovered = target.copy()
        letter_strokes = []  # {"points", "width", "length"}
        hint = START_HINTS.get(letter)

        # 1. Main strokes: longest centerline through what is still uncovered.
        while True:
            labels, count = ndi.label(uncovered, structure=np.ones((3, 3)))
            sizes = ndi.sum(uncovered, labels, range(1, count + 1))
            regions = [i + 1 for i, size in enumerate(sizes) if size >= MAIN_REGION_PX]
            if not regions:
                break
            coords = np.argwhere(np.isin(labels, regions))
            anchor = hint if (hint is not None and not letter_strokes) else pen
            if anchor is not None:
                seed_rc = coords[np.argmin((coords[:, 1] - anchor[0]) ** 2 + (coords[:, 0] - anchor[1]) ** 2)]
            else:
                seed_rc = coords[np.argmin(coords[:, 1])]
            region = labels == labels[tuple(seed_rc)]
            skeleton = skeletonize(region)
            sk = np.argwhere(skeleton)
            if len(sk) < 2:
                uncovered &= ~region
                continue
            start = tuple(sk[np.argmin((sk[:, 1] - seed_rc[1]) ** 2 + (sk[:, 0] - seed_rc[0]) ** 2)])
            path = longest_path(skeleton, start)
            # Pen direction: begin at the end nearer the anchor (leftmost for the very first stroke).
            if anchor is None:
                if path[-1][0] < path[0][0]:
                    path = path[::-1]
            elif np.hypot(*(path[-1] - anchor)) < np.hypot(*(path[0] - anchor)):
                path = path[::-1]
            half = max(thickness[int(y), int(x)] for x, y in path)
            width = float(np.clip(round(2 * half + 8), 22, 48))
            points = rdp(path, 2.5)
            reach = coverage_of(points, width, mask.shape)
            if not (uncovered & reach).any():
                uncovered &= ~region
                continue
            uncovered &= ~reach
            letter_strokes.append({"points": points, "width": width, "length": max(path_length(path), 6.0)})
            pen = path[-1]

        # 2. Crumbs at stroke tips and edges: extend or widen the nearest stroke.
        for _ in range(12):
            covered = np.zeros(mask.shape, dtype=bool)
            for st in letter_strokes:
                covered |= coverage_of(st["points"], st["width"], mask.shape)
            left = target & ~covered
            if not left.any():
                break
            labels, count = ndi.label(left, structure=np.ones((3, 3)))
            for i in range(1, count + 1):
                crumb = np.argwhere(labels == i)[:, ::-1].astype(float)  # (x, y)
                best = None
                for st in letter_strokes:
                    for end_index in (0, -1):
                        tip = st["points"][end_index]
                        d = np.hypot(*(crumb - tip).T).max()
                        if best is None or d < best[0]:
                            best = (d, st, end_index)
                d, st, end_index = best
                if d <= 40:
                    # Reach a little further past the tip, towards the crumb's far edge.
                    tip = st["points"][end_index]
                    far = crumb[np.argmax(np.hypot(*(crumb - tip).T))]
                    new_tip = tip + (far - tip) * max(0.0, 1 - (st["width"] / 2 - 2) / max(np.hypot(*(far - tip)), 1e-6))
                    if end_index == 0:
                        st["points"] = np.vstack([new_tip, st["points"]])
                    else:
                        st["points"] = np.vstack([st["points"], new_tip])
                elif st["width"] < 48:
                    st["width"] = min(48.0, st["width"] + 2)
                else:
                    # A spur off the middle of a stroke (a tick): the pen detours
                    # out to its tip and back, within the same stroke.
                    pts = st["points"]
                    k = int(np.argmin(np.hypot(*(pts - crumb.mean(axis=0)).T)))
                    far = crumb[np.argmax(np.hypot(*(crumb - pts[k]).T))]
                    tip = pts[k] + (far - pts[k]) * max(0.0, 1 - (st["width"] / 2 - 2) / max(np.hypot(*(far - pts[k])), 1e-6))
                    st["points"] = np.vstack([pts[: k + 1], tip, pts[k:]])
                    st["length"] += 2 * float(np.hypot(*(tip - pts[k])))
        strokes.extend({"letter": letter, "width": st["width"], "length": st["length"], "d": cubic_chain(st["points"])} for st in letter_strokes)

    # Durations proportional to length, within the spec's range, summing to the target.
    lengths = np.array([s["length"] for s in strokes])
    durations = lengths / lengths.sum() * TARGET_TOTAL_DURATION
    for _ in range(20):
        durations = np.clip(durations, 0.12, 0.38)
        free = (durations > 0.12) & (durations < 0.38)
        excess = TARGET_TOTAL_DURATION - durations.sum()
        if abs(excess) < 1e-4 or not free.any():
            break
        durations[free] += excess * lengths[free] / lengths[free].sum()
    for stroke, duration in zip(strokes, durations):
        stroke["duration"] = round(float(duration), 3)

    lines = [
        "// Pen strokes for the signature intro (spec section 7). Drafted by",
        "// scripts/suggest-strokes.py; review on /dev/signature and edit by hand.",
        "// d: cubic centerline in crop px (before sourceXScale). width: crop px. duration: s.",
        "export type PenStroke = {",
        "  letter: number;",
        "  width: number;",
        "  duration: number;",
        "  d: string;",
        "  clip?: number;",
        "};",
        "",
        "export const penStrokes: PenStroke[] = [",
    ]
    for s in strokes:
        lines.append(f'  {{ letter: {s["letter"]}, width: {int(s["width"])}, duration: {s["duration"]}, d: "{s["d"]}" }},')
    lines.append("];")
    OUT.write_text("\n".join(lines) + "\n")
    total = float(durations.sum())
    print(f"{len(strokes)} strokes for {len(masks)} letters; widths {min(s['width'] for s in strokes):.0f}-{max(s['width'] for s in strokes):.0f}; "
          f"durations {durations.min():.2f}-{durations.max():.2f} (sum {total:.2f}, writing {0.8 * total - 0.9:.2f} s) -> {OUT}")


if __name__ == "__main__":
    main()
