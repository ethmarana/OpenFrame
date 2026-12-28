import { BufferGeometry, CatmullRomCurve3, Color, Euler, Float32BufferAttribute, Matrix3, Matrix4, Vector3 } from 'three';
import { rnd } from './shared.ts';
import type { Look } from './look.ts';

// Hair is a thin cap over the scalp plus tapered, bent locks. Lengths are in rig
// units, measured from the center of the head: the crown is near y 0.5, the eyes
// near -0.05 and the shoulders at -0.5. Angle 0 is the front.
type Vec = [number, number, number];
const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a: Vec, b: Vec, u: number): Vec => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * u) as Vec;
const unit = (a: Vec): Vec => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const bez = (p: Vec[], u: number): Vec =>
  p.length === 1 ? p[0] : bez(p.slice(1).map((q, i) => mix(p[i], q, u)), u);

// The scalp is a cylinder with a rounded top, slightly larger than the head.
const R = 0.625,
  H = 0.6,
  N = 5; // how boxy: 2 is a sphere
function onScalp(v: Vec): Vec {
  const k = Math.pow(Math.pow(Math.hypot(v[0], v[2]) / R, N) + Math.pow(Math.max(0, v[1]) / H, N), 1 / N) || 1;
  return v[1] < 0 ? [v[0] / k, v[1], v[2] / k] : [v[0] / k, v[1] / k, v[2] / k];
}
function outward([x, y, z]: Vec): Vec {
  const r = Math.hypot(x, z);
  const side = Math.pow(r / R, N - 1) / R,
    up = y > 0 ? Math.pow(y / H, N - 1) / H : 0;
  return unit([(x / (r || 1)) * side, up, (z / (r || 1)) * side]);
}
// Full hair is rounder on top than the scalp: how much higher it lies.
const crown = ([x, y, z]: Vec) => 0.13 * smooth(0.25, 0.45, y) * Math.max(0, 1 - (x * x + z * z) / (R * R));
// The scalp point in a direction, at a given height.
function at(a: number, y: number): Vec {
  const r = y > 0 ? R * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, y / H), N)), 1 / N) : R;
  return [Math.sin(a) * r, Math.min(y, H), Math.cos(a) * r];
}
// Distance along the surface, from the crown down.
const profile: [number, number, number][] = [];
for (let i = 0, d = 0; i <= 60; i++) {
  const t = ((60 - i) / 60) * (Math.PI / 2);
  const p: [number, number] = [R * Math.pow(Math.cos(t), 2 / N), H * Math.pow(Math.sin(t), 2 / N)];
  if (i) d += Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]);
  profile.push([p[0], p[1], d]);
}
function down(a: number, d: number): Vec {
  const end = profile[60];
  if (d >= end[2]) return [Math.sin(a) * R, end[2] - d, Math.cos(a) * R];
  const i = Math.max(1, profile.findIndex((p) => p[2] >= d));
  const [p, q] = [profile[i - 1], profile[i]];
  const u = Math.max(0, (d - p[2]) / (q[2] - p[2]));
  const r = p[0] + (q[0] - p[0]) * u;
  return [Math.sin(a) * r, p[1] + (q[1] - p[1]) * u, Math.cos(a) * r];
}

export type Lock = {
  path: (u: number) => Vec;
  width: number;
  thick?: number; // against the width
  blunt?: number; // 0 ends in a point, 1 keeps its width
  root?: number; // width where it starts, against the widest part
  steps?: number;
  shade?: number;
  streak?: boolean;
  color?: string;
  face?: (p: Vec, u: number) => Vec; // which way the flat side looks
  ball?: boolean; // round instead of tapered
  taper?: (u: number) => number; // of the width along a ribbon
  deep?: (u: number) => number; // of the thickness along a ribbon
  ribbon?: boolean; // an even, rounded strand with painted light, for curls
  axis?: (u: number) => Vec; // what a curl winds around
  sheet?: (v: number) => (u: number) => Vec; // side by side strands as one surface, `v` across
};

// Grows out of the scalp at `d` from the crown and bends along it.
type Tuft = { a: number; d: number; len: number; width: number; lift?: number; tip?: number; rise?: number; sweep?: number; curl?: number; seed?: number };
function tuft({ a, d, len, width, lift = 0.03, tip = 0.1, rise = 0, sweep = 0, curl = 0, seed = 0 }: Tuft): Lock {
  return {
    width,
    path: (u) => {
      const q = down(a + sweep * u * u, d + len * u);
      // The whorl sits toward the back, so hair on top falls forward.
      const p = onScalp([q[0], q[1], q[2] - 0.3 * smooth(0.3, 0.6, q[1])]);
      const n = outward(p);
      const out = add(p, n, 0.012 + lift * Math.sin(Math.PI * Math.min(1, u * 1.4)) + tip * u * u);
      out[1] += rise * u * u;
      if (!curl) return out;
      const t = u * Math.PI * 3.2 + seed * 6.28;
      const s = unit(cross(n, [0, 1, 0.01]));
      return add(add(out, s, curl * Math.sin(t)), n, curl * (1 - Math.cos(t)) * 0.7);
    },
  };
}
// Leaves a parting, follows the scalp to the direction `a`, then hangs to `end`.
// How far hair must stay from the middle of the body to rest on the clothes.
const torso = { front: 0.575, back: 0.575 };
type Fall = { root: Vec; a: number; end: number; width: number; lift?: number; flare?: number; sweep?: number; wave?: number; blunt?: number; layer?: number; seed?: number; clear?: { front: number; back: number } };
function fall({ root, a, end, width, lift = 0.05, flare = 0, sweep = 0, wave = 0, blunt = 0, layer = 0, seed = 0, clear = torso }: Fall): Lock {
  const y = Math.max(end, 0.02);
  const from = onScalp(root),
    to = at(a, y);
  const over = Math.max(0.2, Math.hypot(...add(to, from, -1)) * 1.15),
    hang = y - end;
  const turn = over / (over + hang);
  return {
    width,
    blunt,
    steps: hang > 0.7 ? 12 : hang > 0.2 ? 9 : 7,
    path: (u) => {
      const s = u / turn;
      const angle = a + sweep * u * u;
      const p = s < 1 ? onScalp(mix(from, at(angle, y), s)) : at(angle, y - (u - turn) * (over + hang));
      const out = 0.014 + layer + lift * Math.sin(Math.PI * Math.min(1, u * 1.25) * 0.8) + flare * u * u * u;
      const q = add(p, outward(p), out + wave * Math.sin(u * 9 + seed * 6) * u);
      // Long hair rests on the chest and back instead of passing through them.
      const front = Math.cos(a) >= 0 ? 1 : -1;
      const rest = (front > 0 ? clear.front : clear.back) + layer + width * 0.2;
      const k = 1 - smooth(-0.52, -0.3, q[1]);
      if (k && Math.abs(q[2]) < rest) q[2] += (front * rest - q[2]) * k;
      return q;
    },
  };
}
// Combed over the scalp from one point to another.
const comb = (a: number, y: number, to: Vec, width: number, lift = 0.02): Lock => {
  const from = at(a, y);
  return {
    width,
    thick: 0.3,
    root: 0.15,
    blunt: 0.6,
    steps: 9,
    path: (u) => {
      const p = onScalp(mix(from, to, u));
      return add(p, outward(p), 0.004 + lift * Math.sin(Math.PI * u));
    },
  };
};

