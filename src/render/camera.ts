import type { Vec } from '../scene/compile.ts';
import type { SceneCamera } from '../scene/schema.ts';
import { judge, type Scene } from './jury.ts';
import type { Box as Slab } from '../scene/shape.ts';

// Every shot is solved the same way: list the points that must be visible, pick
// a direction that sees them, then stand exactly far enough away. Nothing here
// remembers a previous frame.
export const VIEW = { fov: 36, aspect: 9 / 16 };

// A character or object as the camera sees it, in world units.
// The main screen of an object: its middle, size, and the way it faces. Pitch looks down.
export type Panel = { center: Vec; size: [number, number]; yaw: number; pitch: number };
export type Subject = {
  id: string;
  at: Vec; // floor under the feet, or the middle of an object's underside
  scale: number;
  town: boolean;
  running: boolean;
  facing: number; // radians
  face?: number; // the way the face looks, if the head is turned
  tall: number; // height at scale 1, hat included
  hands: Vec[]; // characters only: the carrying hand, then the other
  lift?: number; // how far a jump raises the head, or sitting lowers it
  drift?: [x: number, z: number]; // how far bending or lying down carries the head from `at`
  // Set when the subject is an object. `pieces` are its parts, when one can see
  // through between them, as with a window frame.
  object?: { size: Vec; holder?: string; lit?: boolean; screen?: Panel; pieces?: Box[] };
  worn?: boolean; // on its holder's body rather than in their hand
};
export type Box = { min: Vec; max: Vec };
export type Solid = Box & { part?: string };
export type Stage = { people: Subject[]; objects: Subject[] };
export type Shot = {
  type: SceneCamera;
  targets: string[]; // empty frames everyone
  frames: number;
  stage: (f: number) => Stage; // must be the same function for every frame of a shot
  // Scenery that can hide someone, asked for once per shot. A place may list every
  // piece it is made of; see `bulk`.
  scenery?: () => readonly Solid[];
  ceiling?: () => number; // how high the room is, asked for once per shot
  speaker?: string; // who talks, and belongs in a wide shot
  busy?: string[]; // whoever does something in this shot, or has it done to them
  round?: boolean; // the place is complete on all sides, so any direction works
  quiet?: number; // frame at which the last word of the shot ends
  // The bodies and things as they are drawn, and the scenery as drawn from a point.
  // With them the camera compares the pictures its positions would give.
  drawn?: (f: number) => Scene;
  walls?: (eye: Vec) => readonly Slab[];
  storefront?: boolean; // show the shop above the character in wide shots
};

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: Vec, b: Vec): Vec => add(a, b, -1);
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mean = (list: Vec[]): Vec => list.reduce<Vec>((v, p) => add(v, p, 1 / list.length), [0, 0, 0]);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const deg = Math.PI / 180;
const middle = (s: Subject): Vec => add(s.at, [0, s.object!.size[1] / 2, 0]);
// Room around an object, turned with whoever holds it.
const spanOf = ({ object, facing }: Subject): Vec => {
  const [w, h, d] = object!.size;
  const [sin, cos] = [Math.abs(Math.sin(facing)), Math.abs(Math.cos(facing))];
  return [w * cos + d * sin, h, d * cos + w * sin];
};
const boxOf = (s: Subject): Box => {
  const [x, y, z] = s.at;
  const [w, h, d] = spanOf(s);
  return { min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2] };
};
const turned = ([x, y, z]: Vec, a: number): Vec => [
  x * Math.cos(a) + z * Math.sin(a),
  y,
  z * Math.cos(a) - x * Math.sin(a),
];

// ---- What the camera needs to know about the stage ----

type Posed = {
  id: string;
  position: Vec;
  facing: number;
  scale: number;
  town: boolean;
  treadmill: number | null;
  // In the character's own space; see Motion.
  m: { gait: { z: number }; headOffset: Vec; hip: Vec; torso: Vec; headYaw?: number; hand: (side: number) => Vec };
};
export function personOf({ id, position, facing, scale, town, treadmill, m }: Posed, tall = 3): Subject {
  const world = (p: Vec) => add([0, 0, 0], turned(p, facing), scale);
  const origin = add(position, world([0, treadmill === null ? 0 : 0.19, m.gait.z]));
  // Sitting back or lying down moves the body away from where they stood.
  const [ox, oy, oz] = m.headOffset;
  const flat = 0.4 * clamp(-m.torso[0] - 0.4, 0, 1);
  const middle: Vec = [m.hip[0] + flat * (ox - m.hip[0]), 0, m.hip[2] + flat * (oz - m.hip[2])];
  const at = add(origin, world(middle));
  const [dx, lift, dz] = world(sub([ox, oy, oz], middle));
  return {
    id,
    at: [at[0], position[1], at[2]],
    lift: lift + origin[1] - position[1],
    drift: [dx, dz],
    scale,
    town,
    running: treadmill !== null,
    facing,
    face: Math.abs(m.headYaw ?? 0) > 0.4 ? facing + m.torso[1] + m.headYaw! : facing,
    tall,
    hands: [-1, 1].map((side) => add(origin, world(m.hand(side)))),
  };
}
// `room` is the space an object takes up around its origin, before scaling.
export function objectOf(
  id: string,
  room: { min: Vec; max: Vec; size?: Vec; screen?: Panel },
  { at, facing, scale }: { at: Vec; facing: number; scale: number },
  holder?: string,
): Subject {
  const base = [0, 1, 2].map((i) => (i === 1 ? room.min[1] : (room.min[i] + room.max[i]) / 2)) as Vec;
  const size = (room.size ?? sub(room.max, room.min)).map((v) => v * scale) as Vec;
  const panel = room.screen && {
    ...room.screen,
    center: add(at, turned(room.screen.center, facing), scale),
    size: room.screen.size.map((v) => v * scale) as [number, number],
    yaw: room.screen.yaw + facing,
  };
  return {
    id,
    at: add(at, turned(base, facing), scale),
    scale,
    town: false,
    running: false,
    facing,
    tall: 0,
    hands: [],
    object: holder ? { size, holder, ...(room.screen ? { lit: true } : {}) } : { size, ...(panel ? { screen: panel } : {}) },
  };
}

// The point of interest: a face, hat included, or the middle of an object.
export const headOf = (s: Subject) =>
  s.object
    ? { center: middle(s), radius: Math.max(0.05, s.object.size[1] / 2, s.object.size[0] / 2) }
    : {
        center: add(s.at, [s.drift?.[0] ?? 0, 2.25 * s.scale + (s.lift ?? 0), s.drift?.[1] ?? 0]),
        radius: 0.5 * s.scale,
      };
// A point on the body by its height when standing. Between feet and head it follows
// the way the body bends; above the head it goes straight up.
function bodyPoint(s: Subject, height: number): Vec {
  const { center } = headOf(s);
  const k = Math.min(1, height / 2.25);
  return add(add(s.at, sub(center, s.at), k), [0, Math.max(0, height - 2.25) * s.scale, 0]);
}
const reclined = (s: Subject) => Math.hypot(...(s.drift ?? [0, 0])) > 0.7 * s.scale && !bowed(s);
// Bent far forward: the face looks at the ground and is seen from low in front.
const bowed = (s: Subject) => (s.drift?.[0] ?? 0) * Math.sin(s.facing) + (s.drift?.[1] ?? 0) * Math.cos(s.facing) > 0.35 * s.scale;

// Rough solids of the built-in places. Replace them with data from the place itself.
const block = (x: number, z: number, w: number, h: number, d: number): Box => ({
  min: [x - w / 2, 0, z - d / 2],
  max: [x + w / 2, h, z + d / 2],
});
const market = [
  block(-3.1, -6.6, 3.6, 5.5, 2.7),
  block(3.3, -6.2, 3.6, 6, 2.7),
  block(0.2, -10.4, 3.6, 5, 2.7),
  block(-2.55, -2.1, 1.4, 3, 1.3),
  block(2.52, -3.24, 1.4, 3, 1.3),
  block(-2.55, -1, 0.8, 0.65, 8),
  block(2.55, -1, 0.8, 0.65, 8),
];
export const solids: Record<string, Box[]> = {
  square: market,
  sunset: market,
  pines: [block(-3.1, -2, 3, 4.5, 10.4), block(3.1, -2, 3, 4.5, 10.4)],
  harbor: [block(-2.07, -7.34, 3.3, 6, 2.8)],
  roof: [block(0, -4.26, 12, 0.8, 0.5)],
  bakery: [block(-0.53, -4, 5.6, 6, 1.2), block(-1.91, 0.03, 1.65, 1.5, 0.8)],
};

// ---- Framing ----

type Point = { p: Vec; r: number; up?: number; core?: boolean }; // r widens a point sideways
type Frame = { side: number; top: number; bottom: number }; // screen, 0 top to 1 bottom
// Yaw 0 stands in front of the stage. Positive pitch looks down.
type Aim = { yaw: number; pitch: number };
const axes = ({ yaw, pitch }: Aim) => {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  return {
    back: [sy * cp, sp, cy * cp] as Vec,
    right: [cy, 0, -sy] as Vec,
    up: [-sy * sp, cp, -cy * sp] as Vec,
  };
};
// The nearest position whose picture holds every point inside the frame.
function fit(points: Point[], aim: Aim, fov: number, { side, top, bottom }: Frame) {
  const { back, right, up } = axes(aim);
  const tall = Math.tan((fov * deg) / 2),
    wide = tall * VIEW.aspect;
  const hi = (1 - 2 * top) * tall,
    lo = (1 - 2 * bottom) * tall;
  let [a, b, c, d] = [-Infinity, Infinity, -Infinity, Infinity];
  for (const { p, r, up: grow = 0 } of points) {
    const x = dot(p, right),
      y = dot(p, up),
      z = dot(p, back);
    a = Math.max(a, x + r + side * wide * z);
    b = Math.min(b, x - r - side * wide * z);
    c = Math.max(c, y + grow + hi * z);
    d = Math.min(d, y - grow + lo * z);
  }
  // Each edge of the picture is a plane; stand where opposite planes just clear.
  const byWidth = (a - b) / (2 * side * wide),
    byHeight = (c - d) / (hi - lo);
  const z = Math.max(byWidth, byHeight);
  // Between the edges, or straight at whoever it is about wherever that still fits: a
  // raised hand does not push them out of the middle.
  const spare = side * wide * z;
  const core = points.filter((q) => q.core);
  const x = core.length ? clamp(dot(mean(core.map((q) => q.p)), right), a - spare, Math.max(a - spare, b + spare)) : (a + b) / 2;
  // With height to spare keep the feet or chest on the lower edge.
  const y = byHeight >= byWidth ? c - hi * z : (c - hi * z) * 0.35 + (d - lo * z) * 0.65;
  return add(add(add([0, 0, 0], right, x), up, y), back, z);
}

