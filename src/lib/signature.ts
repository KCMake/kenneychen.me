import data from "@/data/signature-animation.json";

export type SignatureLetter = {
  name: string;
  shift: number;
  from: string;
  to: string;
  clips?: string[];
};

export type SignatureData = {
  width: number;
  height: number;
  sourceXScale: number;
  font: {
    unitsPerEm: number;
    ascent: number;
    descent: number;
    inkBounds: [number, number, number, number];
  };
  letters: SignatureLetter[];
};

export const signature = data as SignatureData;

/** The pen curve used for each stroke of the intro. */
export const PEN_EASE = [0.65, 0, 0.35, 1] as const;

/** Seconds per stroke so the whole writing takes S - 0.9, where S = sum(0.8 x duration). */
export function penTimeScale(durations: number[]) {
  const S = durations.reduce((sum, d) => sum + 0.8 * d, 0);
  return S > 0.9 ? (S - 0.9) / S : 1;
}
