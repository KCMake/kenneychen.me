// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { site } from "../src/content/site.ts";
import { penStrokes } from "../src/data/signature-strokes.ts";

const data = JSON.parse(readFileSync(new URL("../src/data/signature-animation.json", import.meta.url), "utf8"));
const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
const numbers = (d) => d.match(NUMBER) ?? [];
const commands = (d) => d.replace(NUMBER, "").replace(/[\s,]/g, "");

test("one letter per character of the name, in order", () => {
  assert.deepEqual(
    data.letters.map((l) => l.name),
    [...site.name].filter((c) => c !== " "),
  );
});

test("header values are sane", () => {
  assert.ok(data.width > 0 && data.height > 0);
  assert.ok(data.sourceXScale > 0 && data.sourceXScale < 2);
  const [, , inkW, inkH] = data.font.inkBounds;
  assert.ok(Math.abs(data.sourceXScale - (inkH / data.height) / (inkW / data.width)) < 1e-5);
  assert.equal(data.font.unitsPerEm, 1000);
});

test("every letter: from and to have the same commands and the same count of numbers", () => {
  for (const letter of data.letters) {
    assert.equal(numbers(letter.from).length, numbers(letter.to).length, letter.name);
    assert.equal(commands(letter.from), commands(letter.to), letter.name);
    assert.match(letter.from, /^M[^MZ]+(Q[^QMZ]+)+Z(M[^MZ]+(Q[^QMZ]+)+Z)*$/);
    assert.ok(numbers(letter.from).every((n) => !/\.\d{3,}/.test(n)), "numbers rounded to 2 decimals");
  }
});

test("pen strokes: valid letters, in order, within the spec's ranges", () => {
  assert.ok(penStrokes.length >= data.letters.length);
  let previous = 0;
  for (const stroke of penStrokes) {
    assert.ok(stroke.letter >= previous && stroke.letter < data.letters.length);
    previous = stroke.letter;
    assert.ok(stroke.width >= 22 && stroke.width <= 48, `width ${stroke.width}`);
    assert.ok(stroke.duration >= 0.12 && stroke.duration <= 0.38, `duration ${stroke.duration}`);
    assert.match(stroke.d, /^M[\d.\s-]+(C[\d.\s-]+)+$/);
  }
  for (let i = 0; i < data.letters.length; i++) {
    assert.ok(penStrokes.some((s) => s.letter === i), `letter ${i} has no stroke`);
  }
  const S = penStrokes.reduce((sum, s) => sum + 0.8 * s.duration, 0);
  assert.ok(Math.abs(S - 0.9 - 1.03) < 0.15, `writing takes ${(S - 0.9).toFixed(2)} s`);
});

async function alpha(svg) {
  const { data: raw, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = new Uint8Array(info.width * info.height);
  for (let i = 0; i < out.length; i++) out[i] = raw[i * 4 + 3];
  return out;
}

test("pen strokes uncover all of each letter's ink (nothing left gray)", async () => {
  const { width: W, height: H, sourceXScale: k } = data;
  const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
  for (let i = 0; i < data.letters.length; i++) {
    const ink = await alpha(wrap(`<path transform="scale(${1 / k} 1)" d="${data.letters[i].from}"/>`));
    const strokes = penStrokes
      .filter((s) => s.letter === i)
      .map((s) => `<path d="${s.d}" fill="none" stroke="#000" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"/>`)
      .join("");
    const covered = await alpha(wrap(strokes));
    let inkPx = 0;
    let missed = 0;
    for (let p = 0; p < ink.length; p++) {
      if (ink[p] > 127) {
        inkPx++;
        if (covered[p] < 128) missed++;
      }
    }
    assert.ok(inkPx > 0);
    assert.equal(missed, 0, `letter ${i} (${data.letters[i].name}): ${missed} of ${inkPx} ink px never uncovered`);
  }
});