type Kind = 'full' | 'medium' | 'bust' | 'face';
function pointsOf(s: Subject, kind: Kind): Point[] {
  const { at, scale: k } = s;
  if (s.object) {
    const [w, h, d] = spanOf(s);
    return [0, h].map((y) => ({ p: add(at, [0, y, 0]), r: Math.max(w, d) / 2 }));
  }
  const y = (h: number, r: number): Point => ({ p: bodyPoint(s, h), r: r * k });
  if (kind === 'face') return [y(1.74, 0.3), { ...y(2.2, 0.46), core: true }, y(Math.min(2.62, s.tall), 0.3)];
  const raised = s.hands.filter((h) => h[1] > at[1] + (kind === 'bust' ? 1.95 : 1.3) * k);
  return [
    kind === 'full' ? y(0, reclined(s) ? 1.1 : 0.55) : kind === 'medium' ? y(0.85, 0.7) : y(1.35, 0.6),
    y(1.6, kind === 'bust' ? 0.72 : 0.95),
    { ...y(s.tall, 0.35), core: true },
    ...raised.map((p) => ({ p, r: 0.24 * k, up: 0.24 * k })),
  ];
}

// How each kind of shot looks: what must be in it, the lens, where on screen, the
// tilt, and how far it creeps forward while it runs.
type Style = { kind: Kind; fov: number; frame: Frame; pitch: number; creep: number; sway: number };
// Solved by themselves, below.
type Special = 'fly' | 'pan' | 'black' | 'fisheye' | 'glide';
const styles: Record<Exclude<SceneCamera, 'over-shoulder' | 'first-person' | Special>, Style> = {
  wide: { kind: 'full', fov: 36, frame: { side: 0.9, top: 0.25, bottom: 0.88 }, pitch: 5, creep: 0.05, sway: 2 },
  push: { kind: 'medium', fov: 36, frame: { side: 0.92, top: 0.15, bottom: 0.88 }, pitch: 3, creep: 0.14, sway: 1 },
  close: { kind: 'bust', fov: 36, frame: { side: 0.95, top: 0.12, bottom: 0.76 }, pitch: 2, creep: 0.05, sway: 1.5 },
  reaction: { kind: 'face', fov: 32, frame: { side: 0.96, top: 0.1, bottom: 0.6 }, pitch: 1, creep: 0.04, sway: 0.6 },
  orbit: { kind: 'medium', fov: 36, frame: { side: 0.86, top: 0.16, bottom: 0.92 }, pitch: 4, creep: 0, sway: 14 },
  pull: { kind: 'full', fov: 36, frame: { side: 0.9, top: 0.24, bottom: 0.88 }, pitch: 6, creep: -0.26, sway: 2 },
  low: { kind: 'full', fov: 54, frame: { side: 0.92, top: 0.13, bottom: 0.93 }, pitch: -26, creep: 0.06, sway: 1.5 },
  high: { kind: 'full', fov: 40, frame: { side: 0.86, top: 0.2, bottom: 0.82 }, pitch: 40, creep: 0.05, sway: 3 },
  insert: { kind: 'full', fov: 34, frame: { side: 0.66, top: 0.24, bottom: 0.62 }, pitch: 12, creep: 0.08, sway: 2 },
};

// Everything fixed for a whole shot. `at` follows the subject; the rest is constant.
type Plan = {
  yaw: number;
  pitch: number;
  distance: number;
  aim: Vec; // from the followed point to the center of the picture
  follow: boolean;
  fov: number;
  creep: number;
  sway: number;
  punch: number;
  ids: string[]; // who is in focus, main one first
  hand?: number; // follow this hand instead of the body
  eyes?: { of: string; to?: string }; // first person
  hide?: string[]; // people who would stand between the lens and a screen
};
const find = ({ people, objects }: Stage, id: string) =>
  people.find((s) => s.id === id) ?? objects.find((s) => s.id === id);
const moments = (frames: number) => {
  const n = Math.min(9, frames);
  return Array.from({ length: n }, (_, i) => Math.round((i * (frames - 1)) / Math.max(1, n - 1)));
};
// The direction someone faces for most of the shot.
function mainFacing(list: Subject[]) {
  const cost = (a: number) => list.reduce((n, s) => n + Math.abs(wrap((s.face ?? s.facing) - a)), 0);
  return wrap(list.map((s) => (s.face ?? s.facing)).reduce((a, b) => (cost(b) < cost(a) - 1e-6 ? b : a), (list.at(-1)!.face ?? list.at(-1)!.facing)));
}
function bodyBox(s: Subject, half: number): Box {
  const top = bodyPoint(s, s.tall * 0.93);
  const r = half * s.scale;
  return {
    min: [Math.min(s.at[0], top[0]) - r, s.at[1], Math.min(s.at[2], top[2]) - r],
    max: [Math.max(s.at[0], top[0]) + r, top[1], Math.max(s.at[2], top[2]) + r],
  };
}
// The room an arm takes up between shoulder and palm.
function armBox(s: Subject, i: number): Box {
  const shoulder = add(bodyPoint(s, 1.7), turned([i ? 0.72 : -0.72, 0, 0], s.facing), s.scale);
  const palm = s.hands[i];
  const r = 0.2 * s.scale;
  return {
    min: [0, 1, 2].map((k) => Math.min(shoulder[k], palm[k]) - r) as Vec,
    max: [0, 1, 2].map((k) => Math.max(shoulder[k], palm[k]) + r) as Vec,
  };
}
// Whether a box stands between two points.
function blocks({ min, max }: Box, from: Vec, to: Vec) {
  let [t0, t1] = [0, 0.985];
  for (let i = 0; i < 3; i++) {
    const d = to[i] - from[i];
    if (Math.abs(d) < 1e-9) {
      if (from[i] < min[i] || from[i] > max[i]) return false;
      continue;
    }
    const [a, b] = [(min[i] - from[i]) / d, (max[i] - from[i]) / d];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 < t1;
}
const inside = ({ min, max }: Box, p: Vec, gap: number) => p.every((v, i) => v > min[i] - gap && v < max[i] + gap);

// Level and square to the line of sight.
const sideways = (eye: Vec, p: Vec): Vec => {
  const [x, z] = [p[0] - eye[0], p[2] - eye[2]];
  const n = Math.hypot(x, z) || 1;
  return [-z / n, 0, x / n];
};
type Rect = { left: number; right: number; top: number; bottom: number; depth: number };
const share = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const PICTURE: Rect = { left: 0, right: 1, top: 0, bottom: 1, depth: 0 };
// Where boxes land in the picture, or null for those behind the lens.
function screenOf(eye: Vec, aim: Aim, fov: number) {
  const { back, right, up } = axes(aim);
  const tall = Math.tan((fov * deg) / 2);
  return (b: Box): Rect | null => {
    const out: Rect = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity, depth: 0 };
    let ahead = false;
    for (let i = 0; i < 8; i++) {
      const d = sub([i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]], eye);
      const z = -dot(d, back);
      if (z > 0.1) ahead = true;
      const k = 1 / (2 * Math.max(0.1, z) * tall);
      const [x, y] = [0.5 + (dot(d, right) * k) / VIEW.aspect, 0.5 - dot(d, up) * k];
      out.left = Math.min(out.left, x);
      out.right = Math.max(out.right, x);
      out.top = Math.min(out.top, y);
      out.bottom = Math.max(out.bottom, y);
      out.depth += z / 8;
    }
    return ahead ? out : null;
  };
}
// What the finished picture looks like: bulky things close to the lens, somebody cut to
// an arm or half a head by its edge, and people stacked behind the face it is about.
function clutter(shot: Set, stage: Stage, ids: string[], eye: Vec, aim: Aim, fov: number, hide: string[] = []) {
  const { back } = axes(aim);
  const rect = screenOf(eye, aim, fov);
  const cube = (s: Subject): Box => {
    const { center: c, radius: r } = headOf(s);
    return { min: [c[0] - 0.8 * r, c[1] - r, c[2] - 0.8 * r], max: [c[0] + 0.8 * r, c[1] + r, c[2] + 0.8 * r] };
  };
  const leads = stage.people.filter((s) => ids.includes(s.id)).flatMap((s) => rect(cube(s)) ?? []);
  const near = leads.length ? Math.min(...leads.map((r) => r.depth)) : Infinity;
  let cost = 0;
  for (const s of stage.people) {
    if (ids.includes(s.id) || hide.includes(s.id)) continue;
    const head = rect(cube(s));
    const parts = [bodyBox(s, 0.4), armBox(s, 0), armBox(s, 1)].flatMap((b) => rect(b) ?? []);
    const area = Math.max(0, ...parts.map((r) => share(r, PICTURE)));
    const whole = head ? share(head, PICTURE) / Math.max(1e-6, share(head, head)) : 0;
    if (area > 0.02 && whole < 0.8) cost += 0.5 + Math.min(1, 4 * area);
    for (const face of leads)
      for (const r of [...parts, ...(head ? [head] : [])]) if (r.depth > face.depth) cost += 0.7 * Math.min(1, share(r, face) / Math.max(1e-6, share(face, face)));
  }
  for (const b of [...shot.solids, ...stage.objects.filter((o) => !ids.includes(o.id) && !o.worn && !o.object?.holder).flatMap((o) => o.object!.pieces ?? [boxOf(o)])]) {
    const depth = -0.5 * ((b.min[0] + b.max[0] - 2 * eye[0]) * back[0] + (b.min[1] + b.max[1] - 2 * eye[1]) * back[1] + (b.min[2] + b.max[2] - 2 * eye[2]) * back[2]);
    const r = depth > 0.05 && depth < 0.75 * near ? rect(b) : null;
    if (r) cost += Math.min(1.5, 4 * Math.max(0, share(r, PICTURE) - 0.04));
  }
  return cost;
}

