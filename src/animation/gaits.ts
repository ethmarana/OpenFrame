import { clamp } from './rig.ts';
import { treadmillGait } from './treadmill.ts';
import { strides, walk } from './walk.ts';

// Ways to cross the floor. A gait gives the feet around a moving middle; `z` is
// how far that middle still is from the end, so z plus a planted foot is fixed.
export const paces = ['walk', 'run', 'sneak'] as const;
export type Pace = (typeof paces)[number];
export type Step = { z: number; y: number; pitch?: number; bend?: number };
export type Gait = {
  z: number;
  bounce: number;
  swing: number; // -1..1, right foot ahead at 1
  foot: (side: number) => Step;
  style?: Pace | 'treadmill';
  effort?: number; // 0..1, fades the lean of a run or a sneak in and out
};
export const speeds: Record<Pace, number> = { walk: 1.6, run: 4, sneak: 0.8 }; // units per second

const REACH = 0.36; // share of a running step that a foot stays down either side of the body
const EASE = 0.12; // share of a run spent getting up to speed, and again slowing down
function travel(u: number) {
  const top = 1 / (1 - EASE);
  if (u < EASE) return (top * u * u) / (2 * EASE);
  if (u > 1 - EASE) return 1 - (top * (1 - u) ** 2) / (2 * EASE);
  return top * (u - EASE / 2);
}
// Both feet leave the floor between steps. Each foot stays on its own marks.
export function run(u: number, length = 4.6): Gait {
  const n = Math.max(1, Math.round(length / 1.15));
  const size = length / n;
  const middle = travel(clamp(u)) * n; // in steps
  const foot = (side: number): Step => {
    const first = side === 1 ? 1 : 2; // the left foot goes first
    // Marks this foot stands on, in steps: the start, every second step, the end.
    const marks = [0];
    for (let i = first; i < n; i += 2) marks.push(i);
    marks.push(n);
    for (let i = 0; i + 1 < marks.length; i++) {
      const [from, to] = [marks[i], marks[i + 1]];
      if (to === from) continue;
      const off = from === 0 ? 0.12 * first : from + REACH;
      const on = to === n ? n - (to - from < 1.5 ? 0.02 : 0.2) : to - REACH;
      if (middle <= off) return { z: (from - middle) * size, y: 0, pitch: 0, bend: 0 };
      if (middle < on) {
        const p = (middle - off) / (on - off),
          up = Math.sin(Math.PI * p),
          e = p * p * (3 - 2 * p);
        return {
          z: (from + (to - from) * e - middle) * size,
          // The heel kicks up behind, then the knee brings it through.
          y: up * (0.3 - 0.1 * p),
          pitch: 1.15 * Math.sin(Math.PI * Math.min(1, p * 1.35)) - 0.3 * up * p,
          bend: up,
        };
      }
    }
    return { z: (n - middle) * size, y: 0, pitch: 0, bend: 0 };
  };
  const airborne = Math.min(foot(-1).y, foot(1).y);
  return {
    z: (middle - n) * size,
    bounce: 0.05 * Math.sin(2 * Math.PI * (middle - 0.25)) * Math.min(1, 6 * u, 6 * (1 - u)) + 0.4 * airborne - 0.02,
    swing: clamp((foot(-1).z - foot(1).z) / size, -1.2, 1.2),
    foot,
    style: 'run',
    effort: clamp(Math.min(u, 1 - u) * 7),
  };
}
// Short high steps on tiptoe, with a wary pause on each.
export function sneak(u: number, length = 1.4): Gait {
  const n = Math.max(1, Math.round(length / 0.42));
  const g = walk(u, length, n, (p) => p - 0.13 * Math.sin(2 * Math.PI * p));
  return {
    ...g,
    bounce: 1.4 * g.bounce,
    style: 'sneak',
    effort: clamp(Math.min(u, 1 - u) * 8),
    foot: (s) => {
      const { y, z } = g.foot(s);
      return { z, y: 1.9 * y, pitch: 2.6 * y, bend: clamp(8 * y) };
    },
  };
}
export function gaitOf(style: Pace, u: number, length: number): Gait {
  if (style === 'run') return run(u, length);
  if (style === 'sneak') return sneak(u, length);
  const g = walk(u, length, strides(length));
  return { ...g, style, foot: (s) => ({ ...g.foot(s), pitch: 1.6 * g.foot(s).y }) };
}
export const beltGait = (f: number): Gait => ({ ...treadmillGait(f), style: 'treadmill' });
