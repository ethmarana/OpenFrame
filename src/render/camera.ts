import type { Vec } from '../scene/compile.ts';
import type { SceneCamera } from '../scene/schema.ts';
import { cameras, smooth, type Shot } from '../timeline.ts';

const isPreset = (mode: SceneCamera): mode is Shot['camera'] =>
  (cameras as readonly string[]).includes(mode);
export const VIEW = { fov: 36, aspect: 9 / 16 };
const halfWidth = Math.tan((VIEW.fov * Math.PI) / 360) * VIEW.aspect;

export function shoot(mode: SceneCamera, u: number, bakery: boolean, subjects: Subject[], shake: number, f: number) {
  const ease = smooth(u);
  const n = Math.max(1, subjects.length);
  const [tx, ty, tz] = [0, 1, 2].map((i) => subjects.reduce((v, s) => v + s.at[i], 0) / n);
  const size = subjects.length ? Math.max(...subjects.map((s) => s.scale)) : 1;
  const town = subjects[0]?.town ?? false;
  const running = subjects.some((s) => s.running);
  const preset = isPreset(mode) ? mode : 'close'; // until package D draws the rest
  const [x, y, distance, target] = {
    wide: [0.92 - 0.84 * ease, 1.61, 8.48, 1.39],
    push: [0.21, 1.86, 6.86 - 1.44 * ease, 1.76],
    close: [-0.17, 2.08, 4.62 - 0.24 * ease, 2.01],
    orbit: [-2.4 + 4.8 * ease, 1.49, 7.48, 1.39],
    pull: [0.14 + 0.94 * ease, 1.62 + 0.86 * ease, 6.16 + 2.63 * ease, 1.5],
  }[preset];
  const shop = mode === 'wide' && (bakery || running);
  const near = town && mode === 'close' ? 0.36 : 0;
  const lift = town && !shop ? (running ? 0.19 : 0) + (mode === 'close' ? 0.18 : 0.11) : 0;
  const view = shop ? [-0.48, 3.64, 10.35, 2.49] : [x, y + lift, distance + near, target + lift];
  // Back away until a group fits the portrait frame.
  const spread = Math.max(0, ...subjects.map((s) => Math.abs(s.at[0] - tx) + (n > 1 ? 1.05 * s.scale : 0)));
  const back = Math.max(view[2] * size, spread / halfWidth);
  const jx = shake * Math.sin(f * 2.9),
    jy = shake * Math.sin(f * 3.7 + 1);
  return {
    // How far a group or giant pushed the camera beyond its usual distance.
    extra: back - view[2],
    position: [tx + view[0] + jx, ty + view[1] * size + jy, tz + back] as Vec,
    target: [tx + (shop ? -0.48 : 0) + jx, ty + view[3] * size + jy, tz] as Vec,
  };
}
export type Subject = {
  id: string;
  at: Vec;
  scale: number;
  town: boolean;
  running: boolean;
  lift?: number; // how far a jump raises the head, or sitting lowers it
  drift?: [x: number, z: number]; // how far bending or lying down carries the head from `at`
  object?: { size: Vec; holder?: string }; // set when the subject is an object; `at` is its base
};


// The face and hair of an upright character, in world units. Tall hats reach higher.
export const headOf = (s: Subject) => ({
  center: [s.at[0] + (s.drift?.[0] ?? 0), s.at[1] + 2.25 * s.scale + (s.lift ?? 0), s.at[2] + (s.drift?.[1] ?? 0)] as Vec,
  radius: 0.5 * s.scale,
});

// Where heads land on screen, from 0 at the top left to 1 at the bottom right.
// Captions use this to stay off faces.
export function headBoxes({ position, target }: { position: Vec; target: Vec }, subjects: Subject[]) {
  const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: Vec, b: Vec): Vec => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const unit = (a: Vec): Vec => {
    const n = Math.hypot(...a) || 1;
    return [a[0] / n, a[1] / n, a[2] / n];
  };
  const forward = unit(sub(target, position)),
    right = unit(cross(forward, [0, 1, 0])),
    up = cross(right, forward);
  const tall = Math.tan((VIEW.fov * Math.PI) / 360);
  return subjects.flatMap((s) => {
    const { center, radius } = headOf(s);
    const d = sub(center, position);
    const depth = dot(d, forward);
    if (depth < 0.1) return [];
    const x = 0.5 + dot(d, right) / (2 * depth * tall * VIEW.aspect),
      y = 0.5 - dot(d, up) / (2 * depth * tall);
    const h = radius / (2 * depth * tall),
      w = h / VIEW.aspect;
    return [{ id: s.id, left: x - w, right: x + w, top: y - h, bottom: y + h }];
  });
}