// How bad a camera position is: things in the way, lens inside something, or a
// view past the painted front of an old set. `seen` must stay visible.
function trouble(shot: Set, when: number[], place: (s: Stage) => { eye: Vec; seen: Subject[]; skip?: string[]; spots?: Vec[] }) {
  let cost = 0;
  for (const f of when) {
    const stage = shot.stage(f);
    const { eye, seen, skip = [], spots = [] } = place(stage);
    const ids = new Set([...seen.map((s) => s.id), ...skip]);
    const holders = new Set(seen.flatMap((s) => s.object?.holder ?? []));
    // Only scenery between the lens and what it looks at matters.
    const marks = [eye, ...spots, ...seen.flatMap((s) => (s.object ? [middle(s)] : [headOf(s).center, bodyPoint(s, 1.3)]))];
    const [x0, x1, z0, z1] = [Math.min(...marks.map((m) => m[0])) - 0.6, Math.max(...marks.map((m) => m[0])) + 0.6, Math.min(...marks.map((m) => m[2])) - 0.6, Math.max(...marks.map((m) => m[2])) + 0.6];
    const others: Box[] = [
      ...shot.solids.filter((b) => b.max[0] > x0 && b.min[0] < x1 && b.max[2] > z0 && b.min[2] < z1),
      ...stage.people
        .filter((s) => !ids.has(s.id))
        .flatMap((s) => (holders.has(s.id) ? [bodyBox(s, 0.45), armBox(s, 1)] : [bodyBox(s, 0.6), armBox(s, 0), armBox(s, 1)])),
      ...stage.objects.filter((s) => !ids.has(s.id) && !s.worn && !ids.has(s.object!.holder ?? '')).flatMap((s) => s.object!.pieces ?? [boxOf(s)]),
    ];
    const all = [...others, ...seen.map((s) => s.object ? boxOf(s) : bodyBox(s, 0.6))];
    const lines = [
      ...spots,
      ...seen.flatMap((s) => (s.object ? [middle(s)] : [headOf(s).center, bodyPoint(s, 1.3)])),
    ];
    const hidden = lines.filter((p) => others.some((b) => blocks(b, eye, p))).length;
    // Two people in focus should not stand in front of each other either.
    const faces = seen.filter((s) => !s.object);
    const stacked = faces.filter((s) => faces.some((o) => o !== s && [bodyBox(o, 0.42), armBox(o, 0), armBox(o, 1)].some((b) => [-0.3, 0.3].some((k) => blocks(b, eye, add(headOf(s).center, sideways(eye, headOf(s).center), k * s.scale)))))).length;
    cost += 1.6 * stacked;
    // A face matters more than a body.
    const face = seen.some((s) => s.object || others.some((b) => blocks(b, eye, headOf(s).center))) || spots.some((p) => seen.some((s) => !s.object && p[1] > headOf(s).center[1] - 0.2 * s.scale) && others.some((b) => blocks(b, eye, p)));
    cost += (hidden ? (face ? 1.5 : 0.4) : 0) + (2 * hidden) / Math.max(1, lines.length);
    // Nor should someone's own raised arm cross their face.
    const crossed = (s: Subject) => {
      const { center } = headOf(s);
      // From far below, the chin goes first.
      const point = center[1] - eye[1] > s.scale ? add(center, [0, -0.4 * s.scale, 0]) : center;
      return [0, 1].some((i) => blocks(armBox(s, i), eye, point));
    };
    if (seen.some((s) => !s.object && crossed(s))) cost += 1.2;
    // What someone holds may cover their chest, but not their face.
    if (faces.some((s) => stage.objects.some((o) => o.object!.holder === s.id && !ids.has(o.id) && !o.worn && blocks(boxOf(o), eye, headOf(s).center)))) cost += 2;
    if (all.some((b) => inside(b, eye, 0.22))) cost += 30;
  }
  return cost / when.length;
}

// The bulk of some scenery: large pieces as they are, and clusters of small ones,
// such as the leaves of a tree, as blocks. Low, flat and distant things are left
// out, and so are the walls of a room, which are not drawn from behind.
const REACH = 26,
  CELL = 0.9;
const bulks = new WeakMap<readonly Solid[], Box[]>();
function bulk(all: readonly Solid[]) {
  const known = bulks.get(all);
  if (known) return known;
  const out: Box[] = [];
  const cells = new Map<string, Box & { n: number }>();
  for (const b of all) {
    const { min, max, part } = b;
    if (part === 'room' || max[1] < 0.6 || min[1] > 9) continue;
    if (min[0] > REACH || max[0] < -REACH || min[2] > REACH || max[2] < -REACH) continue;
    const [w, h, d] = sub(max, min);
    if (Math.max(w, h, d) > 1.4) {
      if (h > 0.3 && Math.max(w, d) > 0.08) out.push(b);
      continue;
    }
    const key = [0, 1, 2].map((i) => Math.floor((min[i] + max[i]) / 2 / CELL)).join();
    const cell = cells.get(key);
    if (!cell) cells.set(key, { min: [...min], max: [...max], n: 1 });
    else {
      cell.n++;
      for (let i = 0; i < 3; i++) {
        cell.min[i] = Math.min(cell.min[i], min[i]);
        cell.max[i] = Math.max(cell.max[i], max[i]);
      }
    }
  }
  // A few stray leaves hide nothing.
  for (const c of cells.values()) {
    const [w, h, d] = sub(c.max, c.min);
    if (h > 0.3 && (c.n > 3 || Math.max(w, d) > 0.5)) out.push(c);
  }
  bulks.set(all, out);
  return out;
}
// What to try when scenery is in the way from every side: step in front of it.
const closer: Partial<Record<SceneCamera, SceneCamera>> = {
  wide: 'push',
  pull: 'push',
  high: 'push',
  orbit: 'push',
  low: 'close',
  push: 'close',
};

