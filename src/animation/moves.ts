import { z } from 'zod';
import type { Body } from './library.ts';
import { clamp, HIP, type Foot, type Vec } from './rig.ts';
import { CodeError, program, type Program, type Values } from './code.ts';

// Moves written for one video and kept for the next: a body's, or those of a thing and
// its parts. The code is in the language of code.ts.
export const moveId = z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/);
const base = z.strictObject({
  version: z.literal(1).default(1),
  id: moveId,
  about: z.string().trim().min(1).max(160),
  who: z.enum(['character', 'object']),
  // The library prop whose named parts it moves. Without one it moves anything as a whole.
  prop: moveId.optional(),
  // once: plays and is over. hold: plays and stays as it ended. loop: begins again.
  mode: z.enum(['once', 'hold', 'loop']),
  seconds: z.number().min(0.1).max(12),
  code: z.string().min(1).max(4000),
});
export type Move = z.infer<typeof base>;
export const moveSchema = base.superRefine((move, context) => {
  try {
    read(move);
  } catch (e) {
    if (!(e instanceof CodeError)) throw e;
    context.addIssue({ code: 'custom', path: ['code'], message: e.message });
  }
});

export const inputs = ['t', 'p', 'd', 'clock'] as const;
const aims = ['target.x', 'target.y', 'target.z'] as const;
// What a body can move, in units and degrees.
export const channels = [
  'body.x', 'body.y', 'body.z', 'body.turn', 'body.flip', 'body.roll',
  'hip.y', 'torso.bend', 'torso.turn', 'torso.lean', 'head.nod', 'head.turn', 'head.tilt', 'eyes.side', 'eyes.up', 'mouth.open',
  ...['right', 'left'].flatMap((s) => [`arm.${s}.raise`, `arm.${s}.out`, `hand.${s}.x`, `hand.${s}.y`, `hand.${s}.z`, `foot.${s}.x`, `foot.${s}.y`, `foot.${s}.z`, `foot.${s}.point`]),
] as const;
const bodyChannels = new Set<string>(channels);
export const ways = ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'scale', 'show'] as const;
const partOutput = /^([a-z][a-z0-9_-]*)\.(x|y|z|pitch|yaw|roll|scale|show)$/;

const programs = new Map<string, Program>();
export function read({ who, code }: Pick<Move, 'who' | 'code'>): Program {
  const key = who + '\n' + code;
  let known = programs.get(key);
  if (!known) {
    known = who === 'character' ? program(code, [...inputs, ...aims], (o) => bodyChannels.has(o)) : program(code, inputs, (o) => partOutput.test(o));
    if (programs.size > 400) programs.clear();
    programs.set(key, known);
  }
  return known;
}
// Whether it moves the body as a whole, so that a gesture without that leaves it hovering.
export const carries = (move: Move) => read(move).outputs.some((o) => o.startsWith('body.'));
// How far a move has come `t` seconds after it began.
export function timeOf({ mode, seconds: d }: Move, t: number, clock: number): Values {
  const at = mode === 'loop' ? Math.max(0, t) % d : clamp(t, 0, d);
  return { t: at, p: at / d, d, clock };
}

const rad = (v: number) => (v * Math.PI) / 180;
export type Whole = { shift: Vec; turn: number; flip: number; roll: number };
// A body move at one moment: the channels of the acting library, and the whole body.
export function bodyAt(move: Move, t: number, clock: number, target: Vec = [0, 1.4, 1.5]): { part: Partial<Body>; whole: Whole } {
  const { outputs, run } = read(move);
  const v = run({ ...timeOf(move, t, clock), 'target.x': target[0], 'target.y': target[1], 'target.z': target[2] });
  const has = (start: string) => outputs.some((o) => o.startsWith(start));
  const get = (name: string, other = 0) => (outputs.includes(name) ? v[name] : other);
  const part: Partial<Body> = {};
  if (has('hip.')) part.hip = [0, clamp(get('hip.y'), -HIP + 0.2, 0), 0];
  if (has('torso.')) part.torso = [rad(get('torso.bend')), rad(get('torso.turn')), rad(get('torso.lean'))];
  if (has('head.')) part.head = [rad(get('head.nod')), rad(get('head.turn')), rad(get('head.tilt'))];
  if (has('eyes.')) part.gaze = [clamp(get('eyes.side'), -1, 1), clamp(get('eyes.up'), -1, 1)];
  if (has('mouth.')) part.face = [clamp(get('mouth.open')), 0, 0];
  if (has('arm.') || has('hand.')) {
    const arm = (side: 'right' | 'left', d: number) => {
      if (has('hand.' + side)) return { to: [get(`hand.${side}.x`, d * 0.75), get(`hand.${side}.y`, 1), get(`hand.${side}.z`)] as Vec };
      if (!has('arm.' + side)) return undefined;
      return { swing: -rad(get(`arm.${side}.raise`)), spread: d * Math.max(0.05, rad(get(`arm.${side}.out`))) };
    };
    const [right, left] = [arm('right', -1), arm('left', 1)];
    part.arms = { ...(right ? { right } : {}), ...(left ? { left } : {}) };
  }
  if (has('foot.')) {
    const foot = (side: string): Foot => {
      const y = Math.max(0, get(`foot.${side}.y`));
      return { x: get(`foot.${side}.x`), y, z: get(`foot.${side}.z`), pitch: clamp(rad(get(`foot.${side}.point`)), -1.2, 1.2), bend: clamp(y * 2), raise: 0, hinge: 0 };
    };
    part.feet = [foot('right'), foot('left')];
  }
  return { part, whole: { shift: [get('body.x'), Math.max(0, get('body.y')), get('body.z')], turn: rad(get('body.turn')), flip: rad(get('body.flip')), roll: rad(get('body.roll')) } };
}

