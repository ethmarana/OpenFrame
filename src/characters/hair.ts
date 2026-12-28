import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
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
  face?: (p: Vec) => Vec; // which way the flat side looks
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
      const line = d ? spread(17, 0.02, Math.PI - 0.02).map((a) => a * d) : spread(34, -Math.PI, Math.PI);
      line.forEach((a, i) => {
        const away = Math.abs(a);
        const low = 0.29 - 0.42 * smooth(0.75, 1.3, away) - 0.2 * smooth(1.6, 2.6, away);
        list.push(comb(a, low, onScalp(knot), 0.13, 0.035 * v + 0.02 * (i % 2)));
        // Fill the crown between the hairline and the tie.
        if (away < 2) list.push(comb(a, Math.min(0.45, low + 0.2), onScalp(knot), 0.14, 0.05 * v + 0.012 * (i % 3)));
      });
      if (style === 'bun')
        for (let i = 0; i < 14; i++) {
          const t = (i / 14) * Math.PI * 2;
          const r = 0.215 * v,
            c: Vec = [0, 0.6 + 0.4 * (v - 1), -0.42 + 0.2 * (v - 1)];
          list.push({
            width: 0.1, thick: 0.6, blunt: 0.4, steps: 9,
            path: (u) => {
              const q = t + u * 2.2, e = -0.9 + u * 2.3;
              return add(c, [Math.cos(q) * Math.cos(e) * r, Math.sin(e) * r * 0.84, Math.sin(q) * Math.cos(e) * r]);
            },
            face: (p) => unit(add(p, c, -1)),
          });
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
  if (style === 'ringlets') {
    for (const d of [-1, 1]) {
      // Two swept layers lift away from the center part and turn out at the cheek.
      for (const k of [0, 1]) {
        list.push({
          width: 0.117, thick: 0.39, steps: 18, root: 0.4, shade: 1.12 - k * 0.23,
          path: (u) => bez([
            [0, 0.49 + k * 0.05, 0.38],
            [d * 0.13, 0.6, 0.73],
            [d * 0.32, 0.14, 0.69],
            [d * (0.55 + k * 0.08), 0.015, 0.48],
            [d * 0.7, 0.11 - k * 0.12, 0.32],
          ], u),
        });
      }
      // Keep the front spirals separate. Fill the back with overlapping curls.
      const angles = [0.84, 1.17, 1.45, 1.73, 1.95, 2.19, 2.43, 2.67, 2.9, 3.08];
      angles.forEach((angle, i) => {
        const seed = i + 42 * d;
        const lock = fall({
          root: part(0.02 * d, i, angles.length), a: angle * d,
          end: -(1.91 - 0.19 * (i % 3) + wild(seed) * 0.18) * length,
          width: 0.115, layer: 0.045 * (i % 2), lift: 0.115 * v, clear,
        });
        // Turn the broad face of each ribbon around its own axis as it drops.
        const coil = (y: number): Vec => {
          const a = (0.14 - y) * (17 + wild(seed) * 3) + seed;
          return [d * Math.cos(a), 0, Math.sin(a)];
        };
        const curl = (y: number) => 1 - smooth(-0.32, 0.19, y);
        list.push({
          ...lock, steps: 76, thick: 0.24, blunt: 0.46, shade: 0.78 + 0.5 * rnd(seed),
          face: (p) => mix(outward(p), coil(p[1]), curl(p[1])),
          path: (u) => {
            const p = lock.path(u);
            if (i === 0) p[0] -= d * 0.13 * (1 - smooth(-0.91, -0.34, p[1]));
            return add(p, coil(p[1]), 0.107 * v * curl(p[1]));
          },
        });
      });
    }
  }
  if (brim === Infinity) return list;
  // Under a hat, keep only the part that hangs below it. Each lock starts just
  // inside the hat, flat on the head, and regains its volume below the edge.
  return list.flatMap((lock) => {
    let start = 0;
    for (let i = 0; i <= 40; i++) if (lock.path(i / 40)[1] > brim + 0.05) start = i / 40;
    if (start > 0.9 || lock.path(1)[1] > brim - 0.04) return [];
    const path = (u: number) => {
      const p = lock.path(start + (1 - start) * u);
      if (style === 'ringlets') p[1] = Math.min(brim, p[1]);
      const flat = onScalp(p);
      return mix(p, add(flat, outward(flat), 0.004), smooth(brim - 0.16, brim - 0.01, p[1]));
    };
    return [{ ...lock, path, thick: 0.25 }];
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
  const back = { long: -0.42, bob: -0.36, ponytail: -0.2, pigtails: -0.2, bun: -0.16 }[style as string] ?? -0.27;
  const front = style === 'buzz' ? 0.26 : 0.3;
  const ear = style === 'long' || style === 'bob' ? -0.25 : style === 'spiky' || style === 'messy' ? -0.08 : -0.03;
  return (a: number) => {
    const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    return front + (ear - front) * smooth(0.82, 1.12, t) + (back - ear) * smooth(1.45, 2.1, t);
  };
}

// One mesh, colored per vertex so neighboring locks stay readable.
export function hairMesh(locks: Lock[], low: ((a: number) => number) | null, color: string, streak = color, open = false) {
  const p: number[] = [],
    c: number[] = [],
    index: number[] = [];
  const base = new Color(color),
    second = new Color(streak);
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
        p.push(...add(top, outward(top), edge));
        paint(base, 0.72);
      }
    for (let j = 0; j < tall; j++)
      for (let i = 0; i < around; i++) {
        if (open && Math.abs(i + 0.5 - around / 2) < 10) continue; // bare forehead
        const a = j * (around + 1) + i,
          b = a + around + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
  }
  const ring = 6;
  locks.forEach((lock, n) => {
    const { path, width, thick = 0.38, blunt = 0, steps = 7, root = 0.55, face = outward } = lock;
    const start = p.length / 3;
    const own = lock.color ? new Color(lock.color) : null;
    const tone = lock.shade ?? 0.86 + 0.3 * rnd(n * 3 + 1);
    for (let j = 0; j <= steps; j++) {
      const u = j / steps;
      const q = path(u);
      const t = unit(add(path(Math.min(1, u + 0.03)), path(Math.max(0, u - 0.03)), -1));
      const side = unit(cross(t, face(q)));
      const up = unit(cross(side, t));
      const swell = root + (1 - root) * smooth(0, 0.35, u);
      const taper = Math.pow(1 - u, 0.7);
      const w = width * swell * (j === steps ? 0.03 + blunt * 0.4 : taper + (1 - taper) * blunt);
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
  g.computeVertexNormals();
  return g;
}

// Where each hat's edge sits on the head.
export const brims: Record<string, number> = { cap: 0.3, beanie: 0.2, police: 0.34, sunhat: 0.3, hardhat: 0.3 };

export function hairOf(look: Look) {
  const { style, color, streak, length, volume } = look.hair;
  const brim = look.headwear ? (brims[look.headwear.kind] ?? Infinity) : Infinity;
  const chest = look.body === 'round' ? 0.675 : 0.575;
  const clear = { front: chest, back: look.top.style === 'hoodie' ? 0.83 : chest };
  const locks = styleLocks(style, length, volume, brim, look.hair.tie, clear);
  if (streak)
    locks.push({ ...fall({ root: [0.07, 0.58, 0.3], a: 0.5, end: style === 'long' ? -0.55 : 0.02, width: 0.12, lift: 0.12, layer: 0.045 }), streak: true });
  const bare = style === 'bald' || (style !== 'buzz' && !locks.length && brim === Infinity);
  return hairMesh(locks, bare ? null : hairline(style), color, streak, style === 'fringe');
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