type Set = Shot & { solids: Box[]; roof: number; wild?: string[] }; // `wild` things are taken away for this shot
// How tall a head should at least be in each kind of shot, as a share of the picture.
const goals: Partial<Record<SceneCamera, number>> = { wide: 0.1, pull: 0.1, high: 0.1, orbit: 0.15, push: 0.17, low: 0.12, close: 0.24, reaction: 0.34 };
// How bad the picture of a plan is from its first frame to its last.
function rate(shot: Set, p: Plan, type: SceneCamera, { leads = p.ids, near, whole }: { leads?: string[]; near?: string; whole?: boolean } = {}) {
  const at = [0, (shot.frames - 1) >> 1, shot.frames - 1];
  const intimate = type === 'close' || type === 'reaction' || type === 'push';
  return at.reduce((n, f) => {
    const s = shot.stage(f);
    const look = lens(shot, p, f, p.follow ? homeOf(shot, p, s) : [0, 0, 0]);
    return n + judge(shot.drawn!(f), look, { leads, speaker: shot.speaker, hide: p.hide ?? [], walls: shot.walls!(look.position), goal: goals[type] ?? 0.1, frontal: intimate ? 1.3 : 0.8, near, whole });
  }, 0) / at.length;
}
function plan(shot: Set): Plan & { awkward?: number; score?: number } {
  const when = moments(shot.frames);
  const first = shot.stage(when[0]);
  const wanted = shot.targets.filter((id) => find(first, id) || find(shot.stage(when.at(-1)!), id));
  let ids = wanted.length ? wanted : first.people.map((s) => s.id);
  if (shot.round && ['wide', 'pull', 'orbit'].includes(shot.type)) {
    // Whoever talks is in the wide as well. A crowd spread over a whole room would be
    // specks in it, so without a target it is about the first one and whoever is near.
    const near = (a: string, b: string) => Math.hypot(...sub(find(first, a)!.at, find(first, b)!.at)) < 6;
    const { speaker } = shot;
    if (wanted.length === 1 && speaker && speaker !== ids[0] && first.people.some((s) => s.id === speaker) && find(first, ids[0]) && near(ids[0], speaker)) ids = [...ids, speaker];
    const lead = speaker && ids.includes(speaker) ? speaker : ids[0];
    if (!wanted.length && ids.length > 2) ids = ids.filter((id) => id === lead || near(lead, id));
  }
  const limit = (shot.round ? 180 : 75) * deg;
  let type = shot.type as Exclude<SceneCamera, Special>;

  // Shots across to someone else need two parties.
  if (type === 'over-shoulder' || type === 'first-person') {
    const lead = ids.length ? find(first, ids[0]) : undefined;
    const actor = lead?.object ? (lead.object?.holder ?? '') : (ids[0] ?? '');
    const from = find(first, actor);
    // Looking through someone's eyes is pointless with a wall in between.
    const throughOr = (of: string, to: string) => {
      const eye = headOf(find(first, of)!).center;
      const awkward = trouble(shot, [when[0]], (s) => ({ eye, seen: [find(s, to)].flatMap((x) => x ?? []), skip: [of] }));
      return awkward > 3 ? plan({ ...shot, type: 'push', targets: [to] }) : through(of, to);
    };
    const others = first.people.filter((s) => s.id !== actor);
    const near =
      from &&
      others.sort((a, b) => Math.hypot(...sub(a.at, from.at)) - Math.hypot(...sub(b.at, from.at)))[0];
    const to = ids.find((id) => id !== actor) ?? (near ? near.id : undefined);
    // Your own object is better seen from the front, where its face is.
    if (from && type === 'first-person' && !to) return through(actor);
    const other = to && find(first, to);
    if (from && other && other.object?.holder !== actor) {
      // Whoever talks has their face to us: turn the shot round.
      if (shot.drawn && type === 'over-shoulder' && !other.object && shot.speaker === actor && first.people.some((x) => x.id === to)) return plan({ ...shot, targets: [to, actor], speaker: undefined });
      // Looking up at a giant from right below shows only a chin.
      const [p, q] = [headOf(from).center, headOf(other).center];
      if (q[1] - p[1] > 0.9 * Math.hypot(q[0] - p[0], q[2] - p[2])) 
        return plan({ ...shot, type: 'low', targets: type === 'over-shoulder' ? [to, actor] : [to] });
      // A giant's shoulder would hide someone small, so look down through its eyes.
      if (type === 'first-person' || (!other.object && from.scale > 1.4 * other.scale)) return throughOr(actor, to);
      // Across a counter the far one would be small behind a wall of back.
      const apart = sub(headOf(other).center, headOf(from).center);
      if (shot.round && !other.object && Math.hypot(...apart) > 2.9 * from.scale) return plan({ ...shot, type: 'close', targets: [to] });
      const over = overShoulder(shot, when, actor, to, limit);
      if (shot.drawn) {
        const score = rate(shot, over, type, { leads: [to], near: actor });
        const other = plan({ ...shot, type: find(first, to)!.object ? 'insert' : 'close', targets: [to] });
        return score < 0.7 + (other.score ?? 0) ? { ...over, score } : other;
      }
      // No room behind them.
      return over.cost < 3 ? over : plan({ ...shot, type: other.object ? 'insert' : 'close', targets: [to] });
    }
    type = other && other.object?.holder === actor ? 'insert' : 'close';
  }
  const people = ids.filter((id) => find(first, id) && !find(first, id)!.object);
  if (type === 'insert') {
    const thing = ids.find((id) => find(first, id)?.object);
    const hand = first.objects.find((o) => o.object?.holder === ids[0]);
    return insert(shot, when, thing ?? hand?.id, people[0] ?? ids[0], limit);
  }
  const style = styles[type];
  if (!ids.length)
    return { ...style, yaw: 0, pitch: style.pitch * deg, distance: 9, aim: [0, 1.6, 0], follow: false, punch: 0, ids };
  if (type === 'reaction' && people.length) ids.splice(0, ids.length, people[0]);

  const seen = (s: Stage) => ids.flatMap((id) => find(s, id) ?? []);
  const center = (s: Stage) => mean(seen(s).map((x) => x.at));
  const lead = when.flatMap((f) => find(shot.stage(f), people[0] ?? ids[0]) ?? []);
  const face = mainFacing(lead);
  const faces = people.map((id) => mainFacing(when.flatMap((f) => find(shot.stage(f), id) ?? [])));
  const heads = seen(shot.stage(when.at(-1)!));
  // Several people get a wider lens, which keeps the camera near them.
  const group = people.length > 1 && Boolean(shot.round) && !['close', 'reaction', 'low', 'high'].includes(type);
  const fov = style.fov + (group ? 9 : 0);
  const intimate = type === 'close' || type === 'reaction' || type === 'push';
  let front: number;
  if (people.length > 1) {
    // Stand square to the line between them, leaning to the side that shows the first face.
    const xs = heads.map((s) => s.at).sort((a, b) => a[0] - b[0]);
    const [a, b] = [xs[0], xs.at(-1)!];
    const square = clamp(Math.atan2(-(b[2] - a[2]), b[0] - a[0]), -0.9, 0.9);
    const lean = intimate || type === 'orbit' ? 26 * deg : 10 * deg;
    front = square + clamp(wrap(face - square), -1, 1) * lean;
  } else {
    // A three-quarter view: near the front of the face, a little toward the audience.
    const off = Math.abs(face) < 12 * deg ? 0 : Math.sign(face);
    // From below, a raised arm hides a face seen from the side.
    const turn = type === 'low' ? 14 : 26;
    front = intimate || type === 'low' ? face - off * turn * deg + (off ? 0 : -8 * deg) : shot.round && Math.abs(face) > 75 * deg ? face - off * 40 * deg : face * 0.45 + (off ? 0 : -6 * deg);
  }
  const lying = lead.length > 0 && reclined(lead.at(-1)!);
  // From the front someone lying down is two soles, and a bow is the top of a hat.
  const bent = lying ? 70 : lead.some((s) => Math.hypot(...(s.drift ?? [0, 0])) > 0.35 * s.scale) ? 45 : 0;
  if (bent && people.length === 1) front = face + (face > 0 ? -1 : 1) * bent * deg;
  front = clamp(front, -limit, limit);

  const points = (follow: boolean, kind: Kind) =>
    when.flatMap((f) => {
      const s = shot.stage(f),
        home = follow ? center(s) : ([0, 0, 0] as Vec);
      const list = seen(s).flatMap((x) => pointsOf(x, kind).map((q) => (group ? { ...q, r: 0.78 * q.r } : q)));
      if (kind !== 'face')
        for (const o of s.objects)
          if (o.object?.holder && ids.includes(o.object?.holder)) list.push({ p: middle(o), r: kind === 'bust' ? 0 : 0.2 });
      if (type === 'wide' && (shot.storefront || lead.some((x) => x.running)))
        list.push({ p: [home[0] - 0.4, 5.4, home[2]], r: 1.6 });
      return list.map((q) => ({ ...q, p: sub(q.p, home), core: q.core && people.length === 1 && !lying }));
    });
  const [still, moving] = [points(false, style.kind), points(true, style.kind)];
  const solve = (list: Point[], yaw: number, tilt: number, floor = 0) => {
    let eye: Vec,
      pitch = tilt;
    // A low camera tilts as steeply as it can without going under the floor.
    for (;;) {
      eye = fit(list, { yaw, pitch }, fov, style.frame);
      if (type === 'low') {
        if (eye[1] > 0.3 || pitch > -3 * deg) break;
        pitch += 2 * deg;
      } else {
        // Indoors it stays under the ceiling, and looks down less steeply instead.
        if (eye[1] + floor < shot.roof - 0.7 || pitch < -8 * deg) break;
        pitch -= 2 * deg;
      }
    }
    return { eye, pitch };
  };
  let best: (Plan & { cost: number; awkward: number; score?: number }) | undefined;
  // Someone turned away from the audience usually sits at a wall, behind a screen. Go
  // round it rather than over it: from above, hair hides the face.
  const facesAway = Boolean(shot.round) && Math.abs(face) > 75 * deg;
  const bow = shot.drawn && lead.some(bowed);
  const tilts = type === 'low' ? [0, 14] : bow ? [0, -12, -22, 10, 22] : [0, 10, 22];
  // Where the drawn picture can be judged, a group may be seen from any side.
  const turns = [0, 14, -14, 28, -28, 44, -44, 62, -62, 85, -85, ...(shot.drawn ? [110, -110, 140, -140, 180] : [])];
  for (const turn of turns)
    for (const tilt of tilts) {
      const yaw = front + turn * deg;
      if (Math.abs(wrap(yaw)) > limit + 1e-6) continue;
      // Someone lying down is seen from above, where the face is.
      const pitch = (Math.max(style.pitch, lying ? (intimate ? 48 : 28) : -90) + tilt) * deg;
      const a = solve(still, yaw, pitch),
        b = solve(moving, yaw, pitch, center(first)[1]);
      const mid = mean(moving.map((q) => q.p)),
        home = center(first);
      const { back } = axes({ yaw, pitch: b.pitch });
      const near = dot(sub(b.eye, mid), back);
      const far = dot(sub(a.eye, mean(still.map((q) => q.p))), back);
      // Hold still if the whole path fits, otherwise follow.
      const follow = far > near * (type === 'wide' ? 1.35 : 1.12);
      const { eye, pitch: tiltUsed } = follow ? b : a;
      const distance = Math.max(follow ? near : far, 0.7);
      const aim = add(eye, axes({ yaw, pitch: tiltUsed }).back, -distance);
      const at = (s: Stage) => (follow ? add(eye, center(s)) : eye);
      // Look from both ends of the drift as well, so nothing slides into view.
      const drift = [-0.5, 0, 0.5].map((k) => {
        const from = add(aim, axes({ yaw: yaw + k * style.sway * deg, pitch: tiltUsed }).back, distance);
        return sub(from, eye);
      });
      const looks = [when[0], when[when.length >> 1], when.at(-1)!];
      // Close up, half a face behind something is as bad as none.
      const cheeks = (s: Stage) => (intimate || (facesAway && people.length === 1) ? seen(s).filter((x) => !x.object) : []).flatMap((x) =>
        // The chest as well, or the slats of a chair back would do.
        [headOf(x).center, ...((x.lift ?? 0) < -0.2 && !reclined(x) ? [bodyPoint(x, 1.4)] : [])].flatMap((p) => [-0.42, 0.42].map((k) => add(p, axes({ yaw, pitch: 0 }).right, k * x.scale))),
      );
      // Close on one of two people face to face, the other steps out of the way of the
      // lens, as on a film set.
      const hide = !intimate || !shot.round ? [] : [...new Set([...(shot.wild ?? []), ...looks.flatMap((f) => {
        const s = shot.stage(f);
        const eye = at(s);
        const to = seen(s).filter((x) => !x.object).flatMap((x) => [headOf(x).center, bodyPoint(x, 1.5)]);
        return s.people.filter((x) => !ids.includes(x.id) && [bodyBox(x, 0.6), armBox(x, 0), armBox(x, 1)].some((b) => inside(b, eye, 0.3) || to.some((p) => blocks(b, eye, p)))).map((x) => x.id);
      })])];
      const awkward =
        looks.reduce((n, f, i) => n + trouble(shot, [f], (s) => ({ eye: add(at(s), drift[i]), seen: seen(s), spots: cheeks(s), skip: hide })), 0) / looks.length + (hide.length > (shot.wild?.length ?? 0) ? 0.6 : 0);
      // Show as many faces as possible, and stand close when the shot is about them.
      const away = faces.reduce((n, a) => n + Math.max(0, Math.abs(wrap(yaw - a)) / deg - (facesAway ? 45 : 50)) / 40, 0) / faces.length + (shot.round ? 0.8 * faces.filter((a) => Math.abs(wrap(yaw - a)) > 95 * deg).length : 0);
      const middleOf = shot.stage(when[when.length >> 1]);
      let cost =
        awkward +
        (type === 'wide' && people.length > 2 ? distance / 6 : 0) +
        Math.abs(turn) / 70 +
        Math.abs(tilt) / (facesAway || intimate ? 18 : type === 'wide' && people.length > 2 ? 60 : 30) +
        (away || 0) * (facesAway ? 2 : intimate ? (lying ? 1 : 1.5) : 0.8) +
        (intimate ? distance / 12 : 0) +
        (eye[1] + (follow ? home[1] : 0) < 0.15 ? 2 : 0);
      if (shot.drawn) {
        if (awkward > 20 || (best && 0.3 * cost >= best.score!)) continue;
        const made = { yaw, pitch: tiltUsed, distance, aim, follow, fov, creep: style.creep, sway: style.sway, punch: type === 'reaction' ? 0.09 : 0, ids, ...(hide.length ? { hide } : {}) };
        const score = 0.3 * cost + 1.5 * rate(shot, made, type);
        if (!best || score < best.score! - 1e-9) best = { ...made, cost, awkward, score };
        continue;
      }
      if (!best || cost < best.cost) cost += clutter(shot, middleOf, ids, at(middleOf), { yaw, pitch: tiltUsed }, fov, hide);
      if (!best || cost < best.cost - 1e-9)
        best = {
          yaw,
          pitch: tiltUsed,
          distance,
          aim,
          follow,
          fov,
          creep: style.creep,
          sway: style.sway,
          punch: type === 'reaction' ? 0.09 : 0,
          ids,
          ...(hide.length ? { hide } : {}),
          cost,
          awkward,
        };
    }
  // An arm across the face is a fair price for a giant seen from below, but not
  // for anyone of ordinary size.
  const next = closer[type];
  if (shot.drawn) {
    // In front of a wide desk of screens no face can be seen. The screens go, as on a film set.
    if ((type === 'close' || type === 'reaction' || type === 'push') && people.length === 1 && (best?.score ?? 9) > 0.9 && !shot.wild) {
      const s = shot.stage(when[when.length >> 1]);
      const it = find(s, people[0]);
      const ahead = it && add(headOf(it).center, [Math.sin(it.face ?? it.facing), 0, Math.cos(it.face ?? it.facing)], 3.4 * it.scale);
      const wild = it ? s.objects.filter((o) => !o.object!.holder && (o.object!.pieces ?? [boxOf(o)]).some((b) => blocks(b, ahead!, headOf(it).center))).map((o) => o.id) : [];
      if (wild.length) {
        const open = plan({ ...shot, type: type === 'push' ? 'close' : type, wild });
        if ((open.score ?? 9) + 0.5 < (best?.score ?? 9)) return open;
      }
    }
    if (!best) return plan({ ...shot, drawn: undefined });
    // A crowd nobody asked for is no reason to be far away from everybody, or to have the
    // one it is about with their back to us.
    if (!wanted.length && people.length > 1) {
      const main = shot.speaker && ids.includes(shot.speaker) ? shot.speaker : ids[0];
      const gaps = heads.flatMap((a) => heads.filter((b) => a.id === main && b !== a).map((b) => Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2])));
      const lost = Math.min(...gaps) > 1.2 && rate(shot, best, type, { leads: [main] }) > (shot.speaker === main ? 1.5 : 2.2);
      if (lost || (Math.max(...gaps) > 7 && best.score! > 3)) {
        const alone = plan({ ...shot, targets: [main], speaker: undefined });
        if ((alone.score ?? 9) < best.score! - 0.7) return alone;
      }
    }
    // Nothing good from any side: something tighter may still show the faces.
    if (!next || best.score! < 1.6) return best;
    const near = plan({ ...shot, type: next });
    return (near.score ?? 9) < best.score! - 0.9 ? near : best;
  }
  if (next && best!.awkward > (type === 'low' && lead.at(-1)!.scale > 2 ? 1.3 : 1)) {
    const near = plan({ ...shot, type: next });
    if ((near.awkward ?? 0) < best!.awkward - 0.5) return near;
  }
  return best!;
}

