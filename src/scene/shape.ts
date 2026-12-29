import { boundsOf } from '../library/registry.ts';
import type { PropItem } from '../library/schema.ts';
import type { Solid } from '../places/builder.ts';
import type { Vec } from './compile.ts';
import type { SceneObject } from './schema.ts';

// Upright boxes, turned only about the vertical: enough to tell whether two things
// touch, stand on each other or cut through each other.
export type Box = { x: number; z: number; hx: number; hz: number; sin: number; cos: number; y0: number; y1: number };
export type Room = { min: Vec; max: Vec };
type Spot = { at: Vec; facing: number; scale: number };

export const turned = ([x, y, z]: Vec, sin: number, cos: number): Vec => [x * cos + z * sin, y, z * cos - x * sin];
// A point of something, in the world.
export const outside = ([x, y, z]: Vec, { at, facing, scale }: Spot): Vec => {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return [at[0] + scale * (x * cos + z * sin), at[1] + scale * y, at[2] + scale * (z * cos - x * sin)];
};
export function boxOf({ min, max }: Room, { at, facing, scale }: Spot, shrink = 1): Box {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  const [x, , z] = turned([((min[0] + max[0]) / 2) * scale, 0, ((min[2] + max[2]) / 2) * scale], sin, cos);
  return {
    x: at[0] + x, z: at[2] + z, sin, cos,
    hx: ((max[0] - min[0]) / 2) * scale * shrink, hz: ((max[2] - min[2]) / 2) * scale * shrink,
    y0: at[1] + min[1] * scale, y1: at[1] + max[1] * scale,
  };
}
export function boxOfSolid({ min, max, own }: Pick<Solid, 'min' | 'max' | 'own'>): Box {
  const { sin, cos, min: a, max: b } = own ?? { sin: 0, cos: 1, min, max };
  const [u, v] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
  return { x: u * cos + v * sin, z: v * cos - u * sin, hx: (b[0] - a[0]) / 2, hz: (b[2] - a[2]) / 2, sin, cos, y0: min[1], y1: max[1] };
}
export const moved = (b: Box, [x, y, z]: Vec): Box => ({ ...b, x: b.x + x, z: b.z + z, y0: b.y0 + y, y1: b.y1 + y });
export const grown = (b: Box, by: number): Box => ({ ...b, hx: b.hx + by, hz: b.hz + by });

// How deep two boxes are in each other along the axis where that is least, 0 or
// less when they are apart.
export function overlap(a: Box, b: Box) {
  let depth = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (depth <= 0) return depth;
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const cos = Math.abs(a.cos * b.cos + a.sin * b.sin),
    sin = Math.abs(a.sin * b.cos - a.cos * b.sin);
  depth = Math.min(
    depth,
    a.hx + b.hx * cos + b.hz * sin - Math.abs(dx * a.cos - dz * a.sin),
    a.hz + b.hz * cos + b.hx * sin - Math.abs(dx * a.sin + dz * a.cos),
    b.hx + a.hx * cos + a.hz * sin - Math.abs(dx * b.cos - dz * b.sin),
    b.hz + a.hz * cos + a.hx * sin - Math.abs(dx * b.sin + dz * b.cos),
  );
  return depth;
}
// Whether a point on the floor plan lies under or over a box, with some margin.
export function covers(b: Box, x: number, z: number, margin = 0) {
  const [dx, dz] = [x - b.x, z - b.z];
  return Math.abs(dx * b.cos - dz * b.sin) <= b.hx + margin && Math.abs(dx * b.sin + dz * b.cos) <= b.hz + margin;
}
// How far a box reaches in a direction of the floor plan.
export const reachOf = (b: Box, x: number, z: number) => Math.abs(b.hx * (x * b.cos - z * b.sin)) + Math.abs(b.hz * (x * b.sin + z * b.cos));

// ---- What objects are made of ----