// An arch over the head from ear to ear, for bands. `u` runs from 0 to 1.
export const arch = (u: number, z: number, grow: number): Vec => {
  const t = Math.PI * u;
  const p = onScalp([-Math.cos(t), Math.sin(t), z]);
  return add(p, outward(p), grow);
};

const spread = (n: number, from: number, to: number) =>
  Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 0.5)) / n);
const wild = (i: number) => rnd(i) - 0.5;

function bangs(end: number, seed: number, { wide = 0.85, sweep = 0, n = 9, width = 0.13, lift = 0.07 } = {}): Lock[] {
  return spread(n, -wide, wide).flatMap((a, i) => {
    const s = seed + i * 7;
    const drop = end - 0.05 * rnd(s) - 0.09 * smooth(0.45, 0.9, Math.abs(a));
    return [
      fall({ root: [a * 0.16, 0.6, 0.1], a: a + 0.05 * wild(s + 1), end: drop, width, lift, sweep: sweep + 0.14 * wild(s + 2), layer: 0.012 * (i % 2) }),
    ];
  });
}
// Rings of tufts from the crown to the hairline.
function crop({ rings, len, width, tip, rise = 0, wildness = 0.5, seed, sides = 1, lift = 0.05 }: {
  rings: [d: number, n: number][]; len: number; width: number; tip: number; rise?: number; wildness?: number; seed: number; sides?: number; lift?: number;
}): Lock[] {
  return rings.flatMap(([d, n], j) =>
    spread(n, -Math.PI, Math.PI).flatMap((a, i) => {
      const s = seed + j * 100 + i * 5;
      const round = Math.abs(a) > 0.95 ? sides : 1;
      // Leave the forehead to the fringe.
      if (d > 0.62 && Math.abs(a) < 0.85) return [];
      return [
        tuft({
          a: a + (wild(s) * 3) / n + (j % 2) * (Math.PI / n),
          d: d + 0.05 * wild(s + 1),
          len: len * (0.85 + 0.35 * rnd(s + 2)) * round,
          width: width * (0.85 + 0.3 * rnd(s + 3)),
          tip: tip * (0.6 + 0.8 * rnd(s + 4)) * round,
          rise: rise * (0.6 + 0.8 * rnd(s + 4)) * Math.max(0, 1 - d * 0.9),
          lift,
          sweep: wildness * wild(s + 5) * 1.6,
        }),
      ];
    }),
  );
}
// A hair tie around the base of a tail.
function band(center: Vec, dir: Vec, r: number, color: string): Lock {
  const side = unit(cross(dir, [0, 1, 0])),
    up = cross(side, dir);
  const at = (u: number) => add(add(center, side, Math.cos(u * 6.5) * r), up, Math.sin(u * 6.5) * r);
  return { color, width: 0.055, thick: 1, blunt: 1, steps: 16, path: at, face: (p) => unit(add(p, center, -1)) };
}
function tail(tie: Vec, dir: Vec, length: number, n: number, seed: number, fat = 1): Lock[] {
  return Array.from({ length: n }, (_, i) => {
    const s = seed + i * 11,
      t = (i / n) * Math.PI * 2,
      r = 0.1 * fat * (i % 3 === 0 ? 0.4 : 1);
    const side = unit(cross(dir, [0, 1, 0]));
    const off = add([0, Math.sin(t) * r * 0.8, 0], side, Math.cos(t) * r);
    const reach = add(tie, dir, 0.34 + 0.08 * rnd(s));
    const drop = length * (0.86 + 0.2 * rnd(s + 1));
    const path = [
      add(tie, off, 0.35),
      add(add(reach, off, 1.5), [0, 0.16, 0]),
      add(add(reach, off, 2.1), [0, -drop * 0.55, 0]),
      add(add(add(tie, dir, 0.17), off, 0.8 + rnd(s + 2)), [0, -drop, 0]),
    ];
    const middle = add(tie, dir, 0.2);
    return {
      width: 0.13 * fat,
      thick: 0.5,
      steps: 12,
      path: (u: number) => bez(path, u),
      face: (p: Vec) => unit(add([p[0], 0, p[2]], [middle[0], 0, middle[2]], -1)),
    };
  });
}