// Tight on an object, or on a hand when there is none.
function insert(shot: Set, when: number[], thing: string | undefined, person: string, limit: number): Plan {
  const style = styles.insert;
  const stages = when.map(shot.stage);
  // Without an object, watch the hand that does the most.
  const travel = [0, 1].map((i) => {
    const spots = stages.map((s) => find(s, person)?.hands[i]).filter((p) => p !== undefined);
    return spots.length ? Math.max(...spots.map((p) => Math.hypot(...sub(p, spots[0])) + 0.3 * p[1])) : 0;
  });
  const busy = travel[1] >= travel[0] ? 1 : 0;
  const seenAt = (s: Stage): Subject | undefined => find(s, thing ?? person);
  const spot = (s: Stage): Vec => {
    const it = seenAt(s);
    return !it ? [0, 1, 0] : it.object ? middle(it) : it.hands[busy];
  };
  const lead = stages.flatMap((s) => seenAt(s) ?? []);
  const last = lead.at(-1);
  if (!last) return { ...style, yaw: 0, pitch: 0.2, distance: 4, aim: [0, 1, 0], follow: false, punch: 0, ids: [] };
  if (last.object?.screen && !last.object.holder) return onScreen(shot, when, last, last.object.screen);
  if (last.object?.screen && limit > 120 * deg) {
    const own = inHand(shot, when, last);
    if (own) return own;
  }
  const size: Vec = last.object?.size ?? [0.5, 0.5, 0.5];
  const held = lead.some((s) => s.object?.holder) || !last.object;
  const frame = Math.max(...size) > 1.2 ? { side: 0.92, top: 0.2, bottom: 0.8 } : style.frame;
  // An object that changes hands jumps across, so hold still and show both. One
  // that is picked up from the ground is about the hand it ends in.
  const lifted = !lead[0].object?.holder && last.object?.holder;
  const framed = lifted ? stages.filter((s) => seenAt(s)?.object?.holder) : stages;
  const changes = new Set(lead.map((s) => s.object?.holder)).size > 1;
  const flat = size[1] < 0.35 * Math.min(size[0], size[2]);
  const [, height] = spot(stages[0]);
  // Only its reader sees the screen of a phone, so look past their shoulder.
  const reader = last.object?.lit && limit > 120 * deg ? find(stages.at(-1)!, last.object.holder!) : undefined;
  const pitch = reader ? 24 : flat ? 58 : held ? 9 : height < 0.7 ? 26 : 14;
  // Loose objects face the audience unless they were turned; held ones face away from
  // their holder.
  const thin = !held && size[0] < 0.4 * size[2] ? 60 * deg : 0;
  // Something turned on purpose, such as a laptop towards its user, is seen from its
  // own front.
  const facing = mainFacing(lead);
  const front = reader ? wrap(reader.facing + 180 * deg) : held ? facing + 14 * deg : thin || (shot.round && Math.abs(facing) > 0.1 ? facing - 16 * deg * Math.sign(facing) : -16 * deg);
  const points = (follow: boolean): Point[] =>
    framed.flatMap((s) => {
      const it = seenAt(s);
      if (!it) return [];
      const home = follow ? spot(s) : ([0, 0, 0] as Vec);
      const c = sub(spot(s), home);
      const half = it.object ? (spanOf(it).map((v) => Math.max(0.2, v / 2)) as Vec) : ([0.42, 0.42, 0.42] as Vec);
      const list: Point[] = [-1, 1].flatMap((x) =>
        [-1, 1].flatMap((y) => [-1, 1].map((z) => ({ p: add(c, [x * half[0], y * half[1], z * half[2]]), r: 0 }))),
      );
      // Keep the fingers in the picture.
      const holder = it.object?.holder ? find(s, it.object?.holder) : undefined;
      if (holder) list.push({ p: sub(holder.hands[0], home), r: 0.14 * holder.scale });
      return list;
    });
  const [still, moving] = [points(false), points(true)];
  let best: (Plan & { cost: number }) | undefined;
  for (const turn of [0, 18, -18, 36, -36, 58, -58, 85, -85, ...(shot.drawn && thing ? [120, -120, 160] : [])])
    for (const tilt of [0, 14, 30, 44]) {
      const yaw = clamp(front, -limit, limit) + turn * deg;
      if (Math.abs(wrap(yaw)) > limit + 1e-6) continue;
      const aimed = { yaw, pitch: Math.min(78, pitch + tilt) * deg };
      const { back, right, up } = axes(aimed);
      const [a, b] = [still, moving].map((list) => {
        const eye = fit(list, aimed, style.fov, frame);
        return { eye, depth: dot(sub(eye, mean(list.map((q) => q.p))), back) };
      });
      const follow = (!changes || (shot.drawn !== undefined && !lifted && a.depth > 2.2 * b.depth)) && a.depth > b.depth * (thing ? 1.6 : 1.2);
      const { eye, depth } = follow ? b : a;
      const at = (s: Stage) => (follow ? add(eye, spot(s)) : eye);
      const awkward = trouble(shot, [when[0], when.at(-1)!], (s) => ({
        eye: at(s),
        seen: thing ? [seenAt(s)].flatMap((x) => x ?? []) : [],
        skip: reader ? [reader.id] : [person],
        // Look at its edges too, so nothing covers half of it.
        spots: [-0.6, 0.6].flatMap((k) => [
          add(spot(s), right, k * Math.max(size[0], size[2])),
          add(spot(s), up, k * size[1]),
        ]),
      }));
      let cost = awkward + Math.abs(turn) / 80 + tilt / 60;
      if (shot.drawn && thing) {
        if (awkward > 20 && best) continue;
        const made = { ...aimed, distance: depth, aim: add(eye, back, -depth), follow, fov: style.fov, creep: style.creep, sway: style.sway, punch: 0, ids: [thing] };
        if (best && 0.3 * cost >= best.cost) continue;
        cost = (awkward > 20 ? 20 : 0) + 0.3 * cost + 1.5 * rate(shot, made, 'insert', { whole: false });
      }
      if (!best || cost < best.cost - 1e-9)
        best = {
          ...aimed,
          distance: depth,
          aim: add(eye, back, -depth),
          follow,
          fov: style.fov,
          creep: style.creep,
          sway: style.sway,
          punch: 0,
          ids: [thing ?? person],
          ...(thing ? {} : { hand: busy }),
          cost,
        };
    }
  return { ...best!, score: best!.cost } as Plan;
}

// A phone as its holder sees it: upright and filling the picture, from right in front
// of their face. Null when it is not held up to be read.
function inHand(shot: Set, when: number[], thing: Subject): Plan | null {
  const stage = shot.stage(when[when.length >> 1]);
  const [it, holder] = [find(stage, thing.id), find(stage, thing.object!.holder!)];
  const panel = it?.object?.screen;
  if (!panel || !holder || panel.pitch < 12 * deg || panel.pitch > 80 * deg) return null;
  const face = headOf(holder).center;
  const { center, yaw } = panel;
  const [w, h] = panel.size;
  const k = holder.scale;
  // A little more from above than square on, which clears the chest.
  for (const more of [0, 8, 16, 24])
    // A wide page needs more room than a phone.
    for (const distance of [...(w > 0.7 * k ? [3, 2.6, 2.2, 1.8] : []), 1.5, 1.2, 1, 0.85, 0.7].map((d) => d * k)) {
      const pitch = Math.min(80 * deg, panel.pitch + more * deg);
      const { back, up } = axes({ yaw, pitch });
      const eye = add(center, back, distance);
      const [dx, dy, dz] = sub(eye, face);
      const ahead = dx * Math.sin(holder.facing) + dz * Math.cos(holder.facing);
      if (Math.abs(dy) < 0.75 * k && ahead < 0.46 * k) continue; // in the head
      if (dy <= -0.4 * k && ahead < 0.42 * k) continue; // in the chest
      const past = clamp(dot(sub(face, eye), sub(center, eye)) / distance ** 2, 0, 1);
      if (distance > 1.5 * k && Math.hypot(...sub(face, add(eye, sub(center, eye), past))) < 0.52 * k) continue; // through the hair
      const tall = Math.max(w / ((w > 0.7 * k ? 0.8 : 0.62) * 2 * distance * VIEW.aspect), h / (0.58 * 2 * distance));
      const fov = (2 * Math.atan(tall)) / deg;
      if (fov > 66) continue;
      const aim = add(center, up, 0.05 * distance * tall);
      const hide = stage.people.filter((s) => s.id !== holder.id && [bodyBox(s, 0.6), armBox(s, 0), armBox(s, 1)].some((b) => inside(b, eye, 0.3) || blocks(b, eye, center))).map((s) => s.id);
      return { yaw, pitch, distance, aim, follow: false, fov, creep: 0.04, sway: 0.5, punch: 0, ids: [thing.id], hide };
    }
  return null;
}