export type Piece = Room & { round: boolean };
type Parts = NonNullable<SceneObject['parts']>;
const pieces = new WeakMap<object, Piece[]>();
export function piecesOf(parts: Parts | undefined, item?: PropItem): Piece[] {
  const key = item ?? parts;
  if (!key) return [];
  let found = pieces.get(key);
  if (!found) {
    const list = item?.model.type === 'parts' ? item.model.parts : (parts ?? []);
    const [w, h, d] = item?.size ?? [1, 1, 1];
    found = list.length
      ? list.map((p) => ({ ...boundsOf([p]), round: !['box', 'wedge'].includes(p.shape) }))
      : [{ min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2], round: false }];
    pieces.set(key, found);
  }
  return found;
}
// An open book has its writing on the back of its covers: more thin marks behind than in
// front. Its reader has to hold it the other way round from a note.
export function pagesBehind(parts: SceneObject['parts'], item?: PropItem) {
  const list = (item?.model.type === 'parts' ? item.model.parts : parts) ?? [];
  const thin = list.filter((p) => p.size[2] < 0.012);
  if (thin.length < 4) return false;
  const middle = list.reduce((n, p) => n + p.at[2], 0) / list.length;
  const behind = thin.filter((p) => p.at[2] < middle).length;
  return behind > 2 * (thin.length - behind);
}
export const roomOfPieces = (list: readonly Room[]): Room => ({
  min: [0, 1, 2].map((k) => Math.min(...list.map((p) => p.min[k]))) as Vec,
  max: [0, 1, 2].map((k) => Math.max(...list.map((p) => p.max[k]))) as Vec,
});
const volume = ({ min, max }: Room) => max.reduce((n, v, k) => n * (v - min[k]), 1);
// The parts of something large with wide openings, as upright boxes along the
// world's axes. Undefined when it is as good as solid.
export function openOf(list: readonly Piece[], spot: Spot) {
  if (list.length < 2 || list.length > 120) return;
  const whole = roomOfPieces(list);
  if (volume(whole) * spot.scale ** 3 < 0.3 || list.reduce((n, p) => n + volume(p), 0) > 0.6 * volume(whole)) return;
  return list.map((p) => {
    const b = boxOf(p, spot);
    const [x, z] = [reachOf(b, 1, 0), reachOf(b, 0, 1)];
    return { min: [b.x - x, b.y0, b.z - z] as Vec, max: [b.x + x, b.y1, b.z + z] as Vec };
  });
}
export const boxesOf = (list: readonly Piece[], spot: Spot) => list.map((p) => boxOf(p, spot, p.round ? 0.88 : 1));

// Parts improvised with small gaps between them, such as a cabin hovering over its
// car, are closed up. Only a clear case is touched: a group of parts directly over,
// under or beside the rest, at a short distance.
const joined = new WeakMap<Parts, Parts>();
export function join(parts: Parts): Parts {
  const known = joined.get(parts);
  if (known) return known;
  let list = parts;
  const LOOSE = 0.03;
  for (let round = 0; round < parts.length; round++) {
    const rooms = list.map((p) => boundsOf([p]));
    const gaps = (a: Room, b: Room) => [0, 1, 2].map((k) => Math.max(a.min[k] - b.max[k], b.min[k] - a.max[k]));
    const group = rooms.map((_, i) => i);
    for (let i = 0; i < rooms.length; i++)
      for (let j = 0; j < i; j++)
        if (group[i] !== group[j] && Math.max(...gaps(rooms[i], rooms[j])) < LOOSE) {
          const [from, to] = [group[i], group[j]];
          group.forEach((g, k) => g === from && (group[k] = to));
        }
    const names = [...new Set(group)];
    // Mostly loose pieces are meant to be loose: sparks, stars, a scatter of coins.
    if (names.length < 2 || (round === 0 && names.length > Math.max(3, list.length / 2))) break;
    const volume = (g: number) => rooms.reduce((n, r, i) => (group[i] === g ? n + (r.max[0] - r.min[0]) * (r.max[1] - r.min[1]) * (r.max[2] - r.min[2]) : n), 0);
    const main = names.reduce((a, b) => (volume(b) > volume(a) ? b : a));
    const whole = roomOfPieces(rooms);
    const near = Math.min(0.35, 0.25 * Math.max(...whole.max.map((v, k) => v - whole.min[k])));
    let best: { from: number; by: Vec; far: number } | undefined;
    rooms.forEach((a, i) => {
      if (group[i] === main) return;
      rooms.forEach((b, j) => {
        if (group[j] !== main) return;
        const g = gaps(a, b),
          k = g.indexOf(Math.max(...g));
        if (g.some((v, n) => n !== k && v > -0.01) || g[k] > near || (best && best.far <= g[k])) return;
        const by: Vec = [0, 0, 0];
        by[k] = (a.min[k] > b.max[k] ? -1 : 1) * (g[k] + 0.005);
        best = { from: group[i], by, far: g[k] };
      });
    });
    if (!best) break;
    const { from, by } = best;
    list = list.map((p, i) => (group[i] === from ? { ...p, at: p.at.map((v, k) => +(v + by[k]).toFixed(4)) as Vec } : p));
  }
  joined.set(parts, list);
  return list;
}

