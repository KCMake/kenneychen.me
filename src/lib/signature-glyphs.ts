import { mixPath, subpathNumbers, withNumbers } from "@/lib/mix-path";
import type { SignatureLetter } from "@/lib/signature";

type Box = { x0: number; y0: number; x1: number; y1: number };

const DEGENERATE = 0.05;
/**
 * Never wider than this multiple of the printed glyph. The spec scales the
 * handwriting to the printed height; letters that carry a long connecting
 * stroke or the signature's tail would otherwise blow up into thick bars
 * several letters wide.
 */
const MAX_WIDTH_RATIO = 2;

function boxOf(numbers: number[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < numbers.length; i += 2) {
    x0 = Math.min(x0, numbers[i]);
    x1 = Math.max(x1, numbers[i]);
    y0 = Math.min(y0, numbers[i + 1]);
    y1 = Math.max(y1, numbers[i + 1]);
  }
  return { x0, y0, x1, y1 };
}

const isDegenerate = (b: Box) => b.x1 - b.x0 <= DEGENERATE || b.y1 - b.y0 <= DEGENERATE;

function realBox(subpaths: number[][]): Box {
  const boxes = subpaths.map(boxOf).filter((b) => !isDegenerate(b));
  return boxes.reduce(
    (acc, b) => ({ x0: Math.min(acc.x0, b.x0), y0: Math.min(acc.y0, b.y0), x1: Math.max(acc.x1, b.x1), y1: Math.max(acc.y1, b.y1) }),
    { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
  );
}

export type PreparedGlyph = {
  printed: string;
  handwriting: string;
  /** 0 = printed, 1 = handwriting (exact strings at both ends). */
  at: (t: number) => string;
};

/**
 * The hover/drop shape for one letter: its handwriting rescaled onto the
 * printed glyph (same height, but at most 2x as wide; centred horizontally,
 * bottoms aligned).
 * Degenerate subpaths (the dots a missing ring grows from) collapse onto the
 * first real point so the structure still matches.
 */
export function prepareGlyph(letter: SignatureLetter): PreparedGlyph {
  const printed = letter.to;
  const handSubpaths = subpathNumbers(letter.from);
  const hand = realBox(handSubpaths);
  const print = realBox(subpathNumbers(printed));
  const s = Math.min(
    (print.y1 - print.y0) / (hand.y1 - hand.y0),
    (MAX_WIDTH_RATIO * (print.x1 - print.x0)) / (hand.x1 - hand.x0),
  );
  const handCx = (hand.x0 + hand.x1) / 2;
  const printCx = (print.x0 + print.x1) / 2;
  const mapX = (x: number) => (x - handCx) * s + printCx;
  const mapY = (y: number) => (y - hand.y1) * s + print.y1;

  const realIndex = handSubpaths.findIndex((sub) => !isDegenerate(boxOf(sub)));
  const anchor = realIndex >= 0 ? [mapX(handSubpaths[realIndex][0]), mapY(handSubpaths[realIndex][1])] : [printCx, print.y1];
  const numbers: number[] = [];
  for (const sub of handSubpaths) {
    const degenerate = isDegenerate(boxOf(sub));
    for (let i = 0; i < sub.length; i += 2) {
      if (degenerate) numbers.push(anchor[0], anchor[1]);
      else numbers.push(mapX(sub[i]), mapY(sub[i + 1]));
    }
  }
  const handwriting = withNumbers(letter.from, numbers);
  return { printed, handwriting, at: mixPath(printed, handwriting) };
}
