/**
 * Step 2 of the signature pipeline (spec section 7).
 *
 *   node --experimental-strip-types scripts/build-signature.ts scripts/.cache/signature-trace.json
 *
 * Pairs each handwriting ring with a Garamond ring, resamples both with flubber
 * so they have the same number of points, and writes them as smooth closed
 * paths with identical structure, so either can morph into the other.
 * Writes src/data/signature-animation.json and public/images/signature.svg.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import flubber from "flubber";

type Point = [number, number];
type Rings = { outer: Point[][]; holes: Point[][] };
type Trace = {
  width: number;
  height: number;
  font: { unitsPerEm: number; ascent: number; descent: number; inkBounds: [number, number, number, number] };
  letters: { name: string; from: Rings; to: Rings }[];
};

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const input = process.argv[2];
if (!input) {
  console.error("usage: build-signature.ts trace.json");
  process.exit(1);
}
const trace = JSON.parse(readFileSync(input, "utf8")) as Trace;
const { width, height } = trace;
const [, , inkW, inkH] = trace.font.inkBounds;
const sourceXScale = inkH / height / (inkW / width);

const minX = (rings: Point[][]) => Math.min(...rings.flat().map(([x]) => x));
const scaleX = (ring: Point[], k: number): Point[] => ring.map(([x, y]) => [x * k, y]);
const shiftX = (ring: Point[], dx: number): Point[] => ring.map(([x, y]) => [x + dx, y]);

function centroid(ring: Point[]): Point {
  const [sx, sy] = ring.reduce(([ax, ay], [x, y]) => [ax + x, ay + y], [0, 0]);
  return [sx / ring.length, sy / ring.length];
}

/** A dot to grow from or shrink into when one side lacks a ring. */
function diamond([cx, cy]: Point): Point[] {
  const e = 0.001;
  return [
    [cx, cy - e],
    [cx + e, cy],
    [cx, cy + e],
    [cx - e, cy],
  ];
}

function pairRings(a: Point[][], b: Point[][], fallbackA: Point[] | undefined, fallbackB: Point[] | undefined) {
  const pairs: [Point[], Point[]][] = [];
  const count = Math.max(a.length, b.length);
  for (let i = 0; i < count; i++) {
    const ra = a[i] ?? diamond(centroid(a[0] ?? fallbackA!));
    const rb = b[i] ?? diamond(centroid(b[0] ?? fallbackB!));
    pairs.push([ra, rb]);
  }
  return pairs;
}

const round = (v: number) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Closed quadratic spline through the midpoints: M m(last, first), then Q p m(p, next) ..., Z. */
function smoothPath(ring: Point[]): string {
  const n = ring.length;
  const start = mid(ring[n - 1], ring[0]);
  let d = `M${round(start[0])} ${round(start[1])}`;
  for (let i = 0; i < n; i++) {
    const p = ring[i];
    const m = mid(p, ring[(i + 1) % n]);
    d += `Q${round(p[0])} ${round(p[1])} ${round(m[0])} ${round(m[1])}`;
  }
  return `${d}Z`;
}

const letters = trace.letters.map((letter) => {
  const fromOuter = letter.from.outer.map((r) => scaleX(r, sourceXScale));
  const fromHoles = letter.from.holes.map((r) => scaleX(r, sourceXScale));
  const shift = minX(letter.to.outer) - minX(fromOuter);
  // Garamond outline moved onto the handwriting spot.
  const toOuter = letter.to.outer.map((r) => shiftX(r, -shift));
  const toHoles = letter.to.holes.map((r) => shiftX(r, -shift));

  const pairs = [
    ...pairRings(fromOuter, toOuter, fromOuter[0], toOuter[0]).map((p) => ({ pair: p, hole: false })),
    ...pairRings(fromHoles, toHoles, fromOuter[0], toOuter[0]).map((p) => ({ pair: p, hole: true })),
  ];
  const fromPaths: string[] = [];
  const toPaths: string[] = [];
  for (const { pair, hole } of pairs) {
    const lerp = flubber.interpolate(pair[0], pair[1], { string: false, maxSegmentLength: 5 });
    let a = lerp(1e-9);
    let b = lerp(1 - 1e-9);
    if (hole) {
      a = [...a].reverse();
      b = [...b].reverse();
    }
    fromPaths.push(smoothPath(a));
    toPaths.push(smoothPath(b));
  }
  return { name: letter.name, shift: Math.round(shift * 100) / 100, from: fromPaths.join(""), to: toPaths.join("") };
});

// Test: every letter's two shapes carry the same count of numbers.
const numbers = (d: string) => d.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.length ?? 0;
for (const letter of letters) {
  if (numbers(letter.from) !== numbers(letter.to)) {
    throw new Error(`Letter ${letter.name}: from has ${numbers(letter.from)} numbers, to has ${numbers(letter.to)}`);
  }
}

const data = {
  width,
  height,
  sourceXScale: Math.round(sourceXScale * 1e6) / 1e6,
  font: trace.font,
  letters,
};
const out = join(root, "src/data/signature-animation.json");
writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);

// Handwriting only, at its true aspect, for the badge and social card.
const handwriting = trace.letters
  .map((letter) => {
    const rings = [...letter.from.outer, ...letter.from.holes.map((r) => [...r].reverse())];
    return `<path d="${rings.map(smoothPath).join("")}"/>`;
  })
  .join("\n  ");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="currentColor">\n  ${handwriting}\n</svg>\n`;
const svgPath = join(root, "public/images/signature.svg");
mkdirSync(dirname(svgPath), { recursive: true });
writeFileSync(svgPath, svg);

const size = (s: string) => `${(Buffer.byteLength(s) / 1024).toFixed(1)} KB`;
console.log(`sourceXScale ${data.sourceXScale}; wrote ${out} (${size(JSON.stringify(data))}) and ${svgPath}`);
console.log(letters.map((l) => `${l.name}: shift ${l.shift}, ${numbers(l.from)} numbers`).join("\n"));
