import type { PropItem } from '../library/schema.ts';
import type { Vec } from './compile.ts';
import type { SceneObject } from './schema.ts';
import { piecesOf, roomOfPieces } from './shape.ts';

// Where a worn object goes on a body of the ordinary size. It is drawn with the
// body, so it turns, bends and scales with whoever wears it. The torso's origin is
// the waist, and the head's is the middle of the head, which it nods around.
export type Worn = { bone: 'torso' | 'head'; at: Vec; scale: number };
// The points of the body a model's own `neck`, `head` or `eyes` is put on.
export const joints = {
  neck: { bone: 'torso', at: [0, 0.95, 0] },
  head: { bone: 'head', at: [0, 0, 0] },
  eyes: { bone: 'head', at: [0, -0.03, 0.3] },
} as const satisfies Record<string, { bone: Worn['bone']; at: Vec }>;
export const HEAD_AT: Vec = [0, 1.21, 0]; // the head's origin, from the waist
const FRONT = 0.29, // chest and back, with a layer of clothes
  CROWN = 0.27; // where a hat sits, above the middle of the head

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
// `about` is the object's id and what the library says of it, for a model that does
// not name the place it is worn.
export function fitOf(o: Pick<SceneObject, 'id' | 'parts'>, item?: PropItem): Worn {
  for (const name of ['neck', 'head', 'eyes'] as const) {
    const point = item?.attach[name];
    if (point) return { bone: joints[name].bone, at: joints[name].at.map((v, k) => v - point[k]) as Vec, scale: 1 };
  }
  const { min, max } = roomOfPieces(piecesOf(o.parts, item));
  const [w, h, d] = max.map((v, k) => v - min[k]);
  const mid = [0, 1, 2].map((k) => (min[k] + max[k]) / 2);
  const said = (o.id + ' ' + (item ? item.id + ' ' + item.name : '')).toLowerCase();
  const place = (bone: Worn['bone'], [x, y, z]: Vec, from: Vec, scale: number): Worn => ({ bone, scale, at: [x - from[0] * scale, y - from[1] * scale, z - from[2] * scale] });
  if (/glass|goggle|shades|mask|monocle|patch/.test(said)) return place('head', [0, -0.03, 0.31], [mid[0], mid[1], min[2]], clamp(0.62 / w, 0.4, 1.6));
  if (/backpack|bag|cape|wings|quiver|jetpack/.test(said)) return place('torso', [0, 0.86, -FRONT], [mid[0], max[1], max[2]], clamp(1 / w, 0.6, 1.2));
  const hat = /hat|cap\b|crown|helmet|tiara|wig|hood|halo|beanie|horn/.test(said);
  if (hat || (!/chain|necklace|medal|tie\b|scarf|badge|sign|collar/.test(said) && Math.min(w, d) > 0.4 && h < 1.2 * w)) return place('head', [0, CROWN, 0], [mid[0], min[1], mid[2]], clamp(0.72 / Math.max(w, d), 0.5, 1.8));
  // A loop goes round the neck. Anything flatter lies on the chest.
  const loop = d > 0.5 * w;
  return loop ? place('torso', [0, 1.0, 0], [mid[0], max[1], mid[2]], clamp(0.76 / d, 0.5, 1.8)) : place('torso', [0, 0.97, FRONT], [mid[0], max[1], min[2]], clamp(0.62 / w, 0.6, 1.25));
}