export type Way = { at: Vec; turn: Vec; scale: number };
// The parts of a thing at one moment, by the name of their group; `all` is the whole.
export function partsAt(move: Move, t: number, clock: number): Record<string, Way> {
  const { outputs, run } = read(move);
  const v = run(timeOf(move, t, clock));
  const out: Record<string, Way> = {};
  for (const name of outputs) {
    const [, group, way] = partOutput.exec(name)!;
    const g = (out[group] ??= { at: [0, 0, 0], turn: [0, 0, 0], scale: 1 });
    const x = v[name];
    if (way === 'x' || way === 'y' || way === 'z') g.at['xyz'.indexOf(way)] = clamp(x, -30, 30);
    else if (way === 'scale') g.scale *= clamp(x, 0.001, 20);
    else if (way === 'show') g.scale *= x > 0.5 ? 1 : 0.001;
    else g.turn[['pitch', 'yaw', 'roll'].indexOf(way)] = rad(x);
  }
  return out;
}

// Rotations as three.js applies them: z first, then y, then x.
type Matrix = number[][];
const matrixOf = ([x, y, z]: Vec): Matrix => {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [[c * e, -c * f, d], [a * f + b * e * d, a * e - b * f * d, -b * c], [b * f - a * e * d, b * e + a * f * d, a * c]];
};
const times = (m: Matrix, n: Matrix): Matrix => m.map((row) => [0, 1, 2].map((k) => row.reduce((s, v, i) => s + v * n[i][k], 0)));
const turned = (m: Matrix, v: Vec) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Vec;
const anglesOf = (m: Matrix): Vec => {
  const y = Math.asin(clamp(m[0][2], -1, 1));
  return Math.abs(m[0][2]) < 0.99999 ? [Math.atan2(-m[1][2], m[2][2]), y, Math.atan2(-m[0][1], m[0][0])] : [Math.atan2(m[2][1], m[1][1]), y, 0];
};
type Moving = { size: Vec; at?: Vec; turn?: Vec; group?: string };
// The parts themselves, moved. Whoever measures or draws them needs to know nothing
// about moves. Each group turns around its joint, or around its own middle.
export function posed<T extends Moving>(parts: readonly T[], pose: Record<string, Way>, joints: Record<string, Vec> = {}): T[] {
  const middles = new Map<string, Vec>();
  const middleOf = (group: string): Vec => {
    if (joints[group]) return joints[group];
    let known = middles.get(group);
    if (!known) {
      const mine = parts.filter((p) => p.group === group);
      known = [0, 1, 2].map((k) => {
        const low = Math.min(...mine.map((p) => (p.at?.[k] ?? 0) - (k === 1 ? 0 : p.size[k] / 2)));
        const high = Math.max(...mine.map((p) => (p.at?.[k] ?? 0) + (k === 1 ? p.size[k] : p.size[k] / 2)));
        return (low + high) / 2;
      }) as Vec;
      middles.set(group, known);
    }
    return known;
  };
  return parts.map((p) => {
    const way = p.group && pose[p.group];
    if (!way) return p;
    const joint = middleOf(p.group!);
    const size = p.size.map((v) => Math.max(0.0005, v * way.scale)) as Vec;
    const [x, y, z] = p.at ?? [0, 0, 0];
    const middle: Vec = [x - joint[0], y + p.size[1] / 2 - joint[1], z - joint[2]];
    const m = matrixOf(way.turn);
    const to = turned(m, middle.map((v) => v * way.scale) as Vec).map((v, k) => v + joint[k] + way.at[k]) as Vec;
    const turn = anglesOf(times(m, matrixOf((p.turn ?? [0, 0, 0]).map(rad) as Vec))).map((v) => (v * 180) / Math.PI) as Vec;
    return { ...p, size, at: [to[0], to[1] - size[1] / 2, to[2]] as Vec, turn };
  });
}