// Straight at a screen, closing in until it fills the width of the picture. Whoever
// sits in front of it is left out, with the chair, as if the camera had moved in past them.
function onScreen(shot: Set, when: number[], thing: Subject, { center, size: [w, h], yaw, pitch }: Panel): Plan {
  const { back, right, up } = axes({ yaw, pitch });
  // With a chair or a wall in between, come closer with a wider lens.
  const lens = (fov: number) => {
    const tall = Math.tan((fov * deg) / 2);
    return { fov, tall, distance: Math.max(w / (2 * tall * VIEW.aspect * 0.97), h / (2 * tall * 0.62)) };
  };
  const near = (shot.scenery?.() ?? []).filter((b) => b.part !== 'room' && b.max[1] > thing.at[1] + 0.05 && [0, 1, 2].every((i) => b.min[i] < center[i] + 5 && b.max[i] > center[i] - 5));
  const clear = ({ distance }: { distance: number }) => {
    const eye = add(center, back, distance * 1.08);
    return !near.some((b) => inside(b, eye, 0.1) || [-0.45, 0, 0.45].some((x) => [-1, 0, 0.45].some((y) => blocks(b, eye, add(add(add(center, right, x * w), up, y * h), back, 0.06)))));
  };
  const { fov, tall, distance } = [34, 44, 54, 64, 74].map(lens).find(clear) ?? lens(34);
  // A little above the middle, which leaves room for the caption.
  const aim = add(center, up, -0.1 * distance * tall);
  const creep = shot.frames < 24 ? 0.06 : 0.3;
  const hide = new Set<string>();
  const corners = [[0, 0], [-0.47, -0.47], [0.47, -0.47], [-0.47, 0.47], [0.47, 0.47]].map(([x, y]) => add(add(center, axes({ yaw, pitch }).right, x * w), up, y * h));
  for (const f of when) {
    const { people, objects } = shot.stage(f);
    // What it stands on stays, or it would hang in the air.
    const [x, y, z] = thing.at;
    const under = (o: Subject) =>
      o.object && (o.object.pieces ?? [boxOf(o)]).some(({ min, max }) => Math.abs(max[1] - y) < 0.12 && x > min[0] && x < max[0] && z > min[2] - 0.2 && z < max[2] + 0.2);
    for (const s of [...people, ...objects.filter((o) => o.id !== thing.id && !o.worn && !under(o))])
      for (const far of [distance, distance * (1 + creep)]) {
        const eye = add(aim, back, far);
        const room = s.object ? (s.object.pieces ?? [boxOf(s)]) : [bodyBox(s, 0.6), armBox(s, 0), armBox(s, 1)];
        if (room.some((b) => inside(b, eye, 0.3) || corners.some((p) => blocks(b, eye, p)))) hide.add(s.id);
      }
  }
  return { yaw, pitch, distance, aim, follow: false, fov, creep, sway: 0.8, punch: 0, ids: [thing.id], hide: [...hide] };
}

// Behind the first person's shoulder, with the second in the open half of the picture.
function overShoulder(shot: Set, when: number[], from: string, to: string, limit: number) {
  const fov = 46;
  const across = Math.atan(Math.tan((fov * deg) / 2) * VIEW.aspect);
  const stage = shot.stage(when[when.length >> 1]);
  const [a, b] = [find(stage, from)!, find(stage, to) ?? find(shot.stage(when[0]), to)!];
  const [p, q] = [headOf(a).center, headOf(b).center];
  const flat = Math.max(0.6, Math.hypot(q[0] - p[0], q[2] - p[2]));
  const ahead: Vec = [(q[0] - p[0]) / flat, 0, (q[2] - p[2]) / flat];
  const behind = 2.15 * a.scale;
  // Step aside until the two heads are far enough apart on screen.
  const aside = (back: number) => {
    const apart = (s: number) => Math.atan2(s, back) - Math.atan2(s, back + flat);
    let side = 0.4 * a.scale;
    while (apart(side) < across * 1.32 && side < 2.4 * a.scale) side += 0.05 * a.scale;
    return side;
  };
  const near = (eye: Vec, aim: Aim) => {
    const rect = screenOf(eye, aim, fov);
    return Math.max(...[bodyBox(a, 0.45), armBox(a, 0), armBox(a, 1)].map((b) => share(rect(b) ?? { ...PICTURE, right: 0 }, PICTURE)));
  };
  let best: (Plan & { cost: number }) | undefined;
  for (const d of [1, -1])
    for (const [lift, step] of [[0.12, 1], [0.55, 1], [0.12, 0.72], [0.7, 0.72], [0.3, 0.55], [0.75, 0.55]]) {
      const out: Vec = [-ahead[2] * d, 0, ahead[0] * d];
      const eye = add(add(add(p, ahead, -behind * step), out, aside(behind * step)), [0, lift * a.scale, 0]);
      const line = sub(q, eye);
      const level = Math.hypot(line[0], line[2]);
      // Turn a little toward the near shoulder, which pushes the far face off center.
      const yaw = Math.atan2(-line[0], -line[2]) + d * across * 0.36;
      const rise = Math.tan((fov * deg) / 2);
      const pitch = Math.atan2(-line[1], level) + Math.atan(rise * 0.2);
      const distance = Math.hypot(...line);
      const cost =
        trouble(shot, [when[0], when.at(-1)!], (s) => ({
          eye,
          seen: [find(s, b.id)].flatMap((x) => x ?? []),
          skip: [a.id],
        })) +
        (Math.abs(wrap(yaw)) > Math.max(limit, 100 * deg) ? 1.2 : 0) +
        // Between equals, show the far face from its front.
        (b.object ? 0 : Math.abs(wrap(yaw - b.facing)) / 6) +
        lift / 4 +
        // The near one is a frame for the far one, not the subject.
        6 * Math.max(0, near(eye, { yaw, pitch }) - 0.24) +
        distance / 8;
      if (!best || cost < best.cost - 1e-9)
        best = {
          yaw,
          pitch,
          distance,
          aim: sub(add(eye, axes({ yaw, pitch }).back, -distance), mean([b.at, a.at])),
          follow: true,
          fov,
          creep: 0.03,
          sway: 1.2,
          punch: 0,
          ids: [b.id, a.id],
          cost,
        };
    }
  return best!;
}
const through = (of: string, to?: string): Plan => ({
  yaw: 0,
  pitch: 0,
  distance: 1,
  aim: [0, 0, 0],
  follow: true,
  fov: 58,
  creep: 0,
  sway: 0,
  punch: 0,
  ids: to ? [to, of] : [of],
  eyes: { of, to },
});

// ---- One frame ----

const plans = new WeakMap<Shot['stage'], { key: string; plan: Plan & { roof: number } }>();
function planOf(shot: Shot) {
  const key = shot.type + '|' + shot.targets + '|' + shot.frames;
  const known = plans.get(shot.stage);
  if (known?.key === key) return known.plan;
  const roof = shot.ceiling?.() ?? Infinity;
  const made = { ...plan({ ...shot, solids: bulk(shot.scenery?.() ?? []), roof }), roof };
  plans.set(shot.stage, { key, plan: made });
  return made;
}
// Averages a moving point over a few frames, so the camera eases in and out.
function smoothed(shot: Shot, f: number, read: (s: Stage) => Vec | undefined) {
  const list: Vec[] = [];
  for (let i = -6; i <= 6; i += 2) {
    const p = read(shot.stage(clamp(f + i, 0, shot.frames - 1)));
    if (p) list.push(p);
  }
  return list.length ? mean(list) : ([0, 0, 0] as Vec);
}

// A long level flight down the clearest line through the place, looking ahead and
// a little toward the nearer row of buildings.
const flights = new WeakMap<readonly Solid[], { from: Vec; to: Vec; side: number }>();
const nothing: readonly Solid[] = [];
function flightOf(all: readonly Solid[]) {
  const known = flights.get(all);
  if (known) return known;
  const CLEAR = 0.7,
    STEP = 0.5,
    FAR = 24;
  const within = (b: Solid) => Math.max(b.min[0], -b.max[0], b.min[2], -b.max[2]) < FAR + 14;
  const boxes = bulk(all).filter(within),
    walled = boxes.filter((b) => b.max[1] - b.min[1] > 2.4);
  let best = { from: [0, 3.3, 6] as Vec, to: [0, 3.3, -2] as Vec, side: -1, score: -Infinity };
  // Every seven and a half degrees, at three heights, on both sides of the middle.
  for (let k = 0; k < 24; k++) {
    const a = (k * 7.5 - 90) * deg;
    const ahead: Vec = [Math.sin(a), 0, -Math.cos(a)],
      out: Vec = [Math.cos(a), 0, Math.sin(a)];
    for (const height of [3.3, 4.4]) {
      const level = boxes.filter((b) => b.min[1] < height + CLEAR && b.max[1] > height - CLEAR);
      for (let off = -5; off <= 5; off += 1) {
        const at = (d: number) => add(add([0, height, 0], out, off), ahead, d);
        const free = (d: number) => {
          const p = at(d);
          return !level.some((b) => inside(b, p, CLEAR));
        };
        if (!free(0)) continue;
        let [near, far] = [0, 0];
        while (far < FAR && free(far + STEP)) far += STEP;
        while (near > -FAR && free(near - STEP)) near -= STEP;
        const plain = far - near - Math.abs(off) * 0.4 - (height - 3.3);
        if (plain + 14 <= best.score) continue;
        // Buildings close by on a side make the flight worth watching.
        const walls = [-1, 1].map((d) => {
          let n = 0;
          for (let s = near; s <= far; s += 4) {
            const [p, q] = [at(s), add(at(s), out, d * 14)];
            const tall = walled.filter((b) => blocks(b, p, q));
            // Too near, a wall is all there is to see.
            if (tall.some((b) => blocks(b, p, add(p, out, d * 4)))) n -= 1.5;
            else if (tall.some((b) => b.max[1] - b.min[1] > 4)) n++;
          }
          return n / Math.max(1, (far - near) / 4);
        });
        const side = walls[0] > walls[1] ? -1 : 1;
        const score = plain + 14 * (Math.max(...walls) + Math.min(0, ...walls));
        if (score > best.score) best = { from: at(near), to: at(far), side, score };
      }
    }
  }
  flights.set(all, best);
  return best;
}
function fly(shot: Shot, f: number) {
  const { from, to, side } = flightOf(shot.scenery?.() ?? nothing);
  const line = sub(to, from);
  const length = Math.hypot(...line);
  const ahead = line.map((v) => v / length) as Vec;
  const right: Vec = [-ahead[2], 0, ahead[0]];
  // About seven units a second, through the middle of the way.
  const run = Math.min(length, (7 * shot.frames) / 30);
  const u = f / Math.max(1, shot.frames - 1);
  const d = (length - run) / 2 + run * u;
  const position = add(add(from, ahead, d), [0, 0.12 * Math.sin(f / 21), 0]);
  // The head turns slowly to the windows as they pass.
  const turn = side * (28 + 16 * Math.sin((u - 0.25) * Math.PI)) * deg;
  const target = add(add(add(position, ahead, 9 * Math.cos(turn)), right, 9 * Math.sin(turn)), [0, 0.25, 0]);
  return { extra: 0, position, target, fov: 50, subjects: [] as Subject[], hide: [] as string[] };
}

