import type { Box } from '../scene/shape.ts';
import type { Vec } from '../scene/compile.ts';

// Looks at the picture a camera position would give and says how bad it is. The camera
// weighs its candidate positions with it. Everything here is measured in the drawn
// geometry: faces, arms, bodies and the separate pieces of things and scenery.

export type Figure = { head: Vec; ahead: Vec; face: Vec[]; size: number; arms: [Vec, Vec][]; trunk: Box };
export type Item = { id: string; holder?: string; boxes: Box[]; front?: { at: Vec; way: Vec } }; // `way` points out of its front
export type Scene = { people: Map<string, Figure>; items: Item[] };
export type Look = { position: Vec; target: Vec; fov: number };

const ASPECT = 9 / 16;
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): Vec => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

// Where a ray enters a box, as a share of its length, or Infinity. A box it starts in
// is one the lens is inside of, which counts as entered at once.
function enters(b: Box, [x, y, z]: Vec, [dx, dy, dz]: Vec) {
  const [px, pz] = [x - b.x, z - b.z];
  let [t0, t1] = [0, Infinity];
  const slab = (p: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-9) return p >= lo && p <= hi;
    const [a, c] = [(lo - p) / d, (hi - p) / d];
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
    return t0 < t1;
  };
  return slab(y, dy, b.y0, b.y1) && slab(px * b.cos - pz * b.sin, dx * b.cos - dz * b.sin, -b.hx, b.hx) && slab(px * b.sin + pz * b.cos, dx * b.sin + dz * b.cos, -b.hz, b.hz) ? t0 : Infinity;
}
// The same for a thick line, such as an arm, taken as a row of balls.
function strikes([from, to]: [Vec, Vec], r: number, eye: Vec, ray: Vec) {
  const long = dot(ray, ray);
  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    const at = sub([from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k], eye);
    const t = dot(at, ray) / long;
    if (t <= 0) continue;
    const d = Math.hypot(at[0] - ray[0] * t, at[1] - ray[1] * t, at[2] - ray[2] * t);
    if (d < r) return Math.max(0, t - Math.sqrt((r * r - d * d) / long));
  }
  return Infinity;
}

