const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

const format = (value: number) => {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? "0" : String(rounded);
};

/**
 * Interpolates two path strings with identical structure: pulls every number
 * out of both and returns t => path with b's commands and the mixed numbers.
 * Returns `a` exactly at t <= 0 and `b` exactly at t >= 1.
 */
export function mixPath(a: string, b: string): (t: number) => string {
  const from = (a.match(NUMBER) ?? []).map(Number);
  const to = (b.match(NUMBER) ?? []).map(Number);
  if (from.length !== to.length) {
    throw new Error(`mixPath: ${from.length} numbers vs ${to.length}`);
  }
  const between = b.split(NUMBER);
  return (t: number) => {
    if (t <= 0) return a;
    if (t >= 1) return b;
    let out = between[0];
    for (let i = 0; i < to.length; i++) {
      out += format(from[i] + (to[i] - from[i]) * t) + between[i + 1];
    }
    return out;
  };
}

/** Numbers of a path, grouped by subpath (each M starts a new one). */
export function subpathNumbers(d: string): number[][] {
  return d
    .split(/(?=M)/)
    .filter(Boolean)
    .map((part) => (part.match(NUMBER) ?? []).map(Number));
}

/** Rebuilds a path with the template's commands and new numbers, in order. */
export function withNumbers(template: string, numbers: number[]): string {
  const between = template.split(NUMBER);
  let out = between[0];
  for (let i = 0; i < numbers.length; i++) out += format(numbers[i]) + between[i + 1];
  return out;
}