// Holds on the first target while anyone speaks, then turns slowly to the last.
export const PAN = 100; // frames a slow pan takes when there is time
function pan(shot: Shot, f: number, shake: number): View {
  const [from, to] = [shot.targets[0], shot.targets.at(-1)];
  const now = shot.stage(0);
  const kind = (id?: string): SceneCamera => (id && find(now, id)?.object ? 'insert' : 'push');
  // Each half keeps its own plan, under its own stage.
  const half = (id: string | undefined, key: 'a' | 'b') => shoot({ ...shot, type: kind(id), targets: id ? [id] : [], stage: twin(shot.stage, key) }, f, shake);
  const a = half(from, 'a');
  if (!to || to === from) return a;
  const b = half(to, 'b');
  const [start, end] = panTime(shot);
  return between(a, b, smoother((f - start) / Math.max(1, end - start)));
}
const smoother = (x: number) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (6 * u - 15) + 10);
};
function between(a: View, b: View, w: number): View {
  const mix = (p: Vec, q: Vec) => p.map((v, i) => v + (q[i] - v) * w) as Vec;
  return {
    extra: a.extra + (b.extra - a.extra) * w,
    position: mix(a.position, b.position),
    target: mix(a.target, b.target),
    fov: a.fov + (b.fov - a.fov) * w,
    subjects: w < 0.5 ? a.subjects : b.subjects,
    hide: [],
  };
}
// One move from the first target to the last, 18 to 32 frames long, around the middle
// of the shot. Where a straight way is blocked, long or turns too far it is a cut instead.
// The timing follows the glides of roblox-reels-skill; see THIRD_PARTY_NOTICES.md.
const routes = new WeakMap<Shot['stage'], Map<string, boolean>>();
function glide(shot: Shot, f: number, shake: number): View {
  const [from, to] = [shot.targets[0], shot.targets.at(-1)];
  const kind = (id?: string): SceneCamera => (id && find(shot.stage(0), id)?.object ? 'insert' : 'push');
  const half = (id: string | undefined, key: string, at = f) => shoot({ ...shot, type: kind(id), targets: id ? [id] : [], stage: twin(shot.stage, key) }, at, shake);
  if (!to || to === from) return half(from, 'glide-a');
  const long = clamp(Math.round(shot.frames * 0.55), 12, 32);
  const start = Math.round((shot.frames - long) * 0.45);
  const known = routes.get(shot.stage) ?? new Map<string, boolean>();
  routes.set(shot.stage, known);
  const key = from + ' ' + to + ' ' + shot.frames;
  let clear = known.get(key);
  if (clear === undefined) {
    const middle = start + (long >> 1);
    const [a, b] = [half(from, 'glide-a', middle), half(to, 'glide-b', middle)];
    const way = (v: View) => Math.atan2(v.target[0] - v.position[0], v.target[2] - v.position[2]);
    const boxes = shot.scenery?.() ?? nothing;
    const people = shot.stage(middle).people;
    clear =
      Math.abs(wrap(way(b) - way(a))) < 80 * deg &&
      Math.hypot(...sub(b.position, a.position)) < 9 &&
      [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].every((w) => {
        const { position: p } = between(a, b, w);
        return !boxes.some((x) => inside(x, p, 0.25)) && !people.some((s) => Math.hypot(p[0] - s.at[0], p[2] - s.at[2]) < 0.9 * s.scale && p[1] < s.at[1] + s.tall * s.scale + 0.3);
      });
    known.set(key, clear);
  }
  const w = smoother((f - start) / long);
  return !clear || w === 0 || w === 1 ? (w < 0.5 ? half(from, 'glide-a') : half(to, 'glide-b')) : between(half(from, 'glide-a'), half(to, 'glide-b'), w);
}
// What a hit or a turn into another place does to the picture. A kick jumps to the other
// side every frame for seven frames, a snap zooms in within five and stays, and a whip
// turns the camera sideways. The kick is the one of roblox-reels-skill.
export const KICK = 7,
  SNAP = 5,
  WHIP = 5;
type Jolt = { kick?: number; snap?: number; whip?: number }; // frames since the hit, or how far off to the side
export function jolted<T extends { position: Vec; target: Vec; fov: number }>(view: T, { kick, snap, whip = 0 }: Jolt): T {
  let { target, fov } = view;
  const { position } = view;
  const line = sub(target, position);
  if (whip) target = add(position, turned(line, whip * 38 * deg));
  if (kick !== undefined && kick >= 0 && kick < KICK) {
    const by = (kick % 2 ? -1 : 1) * (1 - kick / KICK) * 0.024 * Math.hypot(...line);
    const flat = Math.hypot(line[0], line[2]) || 1;
    target = add(target, [(-line[2] / flat) * by, 0.6 * by, (line[0] / flat) * by]);
  }
  if (snap !== undefined && snap >= 0) fov *= 1 - 0.26 * (1 - (1 - Math.min(1, snap / SNAP)) ** 3);
  return { ...view, target, fov };
}
export function panTime({ frames, quiet = 0 }: Pick<Shot, 'frames' | 'quiet'>): [start: number, end: number] {
  const start = Math.min(quiet ? quiet + 6 : Math.round(frames * 0.12), Math.round(frames * 0.6));
  const hold = Math.min(36, Math.round((frames - start) * 0.25));
  return [start, Math.min(frames - 1 - hold, start + PAN * 1.4)];
}
const twins = new WeakMap<Shot['stage'], Record<string, Shot['stage']>>();
function twin(stage: Shot['stage'], key: string) {
  const known = twins.get(stage) ?? {};
  twins.set(stage, known);
  return (known[key] ??= (f) => stage(f));
}

// ---- Fisheye ----

// Half the height of the picture, as an angle. The scene is drawn flat with the
// angle FLAT, wide enough for the corners, and the pipeline then bends it.
export const BEND = 54 * deg;
const corner = Math.hypot(1, VIEW.aspect);
const FLAT = (2 * Math.atan(Math.tan(BEND * corner) / corner)) / deg;
const ease = (u: number) => u * u * (3 - 2 * u);
// With targets it rushes up to them; without, it looks down on the whole place.
function fisheye(shot: Shot, f: number, shake: number): View {
  const u = ease(clamp(f / Math.max(1, Math.min(shot.frames - 1, 60)), 0, 1));
  const lens = { fov: FLAT, bend: BEND, extra: 0 };
  const first = shot.targets[0] ? find(shot.stage(0), shot.targets[0]) : undefined;
  if (first) {
    // The usual close shot finds a side that sees the face; go in along its line.
    const type = first.object ? 'insert' : shot.targets.length > 1 ? 'push' : 'reaction';
    const base = shoot({ ...shot, type }, f, shake);
    const alone = type === 'reaction';
    const straight = sub(base.position, base.target);
    const far = Math.hypot(...straight);
    // Raised hands stay out of the way, or one fist would fill the picture: go in over
    // them, or else stop before them.
    const room = (way: Vec) =>
      Math.max(
        ...Array.from({ length: 9 }, (_, i) => {
          const who = first.object ? undefined : find(shot.stage(Math.round((i * (shot.frames - 1)) / 8)), first.id);
          if (!who) return 0;
          const from = headOf(who).center;
          return Math.max(...who.hands.map((h) => {
            const along = dot(sub(h, from), way);
            return Math.hypot(...sub(sub(h, from), way.map((v) => v * along) as Vec)) < 0.8 * who.scale ? along + 1.05 * who.scale : 0;
          }));
        }),
      );
    let yaw = Math.atan2(straight[0], straight[2]);
    // So near, little can stand in between: film a single face nearly from the front.
    // Judged by the end of the shot, when it is nearest and any turning is over.
    if (alone) {
      const last = shot.stage(Math.max(0, shot.frames - 4));
      const near = find(last, first.id) ?? first;
      const { center } = headOf(near);
      const front = near.face ?? near.facing;
      const off = wrap(yaw - front);
      const { people, objects } = last;
      const full = [...(shot.scenery?.() ?? nothing), ...people.filter((s) => s.id !== first.id).map((s) => bodyBox(s, 0.6)), ...objects.filter((s) => s.object!.holder !== first.id).map(boxOf)];
      const clear = (way: number) => {
        const spot = add(center, axes({ yaw: way, pitch: 10 * deg }).back, 1.3 * first.scale);
        return !full.some((b) => inside(b, spot, 0.15) || blocks(b, spot, center));
      };
      // Someone right in front leaves room only a little to the side, on either side.
      const side = off < 0 ? -1 : 1;
      const turns = [8, 16, 24, 32].flatMap((t) => [side * t * deg, -side * t * deg]).filter((t) => Math.abs(t) < Math.abs(off));
      yaw = [...(Math.abs(off) <= 8 * deg ? [yaw] : []), ...turns.map((t) => front + t)].find(clear) ?? yaw;
    }
    const pitch = Math.asin(clamp(straight[1] / far, -1, 1));
    const ways = [0, 14, 28, 40].map((up) => {
      const way = axes({ yaw, pitch: Math.min(pitch + up * deg, 48 * deg) }).back;
      return { way, least: Math.max((alone ? 0.86 : 1.5) * first.scale, room(way)), up: shot.drawn ? 2.2 * up : up };
    });
    const { way, least } = first.object ? { way: straight.map((v) => v / far) as Vec, least: 0.5 } : ways.slice(0, alone ? 4 : 1).reduce((a, b) => (b.least + b.up / 50 < a.least + a.up / 50 ? b : a));
    // On one person it ends on the face, which then swells like a balloon.
    const face = alone ? base.subjects[0] && headOf(base.subjects[0]).center : undefined;
    const target = face ? add(base.target, sub(add(face, [0, -0.12 * first.scale, 0]), base.target), 0.85 * u) : base.target;
    const run = type === 'push' ? 0.18 : alone ? 0.4 : 0.32; // how far in it goes
    return { ...base, ...lens, target, position: add(target, way, Math.max(least, far * (0.62 - run * u))) };
  }
  const roof = shot.ceiling?.() ?? Infinity;
  if (roof < Infinity) {
    const base = shoot({ ...shot, type: 'high', targets: [] }, f, shake);
    const position = add(base.target, sub(base.position, base.target), 0.62 - 0.14 * u);
    return { ...base, ...lens, position: [position[0], Math.min(position[1], roof - 0.5), position[2]] };
  }
  const { people } = shot.stage(0);
  const center = add(people.length ? mean(people.map((s) => s.at)) : [0, 0, 0], [0, 1, 0]);
  const from = (turn: number, k: number) => add(center, axes({ yaw: (turn + 7 * k) * deg, pitch: 40 * deg }).back, 15 - 5 * k);
  const boxes = shot.scenery?.() ?? nothing;
  // From the front, unless something stands in the way.
  const cost = (turn: number) =>
    Math.abs(turn) / 30 + [0, 0.5, 1].reduce((n, k) => n + (boxes.some((b) => inside(b, from(turn, k), 0.6)) ? 30 : 0) + (boxes.some((b) => blocks(b, from(turn, k), center)) ? 4 : 0), 0);
  const turn = [0, 20, -20, 40, -40, 65, -65].reduce((a, b) => (cost(b) < cost(a) ? b : a));
  const jolt: Vec = [0.2 * shake * Math.sin(f * 2.9), 0.2 * shake * Math.sin(f * 3.7 + 1), 0];
  return { ...lens, position: add(from(turn, f / Math.max(1, shot.frames - 1)), jolt), target: add(center, jolt), subjects: [], hide: [] };
}