// One long strand: it leaves the parting, lies on the scalp, and from about eye
// level winds around an axis, tighter and tighter toward its end. The axis is a
// smooth curve through `over`, kept outside the head and the clothes.
type Curl = {
  over: Vec[];
  r: number; // of the winding
  width: number; // half of the strand where it curls
  flat: number; // half of the strand on the crown
  pitch: number; // drop per turn
  from: number; // height where it begins to wind
  hand: number; // 1 or -1, the way it turns
  clear: { front: number; back: number };
  shade?: number;
  seed: number;
  phase?: number; // where on the turn it begins
};
function ringlet({ over, r, width, flat, pitch, from, hand, clear, shade, seed, phase = 0 }: Curl): Lock {
  const curve = new CatmullRomCurve3(over.map((p) => new Vector3(...p)), false, 'centripetal');
  const N = 70;
  let length = 0;
  let start = Infinity;
  const axis: { at: Vec; s: number }[] = [];
  for (let i = 0; i <= N; i++) {
    let p = curve.getPoint(i / N).toArray() as Vec;
    // Outside the head, down to the chin.
    if (p[1] > -0.62) {
      const skin = onScalp(p);
      const n = outward(skin);
      const away = (p[0] - skin[0]) * n[0] + (p[1] - skin[1]) * n[1] + (p[2] - skin[2]) * n[2];
      const gap = 0.02 + r * smooth(from + 0.1, from - 0.25, p[1]);
      if (away < gap) p = add(p, n, (gap - away) * (1 - smooth(-0.45, -0.62, p[1])));
    }
    p[1] += crown(p);
    // In front of the chest or behind the back.
    const low = smooth(-0.3, -0.5, p[1]);
    const side = p[2] >= 0 ? 1 : -1;
    const rest = (side > 0 ? clear.front : clear.back) + r + 0.045;
    if (low && Math.abs(p[0]) < 0.9 && Math.abs(p[2]) < rest) p[2] += (side * rest - p[2]) * low;
    if (i) length += Math.hypot(...add(p, axis[i - 1].at, -1));
    if (p[1] < from && start === Infinity) start = length;
    axis.push({ at: p, s: length });
  }
  start = Math.min(start, length);
  const curled = length - start;
  const wound = (s: number) => smooth(start - 0.1, start + 0.42, s);
  // Few steps on the smooth crown, most of them where it turns.
  const lead = curled > 0.05 ? 0.24 : 0.9;
  const place = (u: number) => (u < lead ? (u / lead) * start : start + ((u - lead) / (1 - lead)) * curled);
  const turns = (x: number) => ((x * x) / (x + 0.16) / pitch) * (0.85 + (0.4 * x) / (curled || 1));
  const along = (u: number) => {
    const s = place(u);
    let i = 1;
    while (i < N && axis[i].s < s) i++;
    const [a, b] = [axis[i - 1], axis[i]];
    const at = mix(a.at, b.at, Math.min(1, (s - a.s) / (b.s - a.s || 1)));
    const t = unit(add(axis[Math.min(N, i + 1)].at, axis[Math.max(0, i - 2)].at, -1));
    const n = mix(outward(onScalp(at)), unit([at[0], 0, at[2]]), smooth(0.3, -0.1, at[1]));
    const b2 = unit(cross(t, n));
    const n2 = cross(b2, t);
    const x = Math.max(0, s - start);
    const turn = hand * (Math.PI * 2 * turns(x) + 0.5 * wound(s) * Math.sin(s * 4.1 + seed * 2)) + phase * wound(s);
    const radial = add(mix([0, 0, 0], n2, Math.cos(turn)), b2, Math.sin(turn));
    const k = wound(s) * (1 + 0.16 * Math.sin(s * 5 + seed)) * (1 - 0.4 * smooth(0.75, 1, u));
    // A slow wave on the way down from the parting.
    const sway = 0.018 * Math.sin(s * 6 + seed) * smooth(0.1, 0.5, s) * (1 - wound(s));
    return { at: add(at, b2, sway), radial, k };
  };
  return {
    width: flat,
    thick: 0.036 / flat,
    ribbon: true,
    root: 0.5,
    shade,
    steps: Math.round(7 + turns(curled) * 11),
    path: (u) => {
      const { at, radial, k } = along(u);
      return add(at, radial, r * k);
    },
    axis: (u) => along(u).at,
    face: (_, u) => along(u).radial,
    taper: (u) => 1 + (width / flat - 1) * wound(place(u)),
    deep: (u) => 0.75 + 0.25 * wound(place(u)),
  };
}
// Long curls from a center parting. They lie smooth on the crown, wind from eye
// level down, and nest in layers: long ones below, shorter ones over them. A few
// frame the face and rest on the chest, and some end on the shoulders.
function ringlets(length: number, v: number, clear: { front: number; back: number }): Lock[] {
  const list: Lock[] = [];
  let n = 0;
  type Way = { a: number; root: number; hang?: [x: number, z: number]; end: number; out?: number; lift?: number; size?: number; from?: number; flat?: number; shade?: number; pitch?: number };
  const curl = (d: number, { a, root, hang, end, out = 0.03, lift = 0.008, size = 1, from = 0, flat = 0.15, shade = 1, pitch = 1 }: Way) => {
    const s = 4000 + n++ * 13;
    const fat = size * (0.74 + 0.5 * rnd(s + 5)) * (0.7 + 0.3 * v);
    const q = a + 0.05 * wild(s);
    const point = (y: number, o: number): Vec => {
      const p = at(q, y);
      return add(p, outward(p), o * v);
    };
    const top = onScalp([Math.sin(q) * 0.36, 0.6, root + (Math.cos(q) * 0.44 - root) * 0.62]);
    const low = hang ?? [Math.sin(q) * (0.66 + out * v), Math.cos(q) * (0.66 + out * v)];
    const over: Vec[] = [onScalp([0.012, 0.6, root]), add(top, outward(top), lift * v), point(0.42, lift), point(0.18, lift + 0.12 * out), point(-0.08, 0.02 + 0.6 * out), [low[0] + 0.03 * wild(s + 1), -0.46, low[1]]];
    const tip = end < -0.6 ? end * length + 0.24 * wild(s + 2) : end;
    if (tip < -0.75)
      for (const u of [0.33, 0.66, 1]) over.push([low[0] * (1 - 0.06 * u) + 0.07 * wild(s + 3 + 7 * u), -0.5 + (tip + 0.5) * u, low[1]]);
    list.push(
      ringlet({
        over: over.map(([x, y, z]) => [d * x, y, z]),
        r: 0.088 * fat,
        width: 0.088 * fat,
        flat,
        pitch: 0.34 * pitch * (0.75 + 0.25 * fat) * (0.8 + 0.45 * rnd(s + 7)),
        // Some begin to wave above the eyes, so the curls do not start in a line.
        from: from + 0.2 * wild(s + 8) + (rnd(s + 11) > 0.6 ? 0.24 : 0),
        hand: rnd(s + 9) > 0.35 ? d : -d,
        phase: 1.6 * wild(s + 12),
        shade: shade * (0.96 + 0.08 * rnd(s + 10)),
        seed: s,
        clear,
      }),
    );
  };
  for (const d of [-1, 1]) {
    // A soft body of hair that fills in behind the curls.
    for (const [i, x] of [0.1, 0.32, 0.54, 0.72].entries())
      curl(d, { a: 3.02 - i * 0.36, root: -0.3 + i * 0.05, hang: [x, -clear.back - 0.02], end: -1.3 + 0.05 * i, size: 0.5, flat: 0.15, from: -0.15, shade: 0.9, pitch: 3 });
    // The back: long spirals side by side, longest in the middle, and shorter ones
    // that lie over them.
    for (const [i, x] of [0.13, 0.36, 0.58, 0.8].entries())
      curl(d, { a: 2.98 - i * 0.33, root: -0.3 + i * 0.07, hang: [x, -clear.back - 0.17], end: -1.72 + 0.11 * i, out: 0.09, lift: 0.015, shade: 0.97, size: 1.05 });
    for (const [i, x] of [0.25, 0.49, 0.73].entries())
      curl(d, { a: 2.82 - i * 0.36, root: -0.24 + i * 0.09, hang: [x, -clear.back - 0.38], end: [-1.05, -1.3, -0.92][i], out: 0.2, lift: 0.03, size: 1.1 });
    // Over the ears and shoulders, in three layers that swell outward.
    for (const [i, a] of [2.15, 1.86, 1.6, 1.36].entries())
      curl(d, { a, root: -0.08 + i * 0.09, end: -0.4, out: 0.12 + 0.06 * (i % 2), lift: 0.018, from: 0.08, size: 1.1 });
    for (const [i, a] of [2.0, 1.68, 1.4].entries())
      curl(d, { a, root: -0.03 + i * 0.1, end: -0.42, out: 0.31 + 0.05 * (i % 2), lift: 0.03, from: 0.16, size: 1.2 });
    // Beside the cheeks, side by side on the chest, with fuller ones around them.
    curl(d, { a: 1.32, root: 0.16, hang: [0.74, 0.6], end: -1.15, out: 0.2, lift: 0.03, from: 0.08, size: 1.12 });
    curl(d, { a: 1.13, root: 0.24, hang: [0.51, 0.62], end: -1.55, out: 0.11, lift: 0.022, from: 0.0, size: 0.98 });
    curl(d, { a: 1.42, root: 0.1, hang: [0.95, 0.62], end: -0.9, out: 0.33, lift: 0.03, from: 0.14, size: 1.12 });
    curl(d, { a: 1.25, root: 0.2, hang: [0.67, 0.75], end: -1.3, out: 0.28, lift: 0.03, from: 0.06, size: 1.05 });
    curl(d, { a: 1.2, root: 0.33, end: -0.44, out: 0.16, lift: -0.02, from: -0.02, size: 1.05, flat: 0.17 });
    // Two loose waves beside the parting.
    for (const [i, z] of [0.1, -0.12].entries()) {
      const s = 5000 + i * 9 + d;
      const high = (0.008 + 0.018 * rnd(s)) * v;
      const over: Vec[] = [[0.01, 0.58, z], [0.08, 0.6 + high, z + 0.02], [0.28, 0.6 + high * 0.9, z + 0.05 * wild(s + 1)], [0.52, 0.48, z - 0.05], [0.66, 0.2, z - 0.09], [0.71, -0.05, z - 0.11]];
      list.push(ringlet({ over: over.map(([x, y, w]) => [d * x, y, w]), r: 0.03, width: 0.09, flat: 0.12, pitch: 0.4, from: 0.05, hand: d, seed: s, shade: 1.02, clear }));
    }
    // Swept from the parting across the corners of the forehead: one smooth surface with
    // the strands drawn in it, and a thin wisp that hangs free below.
    const sweep = (i: number, lift: number, wide: number) => {
      const s = 4900 + d;
      // Up to 3 they follow one another down the forehead; past that lies the rim.
      const [k, rim, high] = [Math.min(3, i), Math.max(0, i - 3) * 0.075, (1.6 - i + Math.hypot(1.6 - i, 0.9)) / 2];
      const [far, up] = [1.12 - 0.083 * k, 0.19 - 0.08 * k];
      const over = ([[0.17 - 0.03 * k + 0.2 * high, 0.53 - rim, 0.004], [0.27 + 0.12 * high, 0.43 - rim, 0.025], [0.5 - 0.5 * rim, 0.26 - rim, 0.04], [far - 0.06 - rim, 0.06 - 0.5 * rim, 0.035], [far + 0.09 - rim, -0.14, 0.04], [far + 0.08 - 0.3 * rim, -0.28, 0.04]] as [number, number, number][]).map(
        ([a, y, o], j) => {
          const p = at(d * (a + (j > 2 ? 0.05 * wild(s + j) : 0)), Math.min(0.59, y + (j < 3 ? up : j === 3 ? 0.6 * up : 0)));
          return add(p, outward(p), o + lift);
        },
      );
      return ringlet({ over: [onScalp([d * -0.012, 0.6, 0.16 + 0.06 * Math.min(4, i + 1)]), ...over], r: 0.03, width: wide, flat: wide, pitch: 0.4, from: -1, hand: d, seed: s, clear });
    };
    list.push({ ...sweep(2, 0.02, 0.1), steps: 17, sheet: (v) => sweep(-2.7 + 7.1 * v, 0.02, 0.1).path });
    list.push(sweep(4, 0.045, 0.035));
  }
  // One down the middle of the back, over the parting.
  curl(1, { a: Math.PI, root: -0.2, hang: [0.0, -clear.back - 0.22], end: -1.5, out: 0.08, lift: 0.02, pitch: 1.5 });
  return list;
}

