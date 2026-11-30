/**
 * Builds Kenney's own 88 x 31 web badge: his signature in #e8e8e8 on a #252525 tile.
 *
 *   node --experimental-strip-types scripts/make-badge.ts
 *
 * Source: public/images/signature.svg (written by scripts/build-signature.ts).
 * Until that exists, the name is set in EB Garamond italic as a stand-in.
 * Output: public/badges/kenneychen.gif
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import sharp from "sharp";
import { site } from "../src/content/site.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const W = 88;
const H = 31;
const PAD_X = 6;
const PAD_Y = 4;
const INK = "#e8e8e8";
const TILE = "#252525";
const SCALE = 4; // supersample, then downscale for clean edges

const FONT_URL =
  "https://raw.githubusercontent.com/google/fonts/main/ofl/ebgaramond/EBGaramond-Italic%5Bwght%5D.ttf";

async function loadFont(): Promise<opentype.Font> {
  const cache = join(root, "scripts/.cache/EBGaramond-Italic.ttf");
  if (!existsSync(cache)) {
    mkdirSync(dirname(cache), { recursive: true });
    const response = await fetch(FONT_URL);
    if (!response.ok) throw new Error(`Font download failed: ${response.status}`);
    writeFileSync(cache, Buffer.from(await response.arrayBuffer()));
  }
  const buffer = readFileSync(cache);
  return opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
}

// opentype.js's own toPathData can emit NaN for some glyphs, so serialize by hand.
function toPathData(commands: opentype.PathCommand[]): string {
  const n = (v: number) => (Math.round(v * 100) / 100).toString();
  return commands
    .map((c) => {
      switch (c.type) {
        case "M":
        case "L":
          return `${c.type}${n(c.x)} ${n(c.y)}`;
        case "Q":
          return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
        case "C":
          return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
        default:
          return "Z";
      }
    })
    .join("");
}

/** Returns { d, box } for the artwork in its own coordinates. */
async function artwork(): Promise<{ d: string; box: [number, number, number, number] }> {
  const svgPath = join(root, "public/images/signature.svg");
  if (existsSync(svgPath)) {
    const svg = readFileSync(svgPath, "utf8");
    const d = [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]).join(" ");
    const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1].split(/[\s,]+/).map(Number);
    if (!d || !viewBox) throw new Error("signature.svg has no paths or viewBox");
    return { d, box: viewBox as [number, number, number, number] };
  }
  console.warn("public/images/signature.svg not found; using the typeset placeholder.");
  const font = await loadFont();
  const path = font.getPath(site.name, 0, 0, 100);
  const b = path.getBoundingBox();
  return { d: toPathData(path.commands), box: [b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1] };
}

const { d, box } = await artwork();
const [bx, by, bw, bh] = box;
const k = Math.min((W - 2 * PAD_X) / bw, (H - 2 * PAD_Y) / bh);
const tx = (W - bw * k) / 2 - bx * k;
const ty = (H - bh * k) / 2 - by * k;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${TILE}"/>
  <path d="${d}" fill="${INK}" transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k.toFixed(5)})"/>
</svg>`;

const out = join(root, "public/badges/kenneychen.gif");
mkdirSync(dirname(out), { recursive: true });
await sharp(Buffer.from(svg)).resize(W, H, { kernel: "lanczos3" }).gif({ colours: 64 }).toFile(out);
console.log(`Wrote ${out}`);
