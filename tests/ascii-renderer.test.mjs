// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DARK_RAMP,
  LIGHT_RAMP,
  boostColor,
  brushDistance,
  coverCrop,
  darkGlyph,
  gridFor,
  lightGlyph,
  luminance,
  presence,
  inkGlyph,
  inkColor,
  BACKDROP_CUTOFF,
  BACKDROP_RAMP,
} from "../src/components/home/ascii-renderer.ts";

test("ramps have the spec's lengths", () => {
  assert.equal(LIGHT_RAMP.length, 10);
  assert.equal(DARK_RAMP.length, 23);
  assert.equal(LIGHT_RAMP[0], " ");
  assert.equal(DARK_RAMP[0], " ");
});

test("grid: floor(W / 4.75) columns, capped at 240", () => {
  assert.equal(gridFor(1280, 640, "light").columns, 240); // floor(269.4) capped
  assert.equal(gridFor(1000, 500, "light").columns, 210);
  assert.equal(gridFor(335, 167.5, "light").columns, 70);
  assert.equal(gridFor(2, 1, "light").columns, 1); // never below 1
});

test("grid: font size, rows and cell height", () => {
  const light = gridFor(1000, 500, "light");
  assert.ok(Math.abs(light.cellW - 1000 / 210) < 1e-9);
  assert.ok(Math.abs(light.fontSize - light.cellW / 0.6) < 1e-9);
  assert.equal(light.rows, Math.floor(500 / light.fontSize));
  assert.ok(Math.abs(light.cellH - 500 / light.rows) < 1e-9);
  const dark = gridFor(1000, 500, "dark");
  assert.equal(dark.columns, light.columns);
  assert.equal(dark.rows, Math.floor(500 / (dark.fontSize * 1.15))); // 15% taller cells in dark
  assert.ok(dark.rows < light.rows);
  assert.equal(gridFor(10, 0.1, "dark").rows, 1); // at least one row
});

test("cover crop is centred horizontally and 55% down", () => {
  const crop = coverCrop(480, 320, 1280, 640);
  assert.ok(Math.abs(crop.sw - 480) < 1e-9);
  assert.ok(Math.abs(crop.sh - 240) < 1e-9);
  assert.equal(crop.sx, 0);
  assert.ok(Math.abs(crop.sy - (320 - 240) * 0.55) < 1e-9);
  const tall = coverCrop(400, 400, 1280, 640, 0.3);
  assert.ok(Math.abs(tall.sy - (400 - 200) * 0.3) < 1e-9);
});

test("luminance uses Rec. 709 weights", () => {
  assert.ok(Math.abs(luminance(255, 255, 255) - 1) < 1e-12);
  assert.equal(luminance(0, 0, 0), 0);
  assert.ok(Math.abs(luminance(255, 0, 0) - 0.2126) < 1e-9);
});

test("light theme: dark pixels get dense glyphs, bright pixels go blank", () => {
  assert.equal(lightGlyph(0, 0, 0), "@");
  assert.equal(lightGlyph(255, 255, 255), " ");
  // L = .5 -> c = (.5 - .16) / .68 = .5 -> index round(4.5) = 5
  const v = 127.5;
  assert.equal(lightGlyph(v, v, v), LIGHT_RAMP[5]);
});

test("dark theme: index round(L x 22)", () => {
  assert.equal(darkGlyph(0, 0, 0), " ");
  assert.equal(darkGlyph(255, 255, 255), "@");
  const v = 0.5 * 255;
  assert.equal(darkGlyph(v, v, v), DARK_RAMP[11]);
});

test("dark boost: greys stay grey, black stays black, colors get brighter and capped", () => {
  assert.deepEqual(boostColor(0, 0, 0), [0, 0, 0]);
  const [r, g, b] = boostColor(100, 100, 100);
  assert.ok(r === g && g === b && r > 100);
  // target = min(255, (.16 + .84) * 285.6) = 255 for pure white
  assert.deepEqual(boostColor(255, 255, 255), [255, 255, 255]);
  const out = boostColor(200, 80, 40);
  assert.ok(out.every((c) => c >= 0 && c <= 255 && Number.isInteger(c)));
  assert.ok(out[0] > 200);
  // saturation boost is capped at 1.18: the spread grows by at most 18% before scaling
  const max = 200, min = 40, n = Math.min(255, (0.16 + 0.84 * Math.pow(max / 255, 0.78)) * 285.6) / max;
  assert.equal(out[2], Math.round(Math.max(0, (max - (max - min) * 1.18) * n)));
});

test("brush distance stretches across the stroke 1.6x", () => {
  // Stroke from (0,0) to (10,0), flow pointing +x.
  assert.equal(brushDistance(5, 0, 0, 0, 10, 0, 1, 0), 0);
  assert.equal(brushDistance(5, 10, 0, 0, 10, 0, 1, 0), 16); // across
  assert.equal(brushDistance(20, 0, 0, 0, 10, 0, 1, 0), 10); // along, past the end
  assert.equal(brushDistance(3, 4, 0, 0, 0, 0, 0, 0), 5); // no flow: plain distance
});

test("presence: black backdrop is empty, ramps up to full", () => {
  assert.equal(presence(0, 0, 0), 0);
  assert.equal(presence(BACKDROP_CUTOFF, 0, 0), 0);
  assert.equal(presence(0, 0, BACKDROP_CUTOFF + BACKDROP_RAMP), 1);
  assert.equal(presence(255, 200, 10), 1);
  const mid = presence(BACKDROP_CUTOFF + BACKDROP_RAMP / 2, 0, 0);
  assert.ok(mid > 0.45 && mid < 0.55);
});

test("ink mode: bright is dense, fade thins, colors stay readable on white", () => {
  assert.equal(inkGlyph(0, 0, 0), " ");
  assert.equal(inkGlyph(255, 255, 255), "@");
  assert.equal(inkGlyph(255, 255, 255, 0), " ");
  assert.equal(inkGlyph(255, 255, 255, 0.5), LIGHT_RAMP[5]);
  assert.deepEqual(inkColor(255, 255, 255), [128, 128, 128]);
  assert.deepEqual(inkColor(0, 0, 0), [0, 0, 0]);
  const [r, g, b] = inkColor(230, 180, 60); // gold keeps its hue, gets darker
  assert.ok(r > g && g > b && luminance(r, g, b) <= 0.5 + 1e-9);
});
