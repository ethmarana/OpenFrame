import type { Practical } from './practicals.ts';

type Vec = [number, number, number];
const smooth = (u: number) => u * u * (3 - 2 * u);
const wrap = (a: number) => a - 360 * Math.round(a / 360);
const rad = Math.PI / 180;
export const headingOf = (x: number, z: number) => Math.atan2(x, z) / rad;

// Where the key should stand as the camera sees it, given where the sun really
// is. Both are headings in degrees from the camera's side of the subject, with
// left negative. While the sun is in front, nothing changes, so it is fixed in
// the world. Past that it slides round to stay on the front of the face, always
// to one side. The curve has no jumps, so a moving camera never sees one.
const curve: [number, number][] = [
  [-180, -45],
  [-125, -62],
  [-60, -60],
  [60, 60],
  [120, 62],
  [170, -40],
  [180, -45],
];
export function keyHeading(sun: number, camera: number) {
  const seen = wrap(sun - camera);
  const i = Math.max(1, curve.findIndex(([a]) => seen <= a));
  const [[a, from], [b, to]] = [curve[i - 1], curve[i]];
  const u = (seen - a) / (b - a);
  // The middle stretch is exact; the others ease.
  return camera + (a === -60 ? seen : from + (to - from) * smooth(u));
}

// Direction from the subject toward the lamps around it. Close lamps win by far,
// but it is a blend, so passing from one lamp to the next turns the light smoothly.
export function towardLamps(lamps: readonly Practical[], subject: Vec, otherwise: Vec): Vec {
  const size = Math.hypot(...otherwise);
  const sum = otherwise.map((v) => (0.02 * v) / size) as Vec;
  for (const { at, power } of lamps) {
    const d = at.map((v, i) => v - subject[i]);
    const away = Math.hypot(...d) || 1;
    const pull = power / (1 + away ** 4);
    d.forEach((v, i) => (sum[i] += (pull * v) / away));
  }
  const flat = Math.hypot(sum[0], sum[2]) || 1;
  // Not so low that it is flat, nor so high that hats hide the face.
  return [sum[0] / flat, Math.min(0.85, Math.max(0.5, sum[1] / flat)), sum[2] / flat];
}