// `brim` is where a hat starts: hair above it lies flat, and hair that would be
// entirely hidden is left out.
export function styleLocks(style: Look['hair']['style'], length = 1, volume = 1, brim = Infinity, tie = '#c8324a', clear = torso): Lock[] {
  const v = volume;
  const part = (x: number, i: number, n: number): Vec => [x, 0.58, 0.42 - (0.85 * i) / n];
  let list: Lock[] = [];
  if (style === 'short')
    list = [
      ...crop({ rings: [[0.04, 6], [0.2, 11], [0.38, 15], [0.55, 18]], len: 0.36 * length, width: 0.1, tip: 0.035 * v, lift: 0.03, seed: 300, sides: 0.75, wildness: 0.3 }),
      ...crop({ rings: [[0.66, 26], [0.8, 30], [0.92, 30]], len: 0.36 * length, width: 0.085, tip: 0.02, lift: 0.022, seed: 330, wildness: 0.2, sides: 0.85 }),
      ...bangs(0.2, 340, { n: 10, sweep: 0.25, width: 0.11, lift: 0.09 * v }),
    ];
  else if (style === 'messy')
    list = [
      ...crop({ rings: [[0.02, 7], [0.2, 11], [0.4, 15], [0.58, 18], [0.76, 20], [0.94, 20]], len: 0.38 * length, width: 0.14, tip: 0.19 * v, rise: 0.12 * v, seed: 10, wildness: 0.7 }),
      ...bangs(0.13, 50, { n: 11, lift: 0.1 * v }),
    ];
  else if (style === 'spiky')
    list = [
      ...crop({ rings: [[0.04, 6], [0.2, 10], [0.38, 13], [0.56, 16]], len: 0.38 * length, width: 0.19, tip: 0.27 * v, rise: 0.13 * v, seed: 500, wildness: 0.5 }),
      ...crop({ rings: [[0.74, 18], [0.9, 20], [1.02, 20]], len: 0.32 * length, width: 0.14, tip: 0.15 * v, seed: 540, wildness: 0.4, sides: 0.9 }),
      // The front stands up and off to one side.
      ...spread(8, -0.8, 0.8).map((a, i) =>
        tuft({ a, d: 0.52, len: 0.3, width: 0.17, lift: 0.1, tip: 0.2 * v, rise: 0.17 * v, sweep: 0.35 + 0.3 * wild(560 + i) }),
      ),
      ...bangs(0.22, 580, { n: 7, wide: 0.75, sweep: 0.2, width: 0.12, lift: 0.1 * v }),
    ];
  else if (style === 'swept')
    list = [
      ...crop({ rings: [[0.66, 26], [0.8, 30], [0.92, 30]], len: 0.4 * length, width: 0.085, tip: 0.012, lift: 0.022, seed: 700, wildness: 0.16, sides: 0.9 }),
      // Everything on top flows from a side parting.
      ...Array.from({ length: 26 }, (_, i) => {
        const s = 720 + i * 5,
          j = i % 13;
        return fall({ root: part(-0.3, j, 13), a: 0.12 + (j / 12) * 2.5 + 0.1 * wild(s), end: 0.17 + 0.05 * wild(s + 1) - 0.12 * smooth(0.5, 1.4, j / 12 + 0.6), width: 0.15, lift: (0.12 + 0.05 * (i % 2)) * v, sweep: 0.12, layer: i < 13 ? 0 : 0.03 });
      }),
      ...Array.from({ length: 11 }, (_, i) =>
        fall({ root: part(-0.3, i, 11), a: -0.55 - (i / 10) * 2.2, end: 0.13 + 0.05 * wild(760 + i), width: 0.14, lift: 0.05 * v }),
      ),
    ];
  else if (style === 'curly')
    list = [
      ...[[0.03, 6], [0.2, 11], [0.38, 15], [0.56, 18], [0.74, 21], [0.9, 21]].flatMap(([d, n], j) =>
        spread(n, -Math.PI, Math.PI).flatMap((a, i) => {
          const s = 900 + j * 100 + i * 7;
          if (d > 0.8 && Math.abs(a) < 0.8) return [];
          return [
            {
              ...tuft({ a: a + (2 * wild(s)) / n, d: d + 0.07 * wild(s + 1), len: 0.24 * length, width: 0.088, lift: 0.1 * v, tip: 0.07 * v, sweep: 0.5 * wild(s + 2), curl: 0.062, seed: rnd(s + 3) }),
              thick: 0.85,
              blunt: 0.55,
              steps: 9,
            },
          ];
        }),
      ),
    ];
  else if (style === 'fringe')
    list = [[0.62, 28], [0.75, 32], [0.88, 32]].flatMap(([d, n], j) =>
      spread(n, 1.25, Math.PI * 2 - 1.25).map((a, i) =>
        tuft({ a: a + 0.1 * wild(1200 + j * 50 + i), d, len: 0.36 * length, width: 0.09, tip: 0.025 * v, lift: 0.03 * v, sweep: 0.2 * wild(1300 + j * 50 + i) }),
      ),
    );
  else if (style === 'bob' || style === 'long') {
    const long = style === 'long';
    const drop = long ? -0.5 - 0.95 * length : -0.36 - 0.12 * (length - 1) * 2;
    for (let layer = 0; layer < 2; layer++)
      spread(long ? 17 : 24, long ? 1.75 : 0.95, Math.PI * 2 - (long ? 1.75 : 0.95)).forEach((a, i) => {
        const s = 1500 + layer * 200 + i * 5;
        list.push(
          fall({
            root: [Math.sin(a) * 0.12, 0.58, -0.12 + 0.2 * Math.cos(a)],
            a: a + 0.05 * wild(s),
            end: drop + (long ? 0.22 : 0.07) * wild(s + 1) + layer * (long ? 0.12 : 0.03),
            width: long ? 0.2 : 0.17,
            lift: (0.06 + layer * 0.035) * v,
            flare: long ? 0.05 * wild(s + 2) : -0.035,
            wave: long ? 0.02 : 0,
            seed: rnd(s + 3),
            clear,
            blunt: long ? 0.12 : 0.45,
            layer: layer * 0.025,
          }),
        );
      });
    for (const d of [-1, 1]) {
      // Long hair keeps short locks over the ears and lets two fall in front.
      if (long)
        spread(5, 0.98, 1.8).forEach((a, i) =>
          list.push(fall({ root: [d * 0.1, 0.58, 0.05], a: d * a, end: -0.38 - 0.04 * rnd(1900 + i), width: 0.17, lift: 0.08 * v, blunt: 0.2, layer: 0.02 * (i % 2) })),
        );
      const lengths = long ? [-0.98 * length, -0.72 * length] : [-0.3];
      lengths.forEach((end, i) =>
        list.push(
          fall({ root: [d * 0.06, 0.58, 0.2], a: d * (0.86 + i * 0.13), end, clear, width: 0.135, lift: 0.085 * v, sweep: d * (long ? 0.12 : 0.04), layer: 0.02 + 0.015 * i }),
        ),
      );
    }
    list.push(...bangs(0.12, 1700, { n: 11, wide: 0.78, width: 0.125, lift: 0.085 * v }));
  } else if (style === 'ponytail' || style === 'bun' || style === 'pigtails') {
    const ties: Vec[] =
      style === 'pigtails' ? [-1, 1].map((d) => [d * 0.6, 0.2, -0.16] as Vec) : [[0, style === 'bun' ? 0.42 : 0.3, style === 'bun' ? -0.42 : -0.6]];
    for (const knot of ties) {
      const d = Math.sign(knot[0]);
      if (style === 'bun') {
        // Swept up in two layers of tiles, each strand lying over the next, so none
        // cuts through another. They narrow toward the knot.
        const sweep = (n: number, high: number, over: number, reach: number) =>
          spread(n, -Math.PI, Math.PI).forEach((a, i) => {
            const away = Math.abs(a);
            const low = 0.29 - 0.42 * smooth(0.75, 1.3, away) - 0.2 * smooth(1.6, 2.6, away);
            const from = at(a, Math.min(0.5, low + high)),
              to = onScalp(knot);
            const path = (u: number) => {
              const p = onScalp(mix(from, to, u));
              return add(p, outward(p), 0.012 + over * smooth(0, 0.25, u) + 0.03 * v * Math.sin(Math.PI * u));
            };
            list.push({
              path, width: reach, thick: 0.22, root: high ? 0.3 : 0.55, blunt: 0.3, steps: 14, shade: 0.94 + 0.12 * rnd(2600 + i + n),
              face: (p) => {
                const n = outward(onScalp(p));
                const flow = add(to, from, -1);
                return unit(add(n, unit(cross(n, flow)), a > 0 ? 0.2 : -0.2));
              },
            });
          });
        sweep(40, 0, 0, 0.1);
        sweep(26, 0.24, 0.03, 0.125);
      }
      const line = style === 'bun' ? [] : d ? spread(17, 0.02, Math.PI - 0.02).map((a) => a * d) : spread(34, -Math.PI, Math.PI);
      line.forEach((a, i) => {
        const away = Math.abs(a);
        const low = 0.29 - 0.42 * smooth(0.75, 1.3, away) - 0.2 * smooth(1.6, 2.6, away);
        list.push(comb(a, low, onScalp(knot), 0.13, 0.035 * v + 0.02 * (i % 2)));
        // Fill the crown between the hairline and the tie.
        if (away < 2) list.push(comb(a, Math.min(0.45, low + 0.2), onScalp(knot), 0.14, 0.05 * v + 0.012 * (i % 3)));
      });
      if (style === 'bun') {
        const r = 0.215 * v,
          c: Vec = [0, 0.6 + 0.4 * (v - 1), -0.42 + 0.2 * (v - 1)];
        // A solid ball inside, so no gap opens where the strands meet on top.
        list.push({ width: r * 0.97, thick: 1, root: 0.45, blunt: 1, steps: 14, shade: 0.9, ball: true, path: (u) => add(c, [0, (u * 2 - 1) * r * 0.8, 0]), face: () => [0, 0, 1] });
        for (let i = 0; i < 14; i++) {
          const t = (i / 14) * Math.PI * 2;
          list.push({
            width: 0.1, thick: 0.6, blunt: 0.4, steps: 11,
            path: (u) => {
              const q = t + u * 2.2, e = -0.9 + u * 2.47;
              return add(c, [Math.cos(q) * Math.cos(e) * r, Math.sin(e) * r * 0.84, Math.sin(q) * Math.cos(e) * r]);
            },
            face: (p) => unit(add(p, c, -1)),
          });
        }
      }
      else {
        const dir: Vec = d ? unit([d, 0.12, -0.35]) : unit([0, 0.25, -0.97]);
        list.push(
          ...tail(onScalp(knot), dir, (d ? 0.66 : 0.98) * length, 15, 2100 + d * 50, d ? 1.05 : 1.15),
          band(add(onScalp(knot), dir, 0.07), dir, 0.115, tie),
        );
      }
      // From the parting down the back of the head to each side.
      if (d)
        for (let i = 0; i < 16; i++) {
          const t = 0.15 + (i / 15) * 2.75;
          const from = onScalp([d * 0.012, Math.cos(t) * 0.6, -Math.sin(t) * 0.6]);
          list.push({
            width: 0.12, thick: 0.35, blunt: 0.6, steps: 8,
            path: (u) => {
              const q = onScalp(mix([from[0], Math.max(from[1], -0.36), from[2]], onScalp(knot), u));
              return add(q, outward(q), 0.006 + (0.03 + 0.012 * (i % 2)) * Math.sin(Math.PI * u));
            },
          });
        }
    }
    if (style !== 'bun') list.push(...bangs(0.14, 2300, { n: 9, wide: 0.72, sweep: 0.18, width: 0.13, lift: 0.08 * v }));
    if (style === 'ponytail')
      for (const d of [-1, 1])
        list.push(fall({ root: [d * 0.06, 0.58, 0.2], a: d * 0.88, end: -0.34, width: 0.1, lift: 0.07, sweep: d * 0.06, layer: 0.02 }));
  }
  if (style === 'ringlets') list = ringlets(length, volume, clear);
  if (brim === Infinity) return list;
  // Under a hat, keep only the part that hangs below it. Each lock starts just
  // inside the hat, flat on the head, and regains its volume below the edge.
  return list.flatMap((lock) => {
    let start = 0;
    for (let i = 0; i <= 40; i++) if (lock.path(i / 40)[1] > brim + 0.05) start = i / 40;
    if (start > 0.9 || lock.path(1)[1] > brim - 0.04) return [];
    const later = (u: number) => start + (1 - start) * u;
    const path = (u: number) => {
      const p = lock.path(later(u));
      if (style === 'ringlets') p[1] = Math.min(brim, p[1]);
      const flat = onScalp(p);
      return mix(p, add(flat, outward(flat), 0.004), smooth(brim - 0.16, brim - 0.01, p[1]));
    };
    const { face } = lock;
    return [{ ...lock, path, thick: lock.ribbon ? lock.thick : 0.25, ...(face && { face: (p: Vec, u: number) => face(p, later(u)) }), ...(lock.deep && { deep: (u: number) => lock.deep!(later(u)) }), ...(lock.taper && { taper: (u: number) => lock.taper!(later(u)) }) }];
  });
}

