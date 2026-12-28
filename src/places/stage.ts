import { Matrix4, Vector3 } from 'three';
import { Builder } from './builder.ts';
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

function add(b: Builder, p: Placed, salt: string, far: (at: [number, number, number], size: number) => 'full' | 'low' | 'far' | null) {
  const n = p.repeat?.count ?? 1;
  for (let i = 0; i < n; i++) {
    const at = p.at.map((v, k) => v + i * (p.repeat?.step[k] ?? 0)) as [number, number, number];
    const detail = far(at, size(p) * p.scale);
    if (!detail) continue;
    b.low = detail !== 'full';
    b.far = detail === 'far';
    b.layer = p.on;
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
export function stage(place: Place, set?: PlaceSet) {
  const view = place.view;
  const b = new Builder(view && viewMatrix(view));
  const levels = (x: number, z: number, detail: number, reach: number, scale: number) => (at: [number, number, number], wide: number) => {
    const d = Math.max(0, Math.hypot(at[0] - x, at[2] - z) - wide);
    return d > reach ? null : d > detail * 2 + 4 / scale ? 'far' : d > detail ? 'low' : 'full';
  };
  if (view) {
    if (!set) throw Error('Unknown set ' + view.set);
    for (const p of set.parts) add(b, p, set.id, levels(view.at[0], view.at[2], view.detail, view.reach, view.scale));
    b.home();
  }
  for (const p of place.parts) add(b, p, place.id, place.indoor ? () => 'full' : levels(0, 0, 21, 600, 1));
  // Lamps far from the acting area never reach it.
  const near = new Vector3();
  const lamps = view && view.scale < 0.5 ? [] : b.lamps.filter((l) => near.set(...l.at).length() < 40);
  return {
    buckets: [...b.buckets.values()],
    prints: b.atlas.slots,
    walls: b.walls,
    solids: b.solids,
    practicals: lamps,
    spots: [...place.spots, ...b.stands],
    rests: [...place.rests, ...b.rests],
  };
}
export function measure({ buckets }: Pick<Staged, 'buckets'>) {
  return { draws: buckets.length, triangles: buckets.reduce((n, b) => n + b.index.length / 3, 0) };
}
