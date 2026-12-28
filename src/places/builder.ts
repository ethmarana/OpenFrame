import { Color, Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { Atlas, type Print } from './atlas.ts';
import { hash, random, type Random } from './random.ts';
import { surfaces, type SurfaceName } from './surfaces.ts';

export type Vec = [number, number, number];
// What can hide so the camera sees into a room: a wall or ceiling, the furniture
// by a wall, and the room that carries on where a wall was: `beyond_south_east` is
// the rest of the east wall behind a hidden south one, and `corner_south_east` the
// floor and ceiling out where both are hidden.
export const surroundings = ['main', 'north', 'south', 'east', 'west', 'top'] as const;
type Side = Exclude<(typeof surroundings)[number], 'main' | 'top'>;
type Across = 'north' | 'south';
type Along = 'east' | 'west';
export type Layer = (typeof surroundings)[number] | `by_${Side}` | `beyond_${Side}` | `beyond_${Across}_${Along}` | `beyond_${Along}_${Across}` | `corner_${Across}_${Along}`;
export const layers: Layer[] = [
  ...surroundings,
  ...(['north', 'south', 'east', 'west'] as const).flatMap((s): Layer[] => [`by_${s}`, `beyond_${s}`]),
  ...(['north', 'south'] as const).flatMap((a) => (['east', 'west'] as const).flatMap((b): Layer[] => [`beyond_${a}_${b}`, `beyond_${b}_${a}`, `corner_${a}_${b}`])),
];
// Pieces that only fill the view past a hidden wall. Nothing stands on them.
export const filler = (layer: Layer) => layer.startsWith('beyond') || layer.startsWith('corner');
export type Bucket = {
  surface: SurfaceName;
  layer: Layer;
  shell: boolean;
  position: number[];
  normal: number[];
  uv: number[];
  color: number[];
  index: number[];
};
// Same shape as Practical in src/render/light/practicals.ts.
export type Lamp = { at: Vec; color: string; power: number };
export type Stand = { name: string; at: Vec; facing: number; pose: 'stand' | 'sit' | 'lie' };
export type Rest = { name: string; at: Vec; size: [number, number] };
// `loose` numbers the small things on tops of furniture, which can be cleared away.
export type Solid = { part: string; item: number; layer: Layer; min: Vec; max: Vec; loose?: number; own?: Turned };
// The same piece measured along its own sides, when it stands at an angle: `min` and
// `max` in a space turned by the angle with this sine and cosine.
export type Turned = { sin: number; cos: number; min: Vec; max: Vec };
type Turn = { rot?: Vec; bevel?: number; open?: boolean; seg?: number; uv?: number };

const rad = Math.PI / 180;
const up = new Vector3(0, 1, 0);
const spheres = new Map<number, { position: Float32Array; index: number[] }>();
// Shared-corner spheres, so a dented blob stays closed and shades smoothly.
function sphere(detail: number) {
  let found = spheres.get(detail);
  if (found) return found;
  const raw = new IcosahedronGeometry(1, detail).getAttribute('position');
  const seen = new Map<string, number>(),
    position: number[] = [],
    index: number[] = [];
  for (let i = 0; i < raw.count; i++) {
    const p = [raw.getX(i), raw.getY(i), raw.getZ(i)];
    const key = p.map((n) => Math.round(n * 1e4)).join();
    let at = seen.get(key);
    if (at === undefined) {
      seen.set(key, (at = position.length / 3));
      position.push(...p);
    }
    index.push(at);
  }
  spheres.set(detail, (found = { position: new Float32Array(position), index }));
  return found;
}
const linear = new Map<string, Vec>();
export function rgb(color: string): Vec {
  let c = linear.get(color);
  if (!c) linear.set(color, (c = new Color(color).toArray() as Vec));
  return c;
}
// Lighter above 1, darker below.
export function shade(color: string, by: number) {
  const c = new Color(color);
  if (by <= 1) c.multiplyScalar(by * by);
  else c.lerp(new Color('#ffffff'), by - 1);
  return '#' + c.getHexString();
}

// Collects every shape of a place into one mesh per material and layer. Parts
// draw with it; nothing here needs a browser, so tests can measure places.
export class Builder {
  buckets = new Map<string, Bucket>();
  atlas = new Atlas();
  lamps: Lamp[] = [];
  stands: Stand[] = [];
  rests: Rest[] = [];
  solids: Solid[] = [];
  walls: { layer: Layer; at: Vec; into: Vec }[] = [];
  rand: Random = random(0);
  // Distant parts use simpler shapes.
  low = false;
  // Barely visible: windows are plain and trees are a few lumps.
  far = false;
  layer: Layer = 'main';
  shell = false;
  part = '';
  item = -1; // which of the place's own parts is being drawn
  triangles = 0;
  name = '';
  // Small things, counted in the order they are drawn, and the ones to leave out.
  cleared: ReadonlySet<number> = new Set();
  private count = 0;
  private loose = 0;
  private matrix = new Matrix4();
  private origin = new Matrix4();
  private stack: Matrix4[] = [];

  constructor(origin?: Matrix4) {
    if (origin) this.origin = origin;
    this.matrix.copy(this.origin);
  }
  // Leave the shared set and draw in the place's own space.
  home() {
    this.origin.identity();
    this.matrix = new Matrix4();
  }
  // A wall of the room at `at`, facing inward along `into`.
  wall(layer: Layer, at: Vec, into: Vec) {
    this.walls.push({ layer, at: this.point(at), into: new Vector3(...into).transformDirection(this.matrix).toArray() as Vec });
  }
  // Draw a small thing that stands on something. Left out, it still uses up its
  // random numbers, so everything else stays as it was.
  small(draw: () => void) {
    const id = ++this.count;
    if (this.loose) return draw();
    this.loose = id;
    draw();
    this.loose = 0;
  }
  seed(text: string) {
    this.rand = random(hash(text));
  }
  // Draw in a moved and turned space. `turn` is degrees about the vertical.
  put(at: Vec, turn: number, draw: () => void, scale = 1) {
    this.stack.push(this.matrix);
    this.matrix = this.matrix
      .clone()
      .multiply(new Matrix4().makeTranslation(...at))
      .multiply(new Matrix4().makeRotationY(turn * rad));
    if (scale !== 1) this.matrix.scale(new Vector3(scale, scale, scale));
    draw();
    this.matrix = this.stack.pop()!;
  }
  point(at: Vec): Vec {
    return new Vector3(...at).applyMatrix4(this.matrix).toArray() as Vec;
  }
  heading(facing: number) {
    const f = facing * rad;
    const d = new Vector3(Math.sin(f), 0, Math.cos(f)).transformDirection(this.matrix);
    return (Math.round((Math.atan2(d.x, d.z) / rad) * 10) / 10) || 0;
  }
  private bucket(surface: SurfaceName) {
    const key = surface + '/' + this.layer + (this.shell ? '/shell' : '');
    let b = this.buckets.get(key);
    if (!b)
      this.buckets.set(
        key,
        (b = { surface, layer: this.layer, shell: this.shell, position: [], normal: [], uv: [], color: [], index: [] }),
      );
    return b;
  }
  // Add a shape given in its own space: points, directions, coordinates, triangles.
  private add(
    surface: SurfaceName,
    color: string | ((i: number) => Vec),
    p: ArrayLike<number>,
    n: ArrayLike<number>,
    t: ArrayLike<number>,
    index: ArrayLike<number>,
    local?: Matrix4,
  ) {
    if (this.loose && this.cleared.has(this.loose)) return;
    const b = this.bucket(surface),
      base = b.position.length / 3;
    const m = local ? this.matrix.clone().multiply(local) : this.matrix;
    const e = m.elements,
      flat = typeof color === 'string' ? rgb(color) : null;
    const min: Vec = [Infinity, Infinity, Infinity],
      max: Vec = [-Infinity, -Infinity, -Infinity];
    // The way it faces on the floor plan, whichever axis lies flattest.
    const [ax, az] = Math.hypot(e[0], e[2]) >= Math.hypot(e[8], e[10]) ? [e[0], e[2]] : [e[10], -e[8]];
    const far = Math.hypot(ax, az) || 1,
      [cos, sin] = [ax / far, -az / far];
    const own: Turned | undefined = Math.min(Math.abs(sin), Math.abs(cos)) > 0.02 ? { sin, cos, min: [Infinity, 0, Infinity], max: [-Infinity, 0, -Infinity] } : undefined;
    for (let i = 0; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      for (let k = 0; k < 3; k++) {
        const v = e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k];
        b.position.push(v);
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
      if (own) {
        const [wx, wz] = [b.position[b.position.length - 3], b.position[b.position.length - 1]];
        const [u, v] = [wx * cos - wz * sin, wx * sin + wz * cos];
        own.min[0] = Math.min(own.min[0], u);
        own.max[0] = Math.max(own.max[0], u);
        own.min[2] = Math.min(own.min[2], v);
        own.max[2] = Math.max(own.max[2], v);
      }
      const [nx, ny, nz] = [n[i], n[i + 1], n[i + 2]];
      const v = [0, 1, 2].map((k) => e[k] * nx + e[4 + k] * ny + e[8 + k] * nz);
      const l = Math.hypot(...v) || 1;
      b.normal.push(v[0] / l, v[1] / l, v[2] / l);
      b.uv.push(t[(i / 3) * 2], t[(i / 3) * 2 + 1]);
      const c = flat ?? (color as (i: number) => Vec)(i / 3);
      b.color.push(c[0], c[1], c[2]);
    }
    for (let i = 0; i < index.length; i++) b.index.push(base + index[i]);
    if (surfaces[surface].kind !== 'decal') this.solids.push({ part: this.part, item: this.item, layer: this.layer, min, max, ...(this.loose ? { loose: this.loose } : {}), ...(own ? { own } : {}) });
    this.triangles += index.length / 3;
  }
  private local(at: Vec, rot?: Vec) {
    const m = new Matrix4();
    if (rot) m.makeRotationFromEuler(new Euler(rot[0] * rad, rot[1] * rad, rot[2] * rad));
    return m.setPosition(...at);
  }

  // A box standing on `at`: the center of its underside. Rotation is in degrees.
  box(surface: SurfaceName, color: string, size: Vec, at: Vec, { rot, bevel = 0, uv = 1 }: Turn = {}) {
    const [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2];
    const mid: Vec = rot ? at : [at[0], at[1] + h, at[2]];
    const r = this.low ? 0 : Math.min(bevel, w * 0.9, h * 0.9, d * 0.9);
    const s = surfaces[surface],
      tile = (s.tile ?? 1) / uv;
    // The texture runs along the longest side of wooden pieces.
    const long = s.grain ? [w, h, d].indexOf(Math.max(w, h, d)) : -1;
    const p: number[] = [],
      n: number[] = [],
      t: number[] = [];
    const shift = s.grain ? this.rand() : 0;
    const half = [w, h, d],
      lift = rot ? h : 0;
    // Per corner, one point on each of the three faces it touches.
    for (let c = 0; c < 8; c++) {
      const sign = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
      for (let f = 0; f < 3; f++) {
        const q = [0, 1, 2].map((k) => sign[k] * (half[k] - (k === f ? 0 : r)));
        p.push(q[0], q[1] + lift, q[2]);
        n.push(...[0, 1, 2].map((k) => (k === f ? sign[k] : 0)));
        const g = [q[0] + mid[0], q[1] + mid[1], q[2] + mid[2]];
        let [a, b] = f === 0 ? [2, 1] : f === 1 ? [0, 2] : [0, 1];
        if (long === b) [a, b] = [b, a];
        t.push(g[a] / tile + shift, g[b] / tile + shift * 3);
      }
    }
    const v = (c: number, f: number) => c * 3 + f;
    const index: number[] = [];
    const quad = (a: number, b: number, c: number, e: number, out: Vec) => {
      // Order the corners so the outside is the front.
      const P = (i: number) => new Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      const x = P(b).sub(P(a)).cross(P(c).sub(P(a)));
      if (x.dot(new Vector3(...out)) < 0) index.push(a, c, b, b, c, e);
      else index.push(a, b, c, c, b, e);
    };
    for (let f = 0; f < 3; f++)
      for (const side of [0, 1]) {
        const bit = 1 << f,
          [i, j] = [0, 1, 2].filter((k) => k !== f).map((k) => 1 << k);
        const c = side ? bit : 0,
          out: Vec = [0, 0, 0];
        out[f] = side ? 1 : -1;
        quad(v(c, f), v(c | i, f), v(c | j, f), v(c | i | j, f), out);
      }
    if (r > 0) {
      for (let along = 0; along < 3; along++) {
        const [i, j] = [0, 1, 2].filter((k) => k !== along);
        for (let k = 0; k < 4; k++) {
          const c = (k & 1 ? 1 << i : 0) | (k & 2 ? 1 << j : 0),
            out: Vec = [0, 0, 0];
          out[i] = k & 1 ? 1 : -1;
          out[j] = k & 2 ? 1 : -1;
          quad(v(c, i), v(c | (1 << along), i), v(c, j), v(c | (1 << along), j), out);
        }
      }
      for (let c = 0; c < 8; c++) {
        const flip = [c & 1, c & 2, c & 4].filter(Boolean).length % 2;
        index.push(...(flip ? [v(c, 0), v(c, 1), v(c, 2)] : [v(c, 0), v(c, 2), v(c, 1)]));
      }
    }
    this.add(surface, color, p, n, t, index, this.local(mid, rot));
  }
  // A box between two points, `w` wide sideways and `t` thick.
  beam(surface: SurfaceName, color: string, a: Vec, b: Vec, w: number, t = w, bevel = 0) {
    const from = new Vector3(...a),
      dir = new Vector3(...b).sub(from),
      long = dir.length();
    dir.normalize();
    let side = new Vector3().crossVectors(up, dir);
    if (side.lengthSq() < 1e-6) side = new Vector3(1, 0, 0);
    side.normalize();
    const over = new Vector3().crossVectors(dir, side);
    const m = new Matrix4().makeBasis(side, over, dir).setPosition(from);
    const keep = this.matrix;
    this.matrix = keep.clone().multiply(m);
    this.box(surface, color, [w, t, long], [0, -t / 2, long / 2], { bevel });
    this.matrix = keep;
  }
  // A flat rectangle facing +z before rotation, centered on `at`.
  sheet(surface: SurfaceName, color: string | [string, string], [w, h]: [number, number], at: Vec, rot?: Vec, area?: number[]) {
    const tile = surfaces[surface].tile ?? 1,
      [x, y] = [w / 2, h / 2];
    const t = area
      ? [area[0], area[1], area[2], area[1], area[2], area[3], area[0], area[3]]
      : surfaces[surface].kind
        ? [0, 0, 1, 0, 1, 1, 0, 1]
        : [-x, -y, x, -y, x, y, -x, y].map((n, i) => (n + (i % 2 ? (rot ? -at[2] : at[1]) : at[0])) / tile);
    const paint = typeof color === 'string' ? color : (i: number) => rgb(color[i < 2 ? 0 : 1]);
    this.add(surface, paint, [-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], t, [0, 1, 2, 0, 2, 3], this.local(at, rot));
  }
  floor(surface: SurfaceName, color: string, size: [number, number], at: Vec) {
    this.sheet(surface, color, size, at, [-90, 0, 0]);
  }
  // Cylinder or cone standing on `at`.
  tube(surface: SurfaceName, color: string, [top, bottom, h]: Vec, at: Vec, { rot, seg = 16, open = false }: Turn = {}) {
    const n0 = this.low ? Math.min(seg, 6) : seg;
    const p: number[] = [],
      n: number[] = [],
      t: number[] = [],
      index: number[] = [];
    const tile = surfaces[surface].tile ?? 1,
      slope = (bottom - top) / h;
    for (let i = 0; i <= n0; i++) {
      const a = (i / n0) * Math.PI * 2,
        [s, c] = [Math.sin(a), Math.cos(a)];
      p.push(s * bottom, 0, c * bottom, s * top, h, c * top);
      n.push(s, slope, c, s, slope, c);
      const u = (i / n0) * Math.max(1, Math.round((Math.PI * 2 * Math.max(top, bottom)) / tile));
      t.push(u, at[1] / tile, u, (at[1] + h) / tile);
      if (i < n0) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    if (!open)
      for (const [r, y, d] of [
        [top, h, 1],
        [bottom, 0, -1],
      ]) {
        if (r < 0.002) continue;
        const base = p.length / 3;
        p.push(0, y, 0);
        n.push(0, d, 0);
        t.push(0, 0);
        for (let i = 0; i <= n0; i++) {
          const a = (i / n0) * Math.PI * 2;
          p.push(Math.sin(a) * r, y, Math.cos(a) * r);
          n.push(0, d, 0);
          t.push((Math.sin(a) * r) / tile, (Math.cos(a) * r) / tile);
          if (i < n0) index.push(...(d > 0 ? [base, base + 1 + i, base + 2 + i] : [base, base + 2 + i, base + 1 + i]));
        }
      }
    this.add(surface, color, p, n, t, index, this.local(at, rot));
  }
  // Round bar between two points.
  rod(surface: SurfaceName, color: string, a: Vec, b: Vec, r: number, r2 = r, seg = 8) {
    const from = new Vector3(...a),
      dir = new Vector3(...b).sub(from),
      long = dir.length();
    const m = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up, dir.normalize())).setPosition(from);
    const keep = this.matrix;
    this.matrix = keep.clone().multiply(m);
    this.tube(surface, color, [r2, r, long], [0, 0, 0], { seg });
    this.matrix = keep;
  }
  // Sphere or ellipsoid around `at`. `dent` makes it lumpy and `dark` shades its underside.
  ball(surface: SurfaceName, color: string, radius: Vec, at: Vec, { detail = 2, dent = 0, dark = 0 } = {}) {
    const { position, index } = sphere(this.low ? Math.min(detail, 1) : detail);
    const [a, b, c] = [this.rand() * 9, this.rand() * 9, this.rand() * 9];
    const p: number[] = [],
      n: number[] = [],
      t: number[] = [],
      tones: number[] = [];
    const tile = surfaces[surface].tile ?? 1;
    for (let i = 0; i < position.length; i += 3) {
      const [x, y, z] = [position[i], position[i + 1], position[i + 2]];
      const wave = dent * (Math.sin(x * 3.1 + a) * Math.sin(y * 3.7 + b) + 0.6 * Math.sin(z * 5.3 + c + x * 2));
      const r = 1 + wave;
      p.push(x * radius[0] * r, y * radius[1] * r, z * radius[2] * r);
      n.push(x / radius[0], y / radius[1], z / radius[2]);
      t.push((Math.atan2(x, z) * radius[0]) / tile, (y * radius[1]) / tile);
      tones.push(1 - dark * (0.5 - 0.5 * y) + wave * 0.7);
    }
    const base = rgb(color);
    this.add(surface, dark || dent ? (i) => base.map((v) => v * Math.max(0.15, tones[i])) as Vec : color, p, n, t, index, this.local(at));
  }
  // Triangular prism with its ridge along x, standing on `at`.
  gable(surface: SurfaceName, color: string, [w, h, d]: Vec, at: Vec) {
    const [x, z] = [w / 2, d / 2],
      tile = surfaces[surface].tile ?? 1;
    for (const s of [-1, 1]) {
      const p = [s * x, 0, -z, s * x, 0, z, s * x, h, 0];
      const t = [0, 1, 2].flatMap((i) => [(p[i * 3 + 2] + at[2]) / tile, (p[i * 3 + 1] + at[1]) / tile]);
      this.add(surface, color, p, [s, 0, 0, s, 0, 0, s, 0, 0], t, s > 0 ? [0, 2, 1] : [0, 1, 2], this.local(at));
    }
  }
  // Loose double-sided triangles: leaves, petals, blades of grass.
  shards(list: { points: Vec[]; normal: Vec; color: string }[]) {
    const p: number[] = [],
      n: number[] = [],
      t: number[] = [],
      index: number[] = [],
      tones: Vec[] = [];
    for (const s of list) {
      const base = p.length / 3;
      for (const q of s.points) {
        p.push(...q);
        n.push(...s.normal);
        t.push(q[0], q[1] + q[2]);
        tones.push(rgb(s.color));
      }
      for (let i = 2; i < s.points.length; i++) index.push(base, base + i - 1, base + i);
    }
    if (p.length) this.add('blade', (i) => tones[i], p, n, t, index);
  }
  // A flat picture of a cluster facing roughly along `out`, lit as if from above.
  card(surface: SurfaceName, color: string, size: number, at: Vec, out: Vec, spin: number) {
    const jitter = () => this.rand.between(-0.7, 0.7);
    const face = new Vector3(out[0] + jitter(), out[1] + jitter(), out[2] + jitter()).normalize();
    const side = new Vector3(0.31, 0.77, 0.55).cross(face).normalize().applyAxisAngle(face, spin * rad),
      over = face.clone().cross(side);
    const p = [-1, -1, 1, -1, 1, 1, -1, 1],
      points: number[] = [],
      normals: number[] = [];
    for (let i = 0; i < 8; i += 2) {
      for (const k of ['x', 'y', 'z'] as const) points.push(side[k] * p[i] * size + over[k] * p[i + 1] * size);
      normals.push(out[0] * 0.55, out[1] * 0.4 + 0.75, out[2] * 0.55 + 0.25);
    }
    this.add(surface, color, points, normals, [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3], this.local(at));
  }
  // Something printed, drawn or shown: signs, posters, boards, clocks, screens.
  print(art: Print, size: [number, number], at: Vec, rot?: Vec, on: 'print' | 'screen' = 'print') {
    this.sheet(on, '#ffffff', size, at, rot, this.atlas.add(art, size));
  }
  // Soft darkness under furniture.
  contact([w, d]: [number, number], at: Vec = [0, 0, 0], strength = 0.55) {
    const s = strength;
    this.sheet('contact', shade('#ffffff', Math.sqrt(s)), [w, d], [at[0], at[1] + 0.012 + this.rand() * 0.006, at[2]], [-90, 0, 0], [0, 0, 1, 1]);
  }

  // Things the scene can use, in place coordinates.
  lamp(at: Vec, color: string, power: number) {
    this.lamps.push({ at: this.point(at), color, power });
  }
  stand(at: Vec, facing: number, pose: Stand['pose'] = 'stand', name = this.name) {
    if (name) this.stands.push({ name, at: this.point(at), facing: this.heading(facing), pose });
  }
  rest(at: Vec, size: [number, number], name = this.name) {
    if (name) this.rests.push({ name, at: this.point(at), size });
  }
}
