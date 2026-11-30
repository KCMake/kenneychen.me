declare module "flubber" {
  type Point = [number, number];
  export function interpolate(
    from: Point[] | string,
    to: Point[] | string,
    options: { string: false; maxSegmentLength?: number },
  ): (t: number) => Point[];
  const flubber: { interpolate: typeof interpolate };
  export default flubber;
}
