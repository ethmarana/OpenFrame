import { Matrix4, Vector3 } from 'three';
import { Builder, type Layer, type Vec } from './builder.ts';
import { partOf, type Placed } from './parts/index.ts';
import type { Place, PlaceSet } from './schema.ts';

const rad = Math.PI / 180;
// Where the shared set goes so that the view's `at` becomes the origin.
export function viewMatrix({ at, turn, pitch, scale }: NonNullable<Place['view']>) {
  return new Matrix4()
    .makeScale(scale, scale, scale)
    .multiply(new Matrix4().makeRotationX(pitch * rad))
    .multiply(new Matrix4().makeRotationY(-turn * rad))
    .multiply(new Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
}
// Large things matter from further away.
const size = (p: Placed) =>
  p.part === 'room' ? 60 : 'width' in p ? p.width / 2 : 'length' in p ? p.length / 2 : 'size' in p && Array.isArray(p.size) ? Math.max(...p.size) / 2 : 1;

function add(b: Builder, p: Placed, salt: string, item: number, far: (at: [number, number, number], size: number) => 'full' | 'low' | 'far' | null) {
  const n = p.repeat?.count ?? 1;
  for (let i = 0; i < n; i++) {
    const at = p.at.map((v, k) => v + i * (p.repeat?.step[k] ?? 0)) as [number, number, number];
    const detail = far(at, size(p) * p.scale);
    if (!detail) continue;
    b.low = detail !== 'full';
    b.far = detail === 'far';
    // Pictures and boards belong to their wall. Things that stand out from it
    // hide sooner, before the camera reaches them.
    const flat = p.on === 'main' || p.on === 'top' || at[1] > 2 || p.part === 'floor' || p.part === 'wall' || p.part === 'board' || p.part === 'notice_board' || p.part === 'picture' || p.part === 'radiator';
    b.layer = flat ? p.on : (`by_${p.on}` as Layer);
    b.item = item;
    b.shell = false;
    b.part = p.part;
    b.name = p.id ? p.id + (n > 1 ? '_' + (i + 1) : '') : '';
    b.seed([salt, p.part, p.seed, i, ...p.at].join());
    b.put(at, p.turn, () => partOf(p.part).draw(b, p), p.scale);
  }
}
export type Staged = ReturnType<typeof stage>;
// Turn a place into shapes, seats, surfaces and lamps. The same data always
// gives the same result.
export const BUDGET = 205_000; // triangles one place may use
export function stage(place: Place, set?: PlaceSet, limit = Infinity) {
  const check = () => {
    if (b.triangles > limit) throw Error('it is too detailed to draw');
  };
  const view = place.view;
  const b = new Builder(view && viewMatrix(view));
  if (place.cleared) b.cleared = new Set(place.cleared);
  const levels = (x: number, z: number, detail: number, reach: number, scale: number) => (at: [number, number, number], wide: number) => {
    const d = Math.max(0, Math.hypot(at[0] - x, at[2] - z) - wide);
    return d > reach ? null : d > detail * 2 + 4 / scale ? 'far' : d > detail ? 'low' : 'full';
  };
  if (view) {
    if (!set) throw Error('Unknown set ' + view.set);
    for (const p of set.parts) add(b, p, set.id, -1, levels(view.at[0], view.at[2], view.detail, view.reach, view.scale));
    b.home();
  }
  const detail = place.indoor ? () => 'full' as const : levels(0, 0, 21, 600, 1);
  place.parts.forEach((p, i) => {
    add(b, p, place.id, i, detail);
    check();
  });
  // Lamps far from the acting area never reach it.
  const near = new Vector3();
  const lamps = view && view.scale < 0.5 ? [] : b.lamps.filter((l) => near.set(...l.at).length() < 40);
  return {
    buckets: [...b.buckets.values()],
    prints: b.atlas.slots,
    walls: b.walls,
    solids: b.solids,
    depths: depthsOf(b),
    practicals: lamps,
    spots: [...place.spots, ...b.stands],
    rests: [...place.rests, ...b.rests],
  };
}
// How far the furniture by each wall reaches into the room.
function depthsOf({ walls, solids }: Builder) {
  const depths: Partial<Record<Layer, number>> = {};
  for (const w of walls) {
    const by = `by_${w.layer}` as Layer;
    for (const s of solids) {
      if (s.layer !== by) continue;
      const far = [0, 1, 2].reduce((d, k) => d + ((w.into[k] > 0 ? s.max[k] : s.min[k]) - w.at[k]) * w.into[k], 0);
      depths[by] = Math.max(depths[by] ?? 0, far);
    }
  }
  return depths;
}
// The layers to leave out for a camera that passes through these points. Judged
// for a whole shot at once, nothing appears or vanishes in the middle of it.
export function hiddenLayers({ walls, depths }: Pick<Staged, 'walls' | 'depths'>, eyes: readonly Vec[]): Set<Layer> {
  const hidden = new Set<Layer>();
  for (const { layer, at, into } of walls) {
    const nearest = Math.min(...eyes.map((e) => e.reduce((d, v, k) => d + (v - at[k]) * into[k], 0)));
    const by = `by_${layer}` as Layer,
      beyond = `beyond_${layer}` as Layer;
    if (nearest < 0.45) hidden.add(layer);
    else hidden.add(beyond);
    if (nearest < (depths[by] ?? 0) + 0.35) hidden.add(by);
  }
  for (const a of ['north', 'south'] as const)
    for (const b of ['east', 'west'] as const) {
      const [p, q] = [hidden.has(a), hidden.has(b)];
      if (!p || q) hidden.add(`beyond_${a}_${b}`);
      if (!q || p) hidden.add(`beyond_${b}_${a}`);
      if (!p || !q) hidden.add(`corner_${a}_${b}`);
    }
  return hidden;
}
export const raisedBy = (height: number, tallest: number) => Math.max(0, Math.ceil((tallest * 3.1 + 0.9 - height) * 2) / 2);
// The room as it is around someone taller than it was built for: walls and
// ceiling go up, and what hangs from the ceiling goes with it.
export function raise<T extends { parts: Placed[] }>(place: T, tallest: number): T {
  const rooms = place.parts.filter((p) => p.part === 'room'),
    up = rooms.length ? raisedBy(Math.max(0, ...rooms.map((p) => p.size[1])), tallest) : 0;
  if (!up) return place;
  const parts = place.parts.map((p): Placed =>
    p.part === 'room' ? { ...p, size: [p.size[0], p.size[1] + up, p.size[2]] } : p.on === 'top' ? { ...p, at: [p.at[0], p.at[1] + up, p.at[2]] } : p,
  );
  return { ...place, parts };
}
// Characters act here, so nothing taller than a rug may stand in it.
export function intrudes({ min, max }: { min: Vec; max: Vec }) {
  return max[1] > 0.25 && min[1] < 2.9 && min[0] < 2.6 && max[0] > -2.6 && min[2] < 1 && max[2] > -2.6;
}
export function measure({ buckets }: Pick<Staged, 'buckets'>) {
  return { draws: buckets.length, triangles: buckets.reduce((n, b) => n + b.index.length / 3, 0) };
}