// Lowest point of the scalp cap in each direction, by style. Null shows no scalp.
export function hairline(style: Look['hair']['style']) {
  if (style === 'bald') return null;
  if (style === 'fringe')
    return (a: number) => {
      const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      return 0.3 - 0.36 * smooth(1.2, 1.35, t) - 0.2 * smooth(1.5, 2.1, t);
    };
  if (style === 'ringlets')
    return (a: number) => {
      const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      // Peaks under the parting, then follows the hair swept to each side.
      return 0.4 - 0.18 * smooth(0, 0.55, t) - 0.5 * smooth(0.5, 1, t) - 0.18 * smooth(1.2, 2, t);
    };
  const back = { long: -0.42, bob: -0.36, ponytail: -0.2, pigtails: -0.2, bun: -0.16 }[style as string] ?? -0.27;
  const front = style === 'buzz' ? 0.26 : 0.3;
  const ear = style === 'long' || style === 'bob' ? -0.25 : style === 'spiky' || style === 'messy' ? -0.08 : -0.03;
  return (a: number) => {
    const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    return front + (ear - front) * smooth(0.82, 1.12, t) + (back - ear) * smooth(1.45, 2.1, t);
  };
}

// One mesh, colored per vertex so neighboring locks stay readable.
export function hairMesh(locks: Lock[], low: ((a: number) => number) | null, color: string, streak = color, open = false, roots?: string) {
  const p: number[] = [],
    c: number[] = [],
    axes: number[] = [],
    index: number[] = [];
  const base = new Color(color),
    second = new Color(streak),
    dark = roots ? new Color(roots) : base;
  const tint = new Color(),
    shadow = new Color();
  const paint = (k: Color, shade: number) => c.push(k.r * shade, k.g * shade, k.b * shade);
  if (low) {
    const around = 56,
      tall = 12;
    for (let j = 0; j <= tall; j++)
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * Math.PI * 2 - Math.PI;
        const end = low(a);
        // An open cap leaves the top of the head bare.
        const start = open ? 0.3 : H;
        const y = start - (start - end) * Math.pow(j / tall, 1.6);
        const top = open ? at(a, y) : j === 0 ? ([0, H, 0] as Vec) : at(a, y);
        // The last ring tucks under the skin so the edge never floats.
        const edge = j === tall || (open && j === 0) ? -0.03 : 0.006;
        p.push(...add(add(top, outward(top), edge), [0, roots ? crown(top) : 0, 0]));
        paint(roots ? shadow.copy(dark).lerp(base, 0.5) : base, roots ? 0.95 : 0.72);
      }
    for (let j = 0; j < tall; j++)
      for (let i = 0; i < around; i++) {
        if (open && Math.abs(i + 0.5 - around / 2) < 10) continue; // bare forehead
        const a = j * (around + 1) + i,
          b = a + around + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
  }
  axes.push(...p);
  // Rounded strands side by side, with the edges tucked under.
  const sheet = (across: NonNullable<Lock['sheet']>, steps: number) => {
    const strands = 8,
      wide = strands * 4,
      start = p.length / 3;
    const lines = Array.from({ length: wide + 1 }, (_, k) => across(k / wide));
    const flip = cross(add(lines[wide](0.5), lines[0](0.5), -1), add(lines[0](0.7), lines[0](0.3), -1));
    const out = outward(onScalp(lines[wide / 2](0.5)));
    const inside = flip[0] * out[0] + flip[1] * out[1] + flip[2] * out[2] < 0;
    for (let j = 0; j <= steps; j++)
      for (let k = 0; k <= wide; k++) {
        const grown = smooth(0, 0.35, j / steps);
        const q = lines[k](j / steps),
          edge = !k || k === wide;
        const round = Math.sqrt(Math.sin(((k % 4) / 4) * Math.PI));
        const point = add(q, outward(onScalp(q)), edge ? -0.05 * grown : 0.016 * round * grown);
        p.push(...point);
        axes.push(...point);
        tint.copy(base).lerp(dark, 0.45 * smooth(-0.5, 0.5, q[1]));
        paint(tint, edge ? 0.8 : 0.96 + 0.05 * round);
        if (!j || !k) continue;
        const [a, b, c1, d1] = [start + (j - 1) * (wide + 1) + k - 1, start + (j - 1) * (wide + 1) + k, start + j * (wide + 1) + k - 1, start + j * (wide + 1) + k];
        index.push(...(inside ? [a, c1, b, b, c1, d1] : [a, b, c1, b, d1, c1]));
      }
  };
  locks.forEach((lock, n) => {
    const { path, width, thick = 0.38, blunt = 0, steps = 7, root = 0.55, face = outward } = lock;
    const start = p.length / 3;
    const own = lock.color ? new Color(lock.color) : null;
    const ring = lock.ribbon ? 8 : 6;
    if (lock.sheet) {
      sheet(lock.sheet, steps);
      return;
    }
    const tone = lock.shade ?? 0.86 + 0.3 * rnd(n * 3 + 1);
    for (let j = 0; j <= steps; j++) {
      const u = j / steps;
      const q = path(u);
      const middle = lock.axis?.(u) ?? q;
      for (let k = 0; k < ring; k++) axes.push(...middle);
      const flat = face(q, u);
      const t = unit(add(path(Math.min(1, u + 0.03)), path(Math.max(0, u - 0.03)), -1));
      const side = unit(cross(t, flat));
      const up = unit(cross(side, t));
      const swell = root + (1 - root) * smooth(0, 0.35, u);
      const taper = Math.pow(1 - u, 0.7);
      const w = lock.ball ? width * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) + 0.001 : width * swell * (j === steps ? 0.03 + blunt * 0.4 : taper + (1 - taper) * blunt);
      if (lock.ribbon) {
        // Tapers only near the ends. What faces the head lies in soft shade.
        const end = Math.sqrt(Math.max(0, 1 - Math.pow(u, 8)));
        const wide = width * (lock.taper?.(u) ?? 1) * swell * end + 0.002;
        const n = outward(onScalp(q));
        tint.copy(base).lerp(dark, 0.45 * smooth(-0.5, 0.5, q[1]));
        for (let k = 0; k < ring; k++) {
          const e = (k / ring) * Math.PI * 2;
          const [a, b] = [Math.cos(e), Math.sin(e)];
          p.push(...add(add(q, side, a * wide), up, b * width * thick * (lock.deep?.(u) ?? 1) * (0.3 + 0.7 * end)));
          const out = b * (up[0] * n[0] + up[1] * n[1] + up[2] * n[2]);
          shadow.copy(dark).lerp(tint, smooth(-1.1, 0.4, out));
          paint(shadow, tone * (0.94 + 0.06 * out));
        }
        continue;
      }
      for (let k = 0; k < ring; k++) {
        const e = (k / ring) * Math.PI * 2;
        p.push(...add(add(q, side, Math.cos(e) * w), up, Math.sin(e) * w * thick));
        paint(own ?? (lock.streak ? second : base), own ? 1 : tone * (0.74 + 0.34 * u));
      }
    }
    for (let j = 0; j < steps; j++)
      for (let k = 0; k < ring; k++) {
        const a = start + j * ring + k,
          b = start + j * ring + ((k + 1) % ring);
        index.push(a, a + ring, b, b, a + ring, b + ring);
      }
    const last = start + steps * ring;
    for (let k = 1; k < ring - 1; k++) index.push(last, last + k + 1, last + k);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  g.setIndex(index);
  g.userData.axis = Float32Array.from(axes); // the middle of the strand at each point
  g.computeVertexNormals();
  return g;
}

// Where each hat's edge sits on the head.
export const brims: Record<string, number> = { cap: 0.3, beanie: 0.2, police: 0.34, sunhat: 0.3, hardhat: 0.3 };

export function hairOf(look: Look) {
  const { style, color, streak, length, volume } = look.hair;
  const brim = look.headwear ? (brims[look.headwear.kind] ?? Infinity) : Infinity;
  const chest = look.body === 'round' ? 0.675 : 0.575;
  const rest = (look.body === 'round' ? 0.6 : 0.5) / look.head + 0.03;
  const clear = style === 'ringlets' ? { front: rest, back: look.top.style === 'hoodie' ? 0.83 / look.head : rest } : { front: chest, back: look.top.style === 'hoodie' ? 0.83 : chest };
  const locks = styleLocks(style, length, volume, brim, look.hair.tie, clear);
  if (streak)
    locks.push({ ...fall({ root: [0.07, 0.58, 0.3], a: 0.5, end: style === 'long' ? -0.55 : 0.02, width: 0.12, lift: 0.12, layer: 0.045 }), streak: true });
  const bare = style === 'bald' || (style !== 'buzz' && !locks.length && brim === Infinity);
  return hairMesh(locks, bare ? null : hairline(style), color, streak, style === 'fringe', style === 'ringlets' ? (look.hair.roots ?? '#' + new Color(color).multiply(new Color('#cdb9a6')).getHexString()) : undefined);
}

// Long hair hangs from the head but lies on the body. When the head turns or tips,
// the lengths stay with the body, and a raised arm pushes them aside. `rest` holds
// the points and normals of the mesh as it was made, so any frame can come first.
// How far a point in front of a box, or just inside its front, goes back to be hidden
// in it. Near the outline it stays, so that a curl seems to slip behind.
function behind(q: number[], at: number[], r: ArrayLike<number>) {
  const v = [q[0] - at[0], q[1] - at[1], q[2] - at[2]];
  const local = [0, 1, 2].map((k) => r[k * 3] * v[0] + r[k * 3 + 1] * v[1] + r[k * 3 + 2] * v[2]);
  const reach = [[-0.5, 0.5], [-1.55, 0.47], [-0.5, 0.5]];
  let [enter, leave] = [-Infinity, Infinity];
  for (const k of [0, 1, 2]) {
    const go = -r[k * 3 + 2] || 1e-6;
    const [a, b] = reach[k].map((edge) => (edge - local[k]) / go);
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  if (enter >= leave || leave < 0 || enter > 0.6 || enter < -0.4) return 0;
  const inside = Math.min(
    ...[0, 1, 2].map((k) => {
      const deep = local[k] - r[k * 3 + 2] * (enter + 0.25);
      return Math.min(deep - reach[k][0], reach[k][1] - deep);
    }),
  );
  return (enter + 0.4) * smooth(-0.02, 0.1, inside);
}
type Pushed = { swing: number; spread: number; shift: number[]; side: number };
export function drape(g: BufferGeometry, rest: { p: Float32Array; n: Float32Array }, size: number, turn: Vec, arms: Pushed[]) {
  const p = g.attributes.position.array as Float32Array,
    n = g.attributes.normal.array as Float32Array;
  const lift = 0.51 * (size - 1);
  const m = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...turn))).elements;
  const boxes = arms.map(({ swing, spread, shift, side }) => ({
    side,
    raised: smooth(1.5, 1.9, -swing),
    at: [side * 1.49 + shift[0], 1.538 - 2.492 + shift[1], shift[2]],
    m: new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(swing, 0, spread - 0.068 * side))).elements,
  }));
  // Where the head takes a point, and how much of that the body undoes.
  const hang = (x0: number, y0: number, z0: number) => {
    const [x, y, z] = [x0 * size, y0 * size + lift, z0 * size];
    const w = smooth(-0.1, -0.72, y0);
    const h = [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
    return { w, q: [h[0] + (x - h[0]) * w, h[1] + (y - h[1]) * w, h[2] + (z - h[2]) * w] };
  };
  // An arm moves a whole turn of a curl at once, so that its shape stays.
  const axis = g.userData.axis as Float32Array;
  let [dx, dz] = [0, 0];
  for (let i = 0; i < p.length; i += 3) {
    if (!i || axis[i] !== axis[i - 3] || axis[i + 1] !== axis[i - 2] || axis[i + 2] !== axis[i - 1]) {
      const { q } = hang(axis[i], axis[i + 1], axis[i + 2]);
      const [x, z] = [q[0], q[2]];
      for (const { side, raised, at, m: r } of boxes) {
        // Through the arm toward the middle of the body: how far to the way out.
        const v = [q[0] - at[0], q[1] - at[1], q[2] - at[2]];
        let far = Infinity;
        for (let k = 0; k < 3 && far > 0; k++) {
          const e = k * 3;
          const l = r[e] * v[0] + r[e + 1] * v[1] + r[e + 2] * v[2],
            go = -side * r[e];
          const [low, high] = k === 1 ? [-1.55, 0.47] : [-0.5, 0.5];
          if (l <= low || l >= high) far = 0;
          else if (Math.abs(go) > 1e-6) far = Math.min(far, ((go > 0 ? high : low) - l) / go);
        }
        // Hair near the edge moves aside. What is deep inside stays behind the arm.
        if (far < 0.45) q[0] -= side * far * (1 - smooth(0.15, 0.45, far));
        // A curl in front of a hand raised to the face goes behind it.
        if (raised) q[2] -= raised * behind(q, at, r);
      }
      [dx, dz] = [q[0] - x, q[2] - z];
    }
    const { w, q } = hang(rest.p[i], rest.p[i + 1], rest.p[i + 2]);
    q[0] += dx;
    q[2] += dz;
    p[i] = (m[0] * q[0] + m[1] * q[1] + m[2] * q[2]) / size;
    p[i + 1] = (m[3] * q[0] + m[4] * q[1] + m[5] * q[2] - lift) / size;
    p[i + 2] = (m[6] * q[0] + m[7] * q[1] + m[8] * q[2]) / size;
    const [a, b, c] = [rest.n[i], rest.n[i + 1], rest.n[i + 2]];
    n[i] = a + (m[0] * a + m[1] * b + m[2] * c - a) * w;
    n[i + 1] = b + (m[3] * a + m[4] * b + m[5] * c - b) * w;
    n[i + 2] = c + (m[6] * a + m[7] * b + m[8] * c - c) * w;
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
}

// Short, uneven hair for under the dinosaur hat: `rim` is the hat's lower edge.
export function underHat(rim: (a: number) => number, color: string) {
  const locks: Lock[] = [];
  for (let layer = 0; layer < 3; layer++)
    spread(40, -Math.PI, Math.PI).forEach((a, i) => {
      const s = 40 + layer * 300 + i * 5;
      const away = Math.abs(a);
      const front = 1 - smooth(0.8, 1.05, away);
      const back = smooth(1.5, 2, away);
      // Ends of the hair: above the brows, beside the ears, and at the nape.
      const end = 0.17 * front + (1 - front) * (0.0 - 0.27 * back) + 0.1 * wild(s) + layer * 0.045;
      const top = Math.min(0.44, rim(a) + 0.12);
      if (top - end < 0.06) return;
      const turn = a + 0.12 * wild(s + 1);
      const sweep = 0.42 * wild(s + 2),
        tip = 0.05 + (0.05 + 0.08 * rnd(s + 3)) * (1 - 0.5 * front) - layer * 0.015;
      locks.push({
        width: 0.085 + 0.03 * rnd(s + 4),
        path: (u) => {
          const p = at(turn + sweep * u * u, top + (end - top) * u);
          return add(p, outward([p[0], 0, p[2]]), 0.02 + 0.03 * Math.sin(Math.PI * u) + tip * u * u);
        },
      });
    });
  return hairMesh(locks, (a) => 0.27 - 0.26 * smooth(0.8, 1.1, Math.abs(a)) - 0.22 * smooth(1.5, 2, Math.abs(a)), color);
}

// Whiskers use the same locks. They leave the mouth free to move.
export function beardMesh(kind: 'mustache' | 'full', color: string) {
  const locks: Lock[] = [];
  for (const d of [-1, 1])
    for (let i = 0; i < 5; i++)
      locks.push({
        width: 0.042,
        thick: 0.6,
        path: (u) => {
          const p = at(d * (0.012 + 0.2 * u + 0.018 * i * u), -0.142 - 0.007 * i - 0.05 * u * u * (1 + i * 0.12) + 0.012 * Math.sin(Math.PI * u));
          return add(p, outward(p), -0.012 + 0.018 * Math.sin(Math.PI * u)); // roots under the skin, so no air shows in profile
        },
      });
  if (kind === 'full')
    for (let layer = 0; layer < 2; layer++)
      spread(38, -1.25, 1.25).forEach((a, i) => {
        const s = 3000 + layer * 100 + i * 3;
        const high = -0.31 + 0.4 * smooth(0.36, 1.2, Math.abs(a)) - layer * 0.05 + 0.03 * wild(s + 2);
        const low = -0.53 - 0.08 * rnd(s) + 0.1 * smooth(0.5, 1.25, Math.abs(a));
        locks.push({
          width: 0.07,
          root: 0.12,
          path: (u) => {
            const p = at(a + 0.08 * wild(s + 1) * u, high + (low - high) * u);
            return add(p, outward(p), -0.045 + 0.085 * Math.sin(Math.PI * Math.min(1, u * 1.1) * 0.8));
          },
        });
      });
  return hairMesh(locks, null, color);
}