// ---- Lying flat ----

const flat = new Set(['phone', 'note', 'book', 'photo', 'envelope', 'money', 'pizza', 'coin', 'key', 'heart', 'pencil', 'flower', 'lollipop', 'magnifier', 'microphone', 'controller', 'ice-cream']);
// Things made to be held upright fall flat when they are put down.
export const liesFlat = (item?: PropItem) =>
  item !== undefined && (flat.has(item.id) || (item.source.origin !== 'built-in' && item.actions.includes('hold') && item.size[2] < 0.25 * item.size[1]));
// From standing to lying on its back: how far the turned model is moved so that it
// lies on its base, around the point it stood on.
export const layOf = ({ min, max }: Room): Vec => [0, -min[2], (min[1] + max[1]) / 2];
const lain = new WeakMap<readonly Piece[], Piece[]>();
export function laid(list: Piece[]): Piece[] {
  let found = lain.get(list);
  if (!found) {
    const [, y, z] = layOf(roomOfPieces(list));
    found = list.map(({ min, max, round }) => ({ round, min: [min[0], min[2] + y, z - max[1]], max: [max[0], max[2] + y, z - min[1]] }));
    lain.set(list, found);
  }
  return found;
}

// Two faces of an improvised object in the same plane flicker through each other
// as the camera moves. The later part is lifted clear, as if laid on top.
const LIFT = 0.008;
const settledParts = new WeakMap<Parts, Parts>();
export function unfight(parts: Parts): Parts {
  const known = settledParts.get(parts);
  if (known) return known;
  let list = parts;
  const rooms = parts.map((p) => boundsOf([p]));
  for (let j = 1; j < parts.length && parts.length <= 80; j++) {
    const by: Vec = [0, 0, 0];
    for (const k of [2, 0, 1])
      for (const side of ['max', 'min'] as const) {
        if (k === 1 && side === 'min') continue; // undersides are not seen
        const out = side === 'max' ? 1 : -1;
        for (let round = 0; round < 4; round++) {
          const clash = rooms.slice(0, j).some(
            (r) =>
              Math.abs(rooms[j][side][k] + by[k] - r[side][k]) < LIFT * 0.6 &&
              [0, 1, 2].every((n) => n === k || Math.min(rooms[j].max[n], r.max[n]) - Math.max(rooms[j].min[n], r.min[n]) > 0.01),
          );
          if (!clash) break;
          by[k] += out * LIFT;
        }
      }
    if (!by.some(Boolean)) continue;
    rooms[j] = { min: rooms[j].min.map((v, k) => v + by[k]) as Vec, max: rooms[j].max.map((v, k) => v + by[k]) as Vec };
    list = list.map((p, i) => (i === j ? { ...p, at: p.at.map((v, k) => v + by[k]) as Vec } : p));
  }
  settledParts.set(parts, list);
  return list;
}