// Half a person at the edge of a picture that is about someone else is a mistake, not
// company: when their head never gets into it, the rest of them steps out as well.
const strays = new WeakMap<Shot['stage'], { key: string; ids: string[] }>();
function strayers(shot: Shot, { ids, hide }: Plan) {
  const key = shot.type + '|' + shot.targets + '|' + shot.frames;
  const known = strays.get(shot.stage);
  if (known?.key === key) return known.ids;
  strays.set(shot.stage, { key, ids: [] }); // looked at as if nobody had stepped out
  if (!shot.round || !shot.targets.length || shot.type === 'over-shoulder' || shot.type === 'first-person') return [];
  const looks = [0, shot.frames >> 1, shot.frames - 1].map((f) => ({ camera: shoot(shot, f), people: shot.stage(f).people }));
  const out = looks[0].people
    .filter(({ id }) => !ids.includes(id) && !shot.stage(0).objects.concat(shot.stage(shot.frames - 1).objects).some((o) => o.object!.holder === id && ids.includes(o.id)) && !hide?.includes(id) && id !== shot.speaker && !shot.busy?.includes(id))
    .filter(({ id }) =>
      looks.every(({ camera, people }) => {
        const s = people.find((x) => x.id === id);
        const { center, radius } = s ? headOf(s) : { center: [0, 0, 0] as Vec, radius: 0 };
        const at = s && project(camera, center);
        if (!s || !at) return true;
        const room = radius / (2 * at.depth * Math.tan((camera.fov * deg) / 2));
        return at.x < -0.2 * room || at.x > 1 + 0.2 * room || at.y < -0.2 * room || at.y > 1;
      }),
    )
    .map((s) => s.id);
  strays.set(shot.stage, { key, ids: out });
  return out;
}

// The point a camera that follows someone stays with.
function homeOf(shot: Shot, p: Plan, s: Stage): Vec {
  const list = p.ids.flatMap((id) => find(s, id) ?? []);
  if (!list.length) return [0, 0, 0];
  if (p.hand !== undefined) return list[0].hands[p.hand];
  return shot.type === 'insert' ? middle(list[0]) : mean(list.map((x) => x.at));
}
// Where a plan stands at a frame, given the point it follows.
function lens(shot: Shot & { roof?: number }, p: Plan & { roof?: number }, f: number, home: Vec) {
  const u = f / Math.max(1, shot.frames - 1);
  // Movement is limited per second, so short cuts stay calm.
  const run = Math.min(1, shot.frames / 30 / 1.6);
  const zoom = p.creep >= 0 ? 1 + p.creep * run * (1 - u) + p.punch * Math.exp(-f / 3.5) : 1 + p.creep * run * (1 - u) ** 2;
  const distance = p.distance * zoom;
  const target = add(home, p.aim);
  const position = add(target, axes({ yaw: p.yaw + p.sway * run * (u - 0.5) * deg, pitch: p.pitch }).back, distance);
  position[1] = clamp(position[1], 0.12, Math.max(0.12, (p.roof ?? shot.roof ?? Infinity) - 0.5));
  return { position, target, fov: p.fov, distance };
}

type View = { extra: number; position: Vec; target: Vec; fov: number; bend?: number; subjects: Subject[]; hide: string[] };
export function shoot(shot: Shot, f: number, shake = 0): View {
  if (shot.type === 'fly') return fly(shot, f);
  if (shot.type === 'pan') return pan(shot, f, shake);
  if (shot.type === 'glide') return glide(shot, f, shake);
  if (shot.type === 'fisheye') return fisheye(shot, f, shake);
  if (shot.type === 'black') return shoot({ ...shot, type: 'wide' }, f, 0); // nothing is drawn
  const p = planOf(shot);
  let position: Vec, target: Vec;
  let { fov } = p;
  let distance = p.distance;
  // A held camera is never perfectly still.
  const [dx, dy] = [0.0035 * Math.sin(f / 13 + 1), 0.0028 * Math.sin(f / 17)];
  if (p.eyes) {
    const { of, to } = p.eyes;
    const head = smoothed(shot, f, (s) => {
      const a = find(s, of);
      return a && headOf(a).center;
    });
    const me = find(shot.stage(f), of);
    const size = me?.scale ?? 1;
    const goal = to
      ? smoothed(shot, f, (s) => {
          const b = find(s, to);
          return b && headOf(b).center;
        })
      : add(head, turned([0, -0.1, 1], me?.facing ?? 0), 6);
    const flat = Math.max(0.01, Math.hypot(goal[0] - head[0], goal[2] - head[2]));
    // Just in front of the face, so the head and hat stay behind the lens.
    position = add(head, [((goal[0] - head[0]) / flat) * 0.62 * size, -0.08 * size, ((goal[2] - head[2]) / flat) * 0.62 * size]);
    const line = sub(goal, position);
    distance = Math.hypot(...line);
    const it = to ? find(shot.stage(f), to) : undefined;
    // Someone very near needs a wider eye to fit.
    const radius = it ? (it.object ? Math.max(0.35, headOf(it).radius * 1.3) : 0.72 * it.scale) : 1;
    fov = clamp((2 * Math.atan(radius / distance / (VIEW.aspect * 0.9))) / deg, 44, 76);
    target = add(add(position, line), [0, -0.12 * distance * Math.tan((fov * deg) / 2), 0]);
  } else {
    const home = p.follow ? smoothed(shot, f, (s) => homeOf(shot, p, s)) : ([0, 0, 0] as Vec);
    ({ position, target, distance } = lens(shot, p, f, home));
  }
  const jolt: Vec = [
    distance * (dx + 0.13 * shake * Math.sin(f * 2.9)),
    distance * (dy + 0.13 * shake * Math.sin(f * 3.7 + 1)),
    0,
  ];
  const now = shot.stage(f);
  return {
    // How far a group or giant pushed the camera beyond its usual distance.
    extra: Math.max(0, distance - 8.5),
    position: add(position, jolt, 0.4),
    target: add(target, jolt),
    fov,
    // Who the camera is on; the first is the point of focus.
    subjects: p.ids.flatMap((id) => find(now, id) ?? []),
    hide: [...(p.hide ?? []), ...strayers(shot, p)],
  };
}

// Where heads land on screen, from 0 at the top left to 1 at the bottom right.
// Captions use this to stay off faces.
export function headBoxes(
  { position, target, fov = VIEW.fov, bend }: { position: Vec; target: Vec; fov?: number; bend?: number },
  subjects: Subject[],
) {
  return subjects.flatMap((s) => {
    const { center, radius } = headOf(s);
    const at = project({ position, target, fov, bend }, center);
    if (!at) return [];
    const h = bend ? Math.atan(radius / at.depth) / (2 * bend) : radius / (2 * at.depth * Math.tan((fov * deg) / 2)),
      w = h / VIEW.aspect;
    return [{ id: s.id, left: at.x - w, right: at.x + w, top: at.y - h, bottom: at.y + h }];
  });
}
// A world point on screen, or null when it is behind the lens.
export function project({ position, target, fov, bend }: { position: Vec; target: Vec; fov: number; bend?: number }, p: Vec) {
  const cross = (a: Vec, b: Vec): Vec => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const unit = (a: Vec): Vec => add([0, 0, 0], a, 1 / (Math.hypot(...a) || 1));
  const forward = unit(sub(target, position)),
    right = unit(cross(forward, [0, 1, 0])),
    up = cross(right, forward);
  const d = sub(p, position);
  const depth = dot(d, forward);
  if (depth < 0.1) return null;
  const off = Math.hypot(dot(d, right), dot(d, up)) / depth;
  // Through the bent lens, distance on screen follows the angle.
  const tall = bend ? (off > 1e-6 ? (bend * off) / Math.atan(off) : bend) : Math.tan((fov * deg) / 2);
  return {
    x: 0.5 + dot(d, right) / (2 * depth * tall * VIEW.aspect),
    y: 0.5 - dot(d, up) / (2 * depth * tall),
    depth,
  };
}