export type Ask = {
  leads: string[]; // who and what it is about, the first one first
  speaker?: string;
  hide: readonly string[];
  walls: readonly Box[]; // the scenery as drawn from here
  goal: number; // how much of the height of the picture a head should at least take up
  frontal: number; // how much it matters that faces look this way, 1 is ordinary
  near?: string; // someone who may stand in the foreground, for a shot over a shoulder
  whole?: boolean; // the picture as a whole counts, not only its subject
};
export function judge({ people, items }: Scene, { position: eye, target, fov }: Look, { leads, speaker, hide, walls, goal, frontal, near: frame, whole = true }: Ask) {
  const forward = unit(sub(target, eye));
  const right = unit([-forward[2], 0, forward[0]]);
  const up: Vec = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const tall = Math.tan((fov * Math.PI) / 360);
  const onScreen = (p: Vec) => {
    const d = sub(p, eye);
    const z = dot(d, forward);
    return z < 0.1 ? null : { x: 0.5 + dot(d, right) / (2 * z * tall * ASPECT), y: 0.5 - dot(d, up) / (2 * z * tall), z };
  };
  const shown = [...people].filter(([id]) => !hide.includes(id));
  const things = items.filter((o) => !hide.includes(o.id) && !(o.holder && hide.includes(o.holder)));
  // Only what lies between the lens and what it looks at can be in the way.
  const marks = [eye, ...leads.flatMap((id): Vec[] => { const f = people.get(id); return f ? [f.head] : (things.find((o) => o.id === id)?.boxes ?? []).map((b) => [b.x, b.y1, b.z]); })];
  const [x0, x1, z0, z1] = [Math.min(...marks.map((m) => m[0])), Math.max(...marks.map((m) => m[0])), Math.min(...marks.map((m) => m[2])), Math.max(...marks.map((m) => m[2]))];
  const between = walls.filter((b) => {
    const r = b.hx + b.hz + 0.6;
    return b.x + r > x0 && b.x - r < x1 && b.z + r > z0 && b.z - r < z1;
  });
  // Whether anything stands between the lens and a point.
  const blocked = (p: Vec, but: (id: string, arm: boolean) => boolean, own?: string) => {
    const ray = sub(p, eye);
    const stop = 1 - 0.06 / Math.hypot(...ray);
    if (between.some((b) => enters(b, eye, ray) < stop)) return true;
    if (things.some((o) => o.id !== own && o.boxes.some((b) => enters(b, eye, ray) < stop))) return true;
    return shown.some(([id, f]) => (!but(id, false) && (enters(f.trunk, eye, ray) < stop || strikes([f.head, f.head], 0.4 * f.size, eye, ray) < stop)) || (!but(id, true) && f.arms.some((a) => strikes(a, (but(id, false) ? 0.3 : 0.24) * f.size, eye, ray) < stop)));
  };
  let cost = 0,
    total = 0,
    depth = Infinity;
  leads.forEach((id, i) => {
    const f = people.get(id);
    const item = f ? undefined : things.find((o) => o.id === id);
    if (!f && !item) return;
    // Beside people, things are company.
    const w = item && leads.some((x) => people.has(x)) ? 0.4 : id === speaker ? 2 : i === 0 ? 1.5 : 1;
    total += w;
    if (item) {
      const { boxes } = item;
      const lo = [Math.min(...boxes.map((b) => b.x - Math.hypot(b.hx, b.hz))), Math.min(...boxes.map((b) => b.y0)), Math.min(...boxes.map((b) => b.z - Math.hypot(b.hx, b.hz)))];
      const hi = [Math.max(...boxes.map((b) => b.x + Math.hypot(b.hx, b.hz))), Math.max(...boxes.map((b) => b.y1)), Math.max(...boxes.map((b) => b.z + Math.hypot(b.hx, b.hz)))];
      const c = (item.front && !whole ? item.front.at : lo.map((v, k) => (v + hi[k]) / 2)) as Vec;
      const at = onScreen(c);
      if (!at || at.x < 0.05 || at.x > 0.95 || at.y < 0.05 || at.y > 0.9) return void (cost += 3 * w);
      depth = Math.min(depth, at.z);
      if (!whole) cost += w * 2 * Math.max(0, 1 - Math.hypot(...hi.map((v, k) => v - lo[k])) / (2 * at.z * tall) / 0.2);
      const reach = 0.3 * Math.min(1.5, Math.max(hi[1] - lo[1], hi[0] - lo[0], hi[2] - lo[2]));
      const spots = [[0, 0], [-1, 0], [1, 0], [0, 1], [0, -0.6]].map(([x, y]) => c.map((v, k) => v + reach * (x * right[k] + y * up[k])) as Vec);
      cost += w * 3 * (spots.filter((p) => blocked(p, (who) => who === item.holder && whole, item.id)).length / spots.length);
      if (item.front && !whole) {
        const off = (Math.acos(Math.max(-1, Math.min(1, dot(item.front.way, unit(sub(eye, item.front.at)))))) * 180) / Math.PI;
        cost += w * (Math.max(0, off - 12) / 40 + (off > 80 ? 1.5 : 0));
      }
      return;
    }
    const at = onScreen(f!.head);
    const r = at && (0.45 * f!.size) / (2 * at.z * tall);
    if (!at || !r || at.x < 0.02 || at.x > 0.98 || at.y < 0.02 || at.y > 0.95) return void (cost += 3.5 * w);
    depth = Math.min(depth, at.z);
    // Part of the face past the edge.
    const past = Math.max(0, 0.6 * (r / ASPECT) - Math.min(at.x, 1 - at.x)) / (r / ASPECT);
    const hidden = f!.face.filter((p) => blocked(p, (who, arm) => who === id && !arm)).length / f!.face.length;
    const off = (Math.acos(Math.max(-1, Math.min(1, dot(f!.ahead, unit(sub(eye, f!.head)))))) * 180) / Math.PI;
    // From above there is more hair than face to see.
    const high = (Math.asin((eye[1] - f!.head[1]) / Math.hypot(...sub(eye, f!.head))) + Math.asin(Math.max(-1, Math.min(1, -f!.ahead[1])))) * 57.3;
    const body = whole && f!.size > 0 ? [0.45, 0.8].filter((k) => blocked([f!.trunk.x, f!.trunk.y0 + k * (f!.trunk.y1 - f!.trunk.y0), f!.trunk.z], (who) => who === id)).length / 2 : 0;
    cost += w * (0.5 * body + Math.max(0, high - 20) / 25 + 1.5 * past + 3.2 * hidden + (hidden > 0.3 ? 0.6 : 0) + frontal * Math.max(0, Math.min(off, 110) - (frontal > 1 ? 25 : 40)) / 50 + (off > 95 ? 1.8 : 0) + 2.4 * Math.max(0, 1 - (2 * r) / goal));
  });
  if (!total) return 0;
  cost /= total;
  // What stands in the foreground takes up the picture instead of what it is about.
  if (depth < Infinity) {
    let [front, arm] = [0, 0];
    const [nx, ny] = [6, 9];
    const close = between.filter((b) => Math.hypot(b.x - eye[0], (b.y0 + b.y1) / 2 - eye[1], b.z - eye[2]) < depth + Math.hypot(b.hx, b.hz, (b.y1 - b.y0) / 2));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const [x, y] = [((i + 0.5) / nx - 0.5) * 2 * tall * ASPECT, (0.5 - (j + 0.5) / ny) * 2 * tall];
        const ray = forward.map((v, k) => v + x * right[k] + y * up[k]) as Vec;
        const most = 0.72 * depth;
        const beside = whole ? most : 0.95 * depth; // in an insert nobody else belongs in front
        const lead = (id?: string) => id !== undefined && leads.includes(id);
        if (close.some((b) => enters(b, eye, ray) < most) || things.some((o) => !lead(o.id) && !lead(o.holder) && o.boxes.some((b) => enters(b, eye, ray) < most)) || shown.some(([id, f]) => !lead(id) && id !== frame && (enters(f.trunk, eye, ray) < beside || (!whole && strikes([f.head, f.head], 0.45 * f.size, eye, ray) < beside) || f.arms.some((a) => strikes(a, 0.21 * f.size, eye, ray) < beside)))) front++;
        else if (shown.some(([id, f]) => lead(id) && id !== frame && f.arms.some((a) => strikes(a, 0.21 * f.size, eye, ray) < 0.88 * depth))) arm++;
      }
    cost += 3.5 * Math.max(0, front / (nx * ny) - 0.06) + 3 * Math.max(0, arm / (nx * ny) - 0.2);
  }
  // The blank back of a machine, right beside what it is about.
  if (whole)
    for (const { front, boxes } of things) {
      if (!front || depth === Infinity || Math.max(...boxes.map((b) => b.y1)) - Math.min(...boxes.map((b) => b.y0)) < 1.5) continue;
      const at = onScreen(front.at);
      if (at && at.x > 0 && at.x < 1 && at.z < depth + 2 && dot(front.way, unit(sub(eye, front.at))) < -0.1) cost += 1;
    }
  // Somebody of whom only a shoulder or an arm is in the picture.
  for (const [id, f] of shown) {
    if (leads.includes(id) || id === frame) continue;
    const inside = (p: Vec) => {
      const at = onScreen(p);
      return at !== null && at.x > 0.01 && at.x < 0.99 && at.y > 0.01 && at.y < 0.99;
    };
    if (!inside(f.head) && f.arms.flat().filter(inside).length > 1) cost += 1.2;
  }
  return cost;
}
