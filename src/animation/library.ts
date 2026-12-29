import { bump, keys, ramp, rest, spring } from './curves.ts';
import { ANKLE, clamp, DROP, HALF, HIP, lean, mix, MOUTH, THIGH, type Foot, type Vec } from './rig.ts';

// What characters can do. Each action is data for the AI and the scene runtime,
// plus a pure function from its own frame to the body channels it moves.

// Contact, release or landing happens on `key`: use it for sounds and hand-overs.
export type Meta = {
  about: string; // for the AI
  // body: the legs and posture. upper: arms and torso, over any posture. head: over everything.
  layer: 'body' | 'upper' | 'head';
  mode: 'once' | 'loop' | 'hold'; // plays through, repeats, or settles and stays
  length: number; // frames until it has read on screen; for `once`, all of it
  key: number;
  uses: Channel[];
  target?: 'optional' | 'partner'; // a point to act on, or another character
  object?: 'held' | 'both-hands'; // carried in the right hand, or between both
  needs?: 'object' | 'character'; // looks wrong without something in hand, or cannot happen without someone
  seat?: true; // rests on a surface, the floor by default
  distance?: number; // between the two characters
  posture?: 'sit' | 'kneel' | 'lie'; // stays until another body action or a move
  feeling?: Feeling;
};
// Expression names of the character package; a scene's own choice wins.
export type Feeling = 'surprised' | 'happy' | 'sad' | 'angry' | 'scared' | 'embarrassed' | 'love';

export type Pair<T> = [right: T, left: T];
// An arm is given as angles, or as the point its hand should touch, either in
// torso space (`at`) or in character space (`to`).
export type ArmGoal = { swing: number; spread: number; shift?: Vec } | { at: Vec } | { to: Vec };
export type Body = {
  hip: Vec; // offset from standing
  torso: Vec; // pitch forward, yaw, roll
  head: Vec; // pitch down, yaw, tilt
  gaze: [across: number, up: number]; // -1..1
  face: [mouth: number, lids: number, surprise: number];
  feet: Pair<Foot>; // in character space; pitch 1 points the toes down
  arms: Partial<Record<'right' | 'left', ArmGoal>>;
  air: number; // height of a jump
  // The held object: 1 to center it between both hands, its offset from the hand, its tilt.
  grip: [both: number, x: number, y: number, z: number, pitch: number, yaw: number];
};
export type Channel = 'root' | 'torso' | 'head' | 'eyes' | 'mouth' | 'left arm' | 'right arm' | 'left leg' | 'right leg' | 'object';
export type Context = {
  f: number; // frames since the action began; may start above zero after a cut
  t: number; // the same in seconds
  clock: number; // seconds that keep running between actions
  frames: number; // how long the action has on screen
  target?: Vec; // in character space
  side: number; // hand nearest the target, -1 right or 1 left
  seat: number; // height of the surface under a sitting or lying character
  load: Vec; // size of what is carried
  partner?: { distance: number; scale: number }; // another character, facing this one
  leads: boolean; // the one who started a two-person action
};
type Play = (c: Context) => Partial<Body>;
export type Action = Meta & { play: Play };

export const GRIP: Body['grip'] = [0, 0, 0.194, 0.146, 0, 0];
export const blendFoot = (a: Foot, b: Foot, w: number): Foot => ({
  x: mix(a.x, b.x, w),
  y: mix(a.y, b.y, w),
  z: mix(a.z, b.z, w),
  pitch: mix(a.pitch, b.pitch, w),
  bend: mix(a.bend, b.bend, w),
  raise: mix(a.raise, b.raise, w),
  hinge: mix(a.hinge, b.hinge, w),
});
const both = (goal: (side: number) => ArmGoal): Body['arms'] => ({ right: goal(-1), left: goal(1) });
const one = (side: number, goal: ArmGoal): Body['arms'] => (side === 1 ? { left: goal } : { right: goal });
const foot = (x = 0, y = 0, z = 0, pitch = 0, bend = 0, raise = 0, hinge = 0): Foot => ({ x, y, z, pitch, bend, raise, hinge });
const feet = (goal: (side: number) => Foot): Pair<Foot> => [goal(-1), goal(1)];
export const towards = (v: Vec): [yaw: number, pitch: number] => [
  clamp(Math.atan2(v[0], Math.max(0.05, v[2])), -1.15, 1.15),
  clamp(-Math.atan2(v[1] - HIP - 1.2, Math.max(0.3, Math.hypot(v[0], v[2]))), -0.6, 0.6),
];
// Something small and irregular but repeatable.
const drift = (t: number, k = 1) => Math.sin(t * 1.3 * k) * 0.6 + Math.sin(t * 2.17 * k + 1) * 0.4;
// Where two hands meet, in one's own space. People of about one size meet at `level`.
// Otherwise they meet in front of the smaller one's chest, and the taller one bends.
function meeting({ partner }: Context, level: number, apart: number): Vec {
  const { distance, scale } = partner ?? { distance: apart, scale: 1 };
  const uneven = ramp(Math.max(scale, 1 / scale), 1.05, 1.35);
  return [0, mix(level * (0.5 + 0.5 * scale), 1.45 * Math.min(1, scale), uneven), distance / (1 + scale)];
}
const upper: Channel[] = ['torso', 'head', 'left arm', 'right arm'];
const legs: Channel[] = ['root', 'left leg', 'right leg'];
const whole: Channel[] = [...legs, ...upper, 'eyes', 'mouth'];

export const LOW = 0.3; // below this height a seat is as good as the floor
// Where to stand before sitting or lying: this far in front of the middle of the seat.
export const standOff = (action: string, seat: number) =>
  action === 'sit' || action === 'rock' ? (seat > LOW ? THIGH + 0.12 : 0.45) : seat > LOW ? 1.65 : seat > 0.05 ? 1.47 : 0;
const SHIN = 0.8; // longest the lower leg gets; on a higher seat the feet dangle
function seated(c: Context, down: number, out: number): Pick<Body, 'hip' | 'feet'> {
  const back = ramp(down, 0, 0.8);
  // On a chair the feet stay where they stood, right under the knees.
  const raise = 0.12 * down; // the thighs sink a little into the cushion
  const dangle = Math.max(0, HIP + (c.seat - HIP) * down + raise - DROP - ANKLE - SHIN) * ramp(down, 0.6, 1);
  const chair = foot(0, dangle, 0, 0, 1, raise, ramp(down, 0.35, 1));
  // On the floor, legs go straight out in front in the blocky style.
  const y = c.seat * down + HIP * (1 - down) + HALF * out;
  const floor = foot(0, y * out, (HIP - 0.02 - 0.45 * back) * out, (-Math.PI / 2) * out, 1 - out, HALF * out);
  // Someone growing on a chair passes from one to the other.
  const high = ramp(c.seat, LOW - 0.1, LOW);
  return {
    hip: [0, (c.seat - HIP) * down, mix(-0.45, -THIGH, high) * back],
    feet: feet(() => blendFoot(floor, chair, high)),
  };
}
const sit: Play = (c) => {
  const { f } = c;
  const down = keys(f, [[3, 0], [15, 1]]);
  const out = ramp(f, 12, 23);
  const settle = f > 15 ? 0.035 * Math.exp(-(f - 15) / 5) * Math.cos((f - 15) * 0.7) * ramp(f, 15, 17) : 0;
  const s = seated(c, down, out);
  const tip = bump(f, 1, 21);
  return {
    hip: [0, s.hip[1] - settle, s.hip[2]],
    feet: s.feet,
    torso: [0.52 * tip - 0.06 * ramp(f, 14, 26), 0, 0],
    head: [0.03 * Math.sin(c.clock * 2.1) - 0.24 * tip + 0.05, 0.05 * drift(c.clock), 0.03 * drift(c.clock, 0.8)],
    arms: both((d) => ({
      swing: mix(0.55 * bump(f, 2, 18) - 0.3 * tip, -0.62, ramp(f, 14, 25)),
      spread: d * mix(0.09 + 0.3 * tip, -0.3, ramp(f, 14, 25)),
    })),
  };
};
const SIT_IN = 26;
// How far a rocking chair has tipped, forward positive. The chair and whoever sits
// in it ask the same question, so they move as one.
export const rocking = (f: number, clock: number) => 0.13 * ramp(f, SIT_IN, SIT_IN + 34) * (Math.sin((clock * Math.PI * 2) / 2.9) - 0.25);
const lie: Play = (c) => {
  const { f } = c;
  const s = sit(c);
  const back = ramp(f, 22, 40);
  // On a bed the body also moves up from its foot end.
  const scoot = c.seat > 0.05 ? -0.77 * ramp(f, 20, 40) : -0.12 * back;
  const raise = HALF * back;
  const [x, y, z] = s.hip!;
  const breath = 0.008 * Math.sin(c.clock * 2) * back;
  // The legs come up onto the bed as the body goes back.
  const up = ramp(f, 21, 34);
  const ahead = foot(0, c.seat + HALF, z + scoot + HIP - 0.02, -Math.PI / 2, 0, HALF - raise);
  return {
    hip: [x, y + raise, z + scoot],
    feet: s.feet!.map((p) => blendFoot(p, ahead, up)) as Pair<Foot>,
    torso: [mix(s.torso![0], -Math.PI / 2 - breath, back), 0, 0],
    head: [mix(s.head![0], 0.12, back) + 0.3 * bump(f, 22, 40), s.head![1] * (1 - back), 0],
    arms: both((d) => ({
      swing: mix(-0.62, 0.02, back) * ramp(f, 14, 25) + 0.3 * bump(f, 2, 18),
      spread: d * mix(mix(0.09, -0.3, ramp(f, 14, 25)), 0.2, back),
    })),
  };
};
const LIE_IN = 42;

const table = {
  idle: {
    about: 'stands and breathes; ends the gesture before it',
    layer: 'upper', mode: 'hold', length: 30, key: 0, uses: [],
    play: () => ({}),
  },
  // The gaits come from gaits.ts; these add how the rest of the body moves.
  walk: {
    about: 'walks in from behind to where they stand',
    layer: 'body', mode: 'hold', length: 84, key: 84, uses: [...legs, ...upper],
    play: () => ({}),
  },
  run: {
    about: 'runs in from behind to where they stand',
    layer: 'body', mode: 'hold', length: 48, key: 48, uses: [...legs, ...upper],
    play: () => ({}),
  },
  sneak: {
    about: 'creeps in on tiptoe to where they stand',
    layer: 'body', mode: 'hold', length: 84, key: 84, uses: [...legs, ...upper],
    play: () => ({}),
  },
  treadmill: {
    about: 'walks on a treadmill',
    layer: 'body', mode: 'loop', length: 45, key: 13, uses: [...legs, ...upper],
    play: () => ({}),
  },
  jump: {
    about: 'crouches, jumps up and lands',
    layer: 'body', mode: 'once', length: 35, key: 27, uses: whole,
    play: ({ f, frames }) => {
      // Fits a short shot, as it always has.
      const k = f * (35 / Math.min(35, Math.max(8, frames - 1)));
      const u = clamp((k - 9) / 18);
      const air = 0.72 * 4 * u * (1 - u);
      const tuck = bump(k, 10, 25);
      const squat = keys(k, [[0, 0], [7, 1], [10, -0.1], [26, 0], [29, 0.8], [35, 0]]);
      return {
        air,
        hip: [0, -0.24 * squat, -0.07 * squat],
        torso: [0.4 * Math.max(0, squat) - 0.1 * tuck, 0, 0],
        head: [-0.3 * Math.max(0, squat) * bump(k, 0, 14) - 0.14 * tuck, 0, 0],
        gaze: [0, 0.6 * tuck],
        feet: feet((d) => foot(0, 0.13 * tuck, -0.12 * tuck * (d === 1 ? 1 : 0.4), 0.55 * tuck, Math.max(clamp(squat), tuck))),
        arms: both((d) => ({
          swing: keys(k, [[0, 0], [7, 0.8], [15, -0.5], [27, -0.35], [35, 0]]),
          spread: d * keys(k, [[0, 0.09], [6, 0.2], [17, 2.35], [21, 2.2], [32, 0.6], [35, 0.09]]),
        })),
      };
    },
  },
  dance: {
    about: 'dances on the spot, stepping side to side',
    layer: 'body', mode: 'loop', length: 60, key: 12, uses: whole, feeling: 'happy',
    play: ({ clock, f }) => {
      const beat = clock * 8;
      const p = Math.sin(beat);
      const side = rest(beat, 1.6);
      const grow = ramp(f, 0, 9);
      return {
        hip: [0.11 * side * grow, (-0.09 + 0.08 * Math.abs(p)) * grow, 0],
        torso: [0.05, 0.16 * p, -0.12 * side],
        head: [0.1 * Math.cos(2 * beat), 0.15 * p, 0.16 * side],
        // The free foot taps while the other carries the weight.
        feet: feet((d) => {
          const free = clamp(-d * side) ** 2;
          return foot(0, 0.13 * free, 0, 0.5 * free, 0.8);
        }),
        arms: both((d) => ({ swing: -0.55 - 0.2 * p * d, spread: d * (1.35 + d * 0.95 * p) })),
      };
    },
  },
  sit: {
    about: 'sits down and stays seated',
    layer: 'body', mode: 'hold', length: 30, key: 15, uses: whole, seat: true, target: 'optional', posture: 'sit',
    play: sit,
  },
  rock: {
    about: 'sits in a rocking chair and rocks gently; combine with knit',
    layer: 'body', mode: 'hold', length: 60, key: 15, uses: whole, seat: true, target: 'optional', posture: 'sit',
    play: (c) => {
      const s = sit(c);
      const tip = rocking(c.f, c.clock);
      const [x, y, z] = s.hip!;
      // The seat swings around the floor under it; the feet stay down.
      return {
        ...s,
        hip: [x, y + c.seat * (Math.cos(tip) - 1), z + c.seat * Math.sin(tip)],
        torso: [s.torso![0] + tip, 0, 0],
        head: [s.head![0] - 0.7 * tip, s.head![1], s.head![2]],
      };
    },
  },
  stand: {
    about: 'gets up from sitting, kneeling or lying',
    layer: 'body', mode: 'once', length: 38, key: 20, uses: whole,
    play: ({ f }) => ({ hip: [0, -0.05 * bump(f, 0, 8) + 0.02 * bump(f, 8, 22), 0], feet: feet(() => foot()) }),
  },
  kneel: {
    about: 'goes down on one knee',
    layer: 'body', mode: 'hold', length: 28, key: 16, uses: whole, posture: 'kneel',
    play: ({ f, clock }) => {
      const down = ramp(f, 5, 17);
      const step = ramp(f, 0, 9),
        slide = ramp(f, 6, 16);
      const settle = 0.03 * bump(f, 15, 23);
      return {
        hip: [0, -0.475 * down - settle, 0],
        torso: [0.24 * bump(f, 3, 22) + 0.05 * ramp(f, 10, 20), 0, 0],
        head: [0.1 * bump(f, 3, 22) + 0.02 * Math.sin(clock * 2), 0.04 * drift(clock), 0],
        feet: [
          foot(0, 0.1 * bump(f, 6, 16) + 0.045 * down, -0.44 * slide, 1.25 * slide, 1),
          foot(0, 0.12 * bump(f, 0, 9), 0.4 * step, 0, 1),
        ],
        arms: {
          left: { swing: -0.72 * down, spread: 0.09 - 0.25 * down },
          right: { swing: 0.12 * down, spread: -0.16 },
        },
      };
    },
  },
  lie: {
    about: 'lies down on their back',
    layer: 'body', mode: 'hold', length: 46, key: 38, uses: whole, seat: true, target: 'optional', posture: 'lie',
    play: lie,
  },
  sleep: {
    about: 'lies down and sleeps',
    layer: 'body', mode: 'hold', length: 58, key: 38, uses: whole, seat: true, target: 'optional', posture: 'lie',
    play: (c) => {
      const s = lie(c);
      const deep = ramp(c.f, 40, 56);
      const breath = Math.sin(c.clock * 1.9);
      return {
        ...s,
        torso: [s.torso![0] - 0.02 * deep * breath, 0, 0],
        head: [s.head![0] + 0.03 * breath * deep, s.head![1] + 0.42 * deep, 0.08 * deep],
        face: [0.12 * deep * (0.5 + 0.5 * breath), ramp(c.f, 28, 36), 0],
        // One hand on the belly rises and falls with it.
        arms: {
          ...s.arms,
          ...(deep > 0 ? { right: { swing: mix(0.02, -0.62, deep) - 0.03 * breath * deep, spread: mix(-0.2, 0.5, deep) } } : {}),
        },
      };
    },
  },
  fall: {
    about: 'slips and falls flat on their back',
    layer: 'body', mode: 'hold', length: 40, key: 16, uses: whole, posture: 'lie', feeling: 'surprised',
    play: ({ f, clock }) => {
      const drop = clamp((f - 5) / 11) ** 2; // gravity
      const bounce = 0.13 * bump(f, 16, 24) + 0.03 * bump(f, 24, 29);
      const back = keys(f, [[2, 0], [6, 0.12], [17, 1]]);
      const kick = keys(f, [[1, 0], [15, 2.3], [20, 2.2], [28, 1.42], [32, 1.62], [36, Math.PI / 2]]);
      const flail = keys(f, [[0, 0], [11, 2.4], [16, 2.2], [22, 1.35], [27, 1.5], [32, 1.4]]);
      const hip: Vec = [0, -HIP * drop + HALF * ramp(f, 12, 17) + bounce, -0.12 * back];
      const top = HIP + hip[1];
      return {
        hip,
        torso: [(-Math.PI / 2) * back - 0.1 * bump(f, 16, 25), 0, 0.12 * bump(f, 3, 15)],
        head: [keys(f, [[0, 0], [8, 0.55], [15, 0.6], [18, -0.15], [23, 0.25], [30, 0.06]]), 0.1 * drift(clock) * ramp(f, 30, 45), 0],
        gaze: [0, 0],
        face: [0.9 * ramp(f, 2, 6) * (1 - ramp(f, 26, 40)), bump(f, 15, 24), ramp(f, 1, 5) * (1 - 0.7 * ramp(f, 30, 44))],
        // The first foot shoots out and the other follows.
        feet: feet((d) => {
          const a = d === 1 ? kick : keys(f - 3, [[1, 0], [14, 2.05], [19, 2], [26, 1.42], [30, 1.64], [35, Math.PI / 2]]);
          return foot(0, Math.max(0, top - (HIP - 0.02) * Math.cos(a)), hip[2] + (HIP - 0.02) * Math.sin(a), -a, 0.4 * bump(f, 3, 26));
        }),
        arms: both((d) => ({
          swing: 0.75 * bump(f, 1, 13) * Math.sin(f * 0.8 + d) - 0.5 * bump(f, 9, 22),
          spread: d * (0.09 + flail),
        })),
      };
    },
  },

  wave: {
    about: 'raises one hand and waves',
    layer: 'upper', mode: 'loop', length: 45, key: 14, uses: ['torso', 'head', 'left arm'], feeling: 'happy',
    play: ({ f, t }) => {
      const up = spring(f - 3, 1.8, 0.62);
      return {
        torso: [0, 0, 0.05 * up],
        head: [-0.05 * up, 0.08 * up, -0.1 * up],
        arms: one(1, {
          swing: -0.16 * up,
          spread: 0.09 - 0.25 * bump(f, 0, 7) + 2.68 * up + 0.3 * Math.sin(t * 11) * ramp(f, 8, 16),
          shift: [0, 0.07 * up, 0],
        }),
      };
    },
  },
  look: {
    about: 'looks around, one way and then the other',
    layer: 'head', mode: 'loop', length: 60, key: 12, uses: ['eyes', 'head', 'torso'], target: 'optional',
    play: ({ f, t, target }) => {
      const on = ramp(f, 0, 8);
      if (target) {
        const [yaw, pitch] = towards(target);
        const go = spring(f - 3, 2.4, 0.8);
        return { gaze: [clamp(1.4 * yaw, -1, 1) * on, 0], torso: [0, 0.22 * yaw * spring(f - 6, 2, 0.9), 0], head: [pitch * go, 0.8 * yaw * go, 0.03 * go] };
      }
      // Eyes first, then the head, then the shoulders.
      const at = (late: number) => on * rest((t - late) * 2.4, 2.4);
      return { gaze: [at(-0.12), 0], head: [-0.03 * on, 0.7 * at(0), 0.07 * at(0.05)], torso: [0, 0.13 * at(0.12), 0] };
    },
  },
  nod: {
    about: 'nods yes',
    layer: 'head', mode: 'once', length: 34, key: 8, uses: ['head'],
    play: ({ f }) => ({ head: [-0.08 * bump(f, 0, 6) + 0.46 * Math.sin((f - 3) * 0.62) * ramp(f, 3, 7) * (1 - ramp(f, 18, 32)) + 0.1 * bump(f, 2, 32), 0, 0] }),
  },
  shake: {
    about: 'shakes their head no',
    layer: 'head', mode: 'once', length: 38, key: 8, uses: ['head', 'torso'],
    play: ({ f }) => {
      const s = Math.sin(f * 0.58) * ramp(f, 0, 5) * (1 - ramp(f, 22, 36));
      return { head: [0.07 * bump(f, 0, 38), 0.68 * s, 0.03 * s], torso: [0, -0.05 * s, 0] };
    },
  },
  talk: {
    about: 'explains with small hand gestures',
    layer: 'upper', mode: 'loop', length: 60, key: 12, uses: upper,
    play: ({ f, t }) => {
      const beat = (d: number) => 0.5 + 0.5 * rest(t * 3.4 + (d === 1 ? 0 : Math.PI), 2);
      return {
        torso: [0.03, 0.06 * drift(t, 1.6), 0],
        head: [0.06 * Math.sin(t * 6.2), 0.09 * drift(t, 1.2), 0.05 * drift(t, 0.9)],
        arms: both((d) => ({
          swing: (-0.25 - 0.75 * beat(d)) * ramp(f, 0, 10),
          spread: d * (0.12 + 0.5 * beat(d) * ramp(f, 0, 10)),
        })),
      };
    },
  },
  point: {
    about: 'points at someone or something',
    layer: 'upper', mode: 'hold', length: 40, key: 12, uses: ['eyes', ...upper], target: 'optional',
    play: ({ f, t, target, side }) => {
      const out = spring(f - 5, 2.5, 0.55),
        wind = bump(f, 0, 10);
      if (!target)
        return {
          torso: [0, side * (0.14 * out - 0.1 * wind), 0],
          head: [-0.09 * out, side * 0.5 * out, 0],
          gaze: [side * 0.6 * out, 0],
          arms: one(side, { swing: -0.4 * out, spread: side * (0.09 + 1.47 * out - 0.3 * wind), shift: [side * (0.09 * out - 0.07 * wind), 0.02 * out, 0] }),
        };
      const [yaw, pitch] = towards(target);
      const from: Vec = [side * 0.72, HIP + 0.75, 0];
      const v = target.map((n, i) => n - from[i]);
      const far = Math.max(0.01, Math.hypot(...v));
      const long = Math.min(far, 0.5 + 0.38 * out + 0.01 * Math.sin(t * 3)); // a real target may be close
      const aim = from.map((n, i) => n + (v[i] / far) * long) as Vec;
      const w = ramp(f, 0, 10);
      return {
        torso: [0.03 * out, 0.3 * yaw * out, 0],
        head: [pitch * out, 0.6 * yaw * out, 0],
        gaze: [clamp(yaw, -1, 1) * out, 0],
        arms: one(side, { to: [aim[0], aim[1] - 0.5 * (1 - w), aim[2]] }),
      };
    },
  },
  wish: {
    about: 'clasps hands on the chest and wishes with closed eyes',
    layer: 'upper', mode: 'hold', length: 45, key: 14, uses: [...upper, 'eyes'],
    play: ({ f, t }) => {
      const up = spring(f - 2, 1.9, 0.75);
      return {
        torso: [-0.05 * up, 0, 0.035 * Math.sin(t * 2.2) * up],
        head: [0.2 * up, 0, 0.07 * Math.sin(t * 2.2) * up],
        face: [0, up, 0],
        arms: both((d) => ({ at: [d * mix(0.6, 0.23, up), mix(0.3, 0.55, up), mix(0.4, 0.5, up)] })),
      };
    },
  },
  react: {
    about: 'jolts back in surprise with arms flung out',
    layer: 'upper', mode: 'hold', length: 40, key: 6, uses: [...whole], feeling: 'surprised',
    play: ({ f, clock }) => {
      const go = spring(f - 2, 2.5, 0.5);
      const dip = bump(f, 0, 5);
      const hop = bump(f, 3, 12);
      return {
        hip: [0, 0.07 * hop - 0.04 * dip, -0.05 * go],
        air: 0.05 * hop,
        torso: [-0.15 * go + 0.1 * dip, 0, 0],
        head: [-0.12 * go + 0.12 * dip, 0, 0.012 * Math.sin(clock * 21) * go],
        face: [0.5 * go, 0, ramp(f, 1, 5)],
        arms: both((d) => ({
          swing: -0.55 * go,
          spread: d * (0.09 + 1.62 * go - 0.15 * dip + 0.03 * Math.sin(clock * 3)),
          shift: [0, 0.07 * go, 0],
        })),
      };
    },
  },
  type: {
    about: 'types on a keyboard or laptop; combine with sit',
    layer: 'upper', mode: 'loop', length: 60, key: 12, uses: [...upper, 'eyes'], target: 'optional',
    play: ({ f, t, target, seat }) => {
      const busy = ramp(f, 8, 12) * (0.35 + 0.65 * ramp(Math.sin(t * 1.7 + 1), -0.7, -0.3)); // short pauses to think
      const tap = (d: number) => busy * Math.max(0, Math.sin(t * 17 + (d === 1 ? 0 : 2.6)));
      const go = ramp(f, 0, 9);
      // On a high desk the hands come from below, not from under the chin.
      const high = target ? ramp(target[1] - (seat || HIP), 0.35, 0.55) : 0;
      return {
        torso: [(0.1 - 0.13 * high) * go, 0, 0],
        head: [(0.12 + 0.03 * Math.sin(t * 5) * busy) * go, 0.1 * rest(t * 1.4, 1.5) * go, 0],
        gaze: [0.5 * rest(t * 1.4, 1.5), -0.5 * go],
        arms: both((d) => {
          const [x, y, z] = [d * (0.27 + 0.03 * Math.sin(t * 5.3 + d)), 0.075 * tap(d), 0.02 * Math.sin(t * 7 + 2 * d)];
          return target
            ? { to: [target[0] + x, target[1] + 0.14 - 0.12 * high + y, target[2] - 0.05 + z] }
            : { at: [x, 0.4 + 1.3 * y, 0.62 + z] };
        }),
      };
    },
  },
  phone: {
    about: 'looks at a phone in the right hand',
    layer: 'upper', needs: 'object', mode: 'loop', length: 60, key: 14, uses: [...upper, 'eyes', 'object'], object: 'held',
    play: ({ f, t }) => {
      const up = spring(f - 2, 2, 0.75);
      const swipe = bump((f + 20) % 44, 0, 9) * ramp(f, 18, 24);
      return {
        torso: [0.05 * up, 0, 0],
        head: [0.13 * up, -0.14 * up, 0.04 * up],
        gaze: [-0.3 * up, -0.9 * up],
        arms: {
          right: { at: [mix(-0.65, -0.26, up), mix(0.15, 0.26, up) + 0.012 * Math.sin(t * 2), mix(0.3, 0.6, up)] },
          left: { at: [mix(0.65, 0.42, up), mix(0.1, 0.22, up) + 0.07 * swipe, mix(0.25, 0.6, up) + 0.06 * swipe] },
        },
        // At the chest and tilted back, so the face shows over it.
        grip: [0, 0.06, 0.12, 0.1, 0.8, Math.PI],
      };
    },
  },
  read: {
    about: 'reads a note or a book held in both hands',
    layer: 'upper', needs: 'object', mode: 'loop', length: 75, key: 14, uses: [...upper, 'eyes', 'object'], object: 'both-hands',
    play: ({ f, t, load }) => {
      const up = spring(f - 2, 1.9, 0.75);
      const line = rest(t * 2.6, 1.1);
      const wide = clamp(load[0] / 2 + 0.17, 0.27, 0.6);
      const tall = ramp(load[1], 0.6, 1); // a large page is held lower and flatter
      return {
        torso: [0.04 * up, 0, 0],
        head: [0.13 * up, 0.1 * line * up, 0],
        gaze: [0.7 * line, -0.9 * up],
        arms: both((d) => ({ at: [d * mix(0.66, wide, up), mix(0.15, 0.24 - 0.14 * tall, up) + 0.01 * Math.sin(t * 1.8), mix(0.3, 0.62, up)] })),
        grip: [1, 0, 0.1, 0.06, 0.85 + 0.3 * tall, Math.PI],
      };
    },
  },
  knit: {
    about: 'knits with two needles; combine with sit or rock',
    layer: 'upper', needs: 'object', mode: 'loop', length: 75, key: 14, uses: [...upper, 'eyes', 'object'], object: 'both-hands',
    play: ({ f, t }) => {
      const up = ramp(f, 0, 14);
      const stitch = t * 7.5; // each hand dips and circles in turn, with a short tug now and then
      const tug = rest(t * 0.55, 1) * 0.02;
      return {
        torso: [0.05 * up, 0, 0.012 * Math.sin(stitch / 2) * up],
        head: [(0.11 + 0.015 * Math.sin(stitch)) * up, 0.05 * Math.sin(t * 0.9) * up, 0],
        gaze: [0.2 * Math.sin(t * 0.9), -0.9 * up],
        arms: both((d) => ({
          at: [
            d * (mix(0.6, 0.27, up) + 0.02 * Math.sin(stitch + d) + (d === 1 ? tug : 0)),
            mix(0.25, 0.44, up) + 0.028 * Math.sin(stitch + (d === 1 ? 0 : Math.PI)),
            mix(0.35, 0.6, up) + 0.018 * Math.cos(stitch + (d === 1 ? 0 : Math.PI)),
          ],
        })),
        grip: [1, 0, 0.03, 0.12, 0, 0],
      };
    },
  },
  drink: {
    about: 'lifts a cup to the mouth and drinks',
    layer: 'upper', needs: 'object', mode: 'once', length: 76, key: 24, uses: [...upper, 'eyes', 'object'], object: 'held',
    play: ({ f, t, load }) => {
      const up = keys(f, [[2, 0], [18, 1], [54, 1], [72, 0]]);
      const tip = keys(f, [[16, 0], [28, 1], [47, 1], [57, 0]]);
      // The rim of the cup meets the mouth, and the hand goes wherever that puts it.
      const tall = clamp(load[1], 0.1, 0.5);
      const gulp = tip * Math.max(0, Math.sin(t * 11));
      const hand: Vec = [mix(-0.55, -0.27, up), mix(0.35, MOUTH[1] - tall * 0.55, up) + 0.09 * tip, mix(0.5, 0.5, up)];
      return {
        torso: [-0.07 * tip, 0, 0],
        head: [-0.2 * tip - 0.02 * gulp + 0.06 * bump(f, 8, 22), -0.05 * up, 0],
        face: [0, tip, 0],
        arms: one(-1, { at: hand }),
        grip: [0, 0.27 * up, mix(0.05, -tall * 0.35, up), mix(0.1, 0.02, up), -0.95 * tip, 0],
      };
    },
  },
  eat: {
    about: 'takes bites of food in the right hand and chews',
    layer: 'upper', needs: 'object', mode: 'loop', length: 80, key: 14, uses: [...upper, 'mouth', 'object'], object: 'held',
    play: ({ f, t, load }) => {
      const k = f % 80;
      const up = keys(k, [[2, 0], [13, 1], [19, 1], [32, 0], [80, 0]]);
      const chew = ramp(k, 18, 24) * (1 - ramp(k, 68, 78));
      const tall = clamp(load[1], 0.05, 0.4);
      return {
        torso: [0.1 * up, 0, 0],
        head: [0.12 * up + 0.05 * Math.sin(t * 13) * chew, 0.06 * drift(t) * chew, 0.05 * chew * Math.sin(t * 6.5)],
        face: [0.75 * bump(k, 5, 19) + 0.3 * chew * Math.max(0, Math.sin(t * 13)), 0, 0],
        arms: one(-1, { at: [mix(-0.5, -0.24, up), mix(0.45, MOUTH[1] - 0.12, up), mix(0.55, 0.56, up)] }),
        grip: [0, 0.22 * up, mix(0.1, 0.1 - tall / 2, up), mix(0.1, -0.05, up), -0.35 * up, 0],
      };
    },
  },
  laugh: {
    about: 'laughs hard, holding the belly',
    layer: 'upper', mode: 'loop', length: 60, key: 8, uses: [...whole], feeling: 'happy',
    play: ({ f, t }) => {
      const on = spring(f - 2, 2, 0.7);
      const ha = Math.abs(Math.sin(t * 11)) * ramp(f, 5, 10); // about four a second
      const rock = Math.sin(t * 2.6);
      return {
        hip: [0, -0.04 * on - 0.02 * ha, -0.04 * on],
        torso: [(-0.1 + 0.14 * rock) * on - 0.05 * ha, 0, 0.04 * Math.sin(t * 1.9) * on],
        head: [(-0.26 + 0.1 * rock) * on + 0.07 * ha, 0, 0.09 * Math.sin(t * 1.9) * on],
        face: [on * (0.55 + 0.45 * ha), ramp(f, 3, 7), 0],
        arms: both((d) => ({ at: [d * mix(0.6, 0.27, on), mix(0.2, 0.3, on) + 0.03 * ha, mix(0.3, 0.44, on)] })),
      };
    },
  },
  cry: {
    about: 'hunches over and sobs, wiping the eyes',
    layer: 'upper', mode: 'loop', length: 60, key: 14, uses: [...whole], feeling: 'sad',
    play: ({ f, t }) => {
      const on = ramp(f, 0, 16);
      const sob = Math.max(0, Math.sin(t * 9)) ** 2 * (0.55 + 0.45 * Math.sin(t * 1.9)) * ramp(f, 12, 20);
      return {
        hip: [0, -0.05 * on, 0],
        torso: [0.24 * on - 0.06 * sob, 0, 0.02 * Math.sin(t * 1.5) * on],
        head: [0.24 * on - 0.07 * sob, 0.05 * Math.sin(t * 2.2) * on, 0],
        face: [0.3 * sob, on, 0],
        // One hand wipes a cheek and the other holds the chest, so the face still shows.
        arms: {
          left: { at: [mix(0.6, 0.52, on) + 0.04 * Math.sin(t * 5) * on, mix(0.2, 0.84, on) + 0.03 * sob, mix(0.3, 0.44, on)] },
          right: { at: [mix(-0.6, -0.12, on), mix(0.2, 0.42, on) + 0.03 * sob, mix(0.3, 0.42, on)] },
        },
      };
    },
  },
  facepalm: {
    about: 'slaps a hand over the face',
    layer: 'upper', mode: 'hold', length: 55, key: 13, uses: [...upper, 'eyes'],
    play: ({ f, t }) => {
      const up = keys(f, [[0, 0], [7, 0.45], [13, 1]]);
      const hit = bump(f, 12, 22);
      const no = 0.09 * Math.sin((f - 26) * 0.16) * ramp(f, 26, 34) * (1 - ramp(f, 80, 100));
      const sag = ramp(f, 16, 34);
      return {
        torso: [0.1 * sag - 0.05 * bump(f, 0, 12), no * 0.4, 0],
        head: [-0.16 * bump(f, 0, 13) + 0.16 * hit + 0.22 * sag, no, 0.04 * sag],
        face: [0, ramp(f, 9, 13), 0],
        arms: one(1, { at: [mix(0.68, 0.08, up), mix(0, 1.17, up) - 0.05 * sag, mix(0.1, 0.54, up) + 0.22 * bump(f, 2, 13) + 0.05 * sag + 0.006 * Math.sin(t * 2)] }),
      };
    },
  },
  shrug: {
    about: 'shrugs, palms up: no idea',
    layer: 'upper', mode: 'once', length: 48, key: 10, uses: upper,
    play: ({ f }) => {
      const up = spring(f - 3, 2.6, 0.6) * (1 - ramp(f, 30, 44));
      const dip = bump(f, 0, 7);
      return {
        torso: [-0.03 * up + 0.03 * dip, 0, 0],
        head: [0.1 * up, 0, 0.2 * up],
        gaze: [0.3 * up, 0.5 * up],
        arms: both((d) => ({
          swing: -0.72 * up + 0.05 * dip,
          spread: d * (0.09 + 0.72 * up),
          shift: [-d * 0.02 * up, 0.15 * up - 0.03 * dip, 0],
        })),
      };
    },
  },
  clap: {
    about: 'claps both hands',
    layer: 'upper', mode: 'loop', length: 54, key: 12, uses: upper, feeling: 'happy',
    play: ({ f, t }) => {
      const on = ramp(f, 0, 8);
      // Hands meet every nine frames, quickly in and slower out.
      const k = (((f - 12) % 9) + 9) % 9;
      const gap = 0.36 * (f < 8 ? 1 : k < 6 ? ramp(k, 0, 6) : 1 - ((k - 6) / 3) ** 2);
      return {
        hip: [0, -0.015 * gap, 0],
        torso: [0.02, 0, 0.03 * Math.sin(t * 4)],
        head: [-0.03 + 0.1 * (0.36 - gap), 0, 0.05 * Math.sin(t * 4)],
        arms: both((d) => ({ at: [d * mix(0.7, 0.225 + gap, on), mix(0.15, 0.62, on) - 0.12 * gap, mix(0.25, 0.6, on)] })),
      };
    },
  },
  celebrate: {
    about: 'throws both arms up and hops with joy',
    layer: 'upper', mode: 'loop', length: 60, key: 10, uses: whole, feeling: 'happy',
    play: ({ f, t, frames }) => {
      const up = spring(f - 5, 2.5, 0.6),
        dip = bump(f, 0, 9);
      const k = (f + 6) % 18,
        lands = f + 15 - k < frames, // no hop that the end would cut off in the air
        hop = f > 5 && lands ? clamp((k - 4) / 11) : 0; // four frames to push off, eleven in the air
      const air = 0.24 * 4 * hop * (1 - hop);
      const press = f > 5 && lands ? bump(k, 14, 22) + bump(k, -4, 4.5) : 0;
      return {
        air,
        hip: [0, -0.1 * dip - 0.09 * press, 0],
        torso: [-0.07 * up + 0.12 * dip, 0, 0.05 * Math.sin(t * 5)],
        head: [-0.16 * up + 0.12 * dip, 0, 0.08 * Math.sin(t * 5)],
        face: [0.75 * up, ramp(Math.sin(t * 2.4), -0.2, 0.2), 0],
        feet: feet(() => foot(0, 0, 0, 0.5 * Math.min(1, 5 * air), 1)),
        arms: both((d) => ({
          swing: 0.5 * dip - 0.12 * up,
          spread: d * (0.09 + 2.45 * up + 0.2 * Math.sin(t * 10.5) * up),
          shift: [0, 0.09 * up, 0],
        })),
      };
    },
  },
  think: {
    about: 'thinks, hand on the chin, looking up',
    layer: 'upper', mode: 'hold', length: 60, key: 14, uses: [...upper, 'eyes'],
    play: ({ f, t }) => {
      const up = spring(f - 2, 1.8, 0.8);
      const tap = 0.025 * Math.max(0, Math.sin(t * 6)) * ramp(Math.sin(t * 1.3), 0, 0.5);
      return {
        torso: [-0.03 * up, 0.08 * up, 0],
        head: [-0.1 * up, (0.16 + 0.1 * rest(t * 0.9)) * up, -0.13 * up],
        gaze: [(0.5 + 0.4 * rest(t * 0.9)) * up, 0.9 * up],
        arms: {
          left: { at: [mix(0.65, 0.22, up), mix(0.15, 0.64, up) + tap, mix(0.25, 0.5, up)] },
          right: { at: [mix(-0.65, 0.02, up), mix(0.1, 0.34, up), mix(0.25, 0.5, up)] },
        },
      };
    },
  },
  shiver: {
    about: 'hugs themselves and trembles with fear or cold',
    layer: 'upper', mode: 'loop', length: 60, key: 12, uses: whole, feeling: 'scared',
    play: ({ f, t }) => {
      const on = ramp(f, 0, 11);
      const burst = on * (0.6 + 0.4 * Math.sin(t * 3.1));
      const s = Math.sin(f * 2.3) * burst,
        q = Math.sin(f * 1.9 + 1) * burst;
      return {
        hip: [0.008 * s, -0.09 * on, -0.03 * on],
        torso: [0.17 * on + 0.01 * q, 0.02 * s, 0.012 * q],
        head: [0.06 * on, 0.045 * s + 0.16 * rest(t * 1.8, 3) * on, 0.02 * q],
        gaze: [rest(t * 1.8, 3), 0],
        face: [0.25 * on, 0, 0.45 * on],
        feet: feet(() => foot(0, 0, 0, 0, 1)),
        arms: {
          right: { at: [mix(-0.65, 0.2, on) + 0.012 * s, mix(0.1, 0.62, on), mix(0.25, 0.44, on)] },
          left: { at: [mix(0.65, -0.18, on) + 0.012 * s, mix(0.1, 0.42, on), mix(0.25, 0.62, on)] },
        },
      };
    },
  },
  gasp: {
    about: 'gasps with both hands under the chin',
    layer: 'upper', mode: 'hold', length: 45, key: 8, uses: whole, feeling: 'surprised',
    play: ({ f, clock }) => {
      const go = spring(f - 1, 2.8, 0.62);
      return {
        hip: [0, 0.03 * bump(f, 2, 12), -0.05 * go],
        torso: [-0.13 * go, 0, 0],
        head: [-0.05 * go, 0, 0.01 * Math.sin(clock * 19) * go],
        face: [0.6 * go, 0, ramp(f, 0, 5)],
        arms: both((d) => ({ at: [d * mix(0.62, 0.34, go), mix(0.3, 0.6, go), mix(0.5, 0.52, go)] })),
      };
    },
  },
  reach: {
    about: 'reaches out to touch or press something, bending down for it',
    layer: 'upper', mode: 'hold', length: 40, key: 14, uses: [...upper, ...legs, 'eyes'], target: 'optional',
    play: ({ f, target, side }) => {
      const go = keys(f, [[3, 0], [14, 1]]);
      const wind = bump(f, 0, 9);
      const goal: Vec = target ?? [side * 0.35, HIP + 0.75, 1.05];
      // Towards what is too far away the arm goes out; the body does not fold down to get there.
      const near = Math.min(1, 1.3 / Math.max(1e-6, Math.hypot(goal[0], goal[2])));
      const to: Vec = [goal[0] * near, goal[1], goal[2] * near];
      const [yaw, pitch] = towards(to);
      // Bend at the waist, and crouch as well for something near the floor.
      const crouch = 0.56 * clamp(0.9 - to[1], 0, 0.8);
      const back = -0.15 * clamp(to[2]) * clamp(1.2 - to[1]);
      // Only what lies low is worth a deep bend. At a counter the arm does the reaching,
      // or the face would end up on it.
      const bend = Math.min(lean(to, side, [0, HIP - crouch, back]), mix(0.95, 0.42, clamp((to[1] - 0.5) / 0.6, 0, 1)));
      return {
        hip: [0, -crouch * go, back * go],
        feet: feet(() => foot(0, 0, 0, 0, 1)),
        torso: [bend * go - 0.06 * wind, 0, 0],
        head: [clamp(pitch - bend * 0.6, -0.6, 0.5) * go, 0.7 * yaw * go, 0],
        gaze: [clamp(yaw, -1, 1), 0],
        arms: one(side, { to: [mix(side * 0.72, to[0], go), mix(1.05, to[1], go) + 0.12 * bump(f, 3, 14), mix(0.12, to[2], go) - 0.1 * wind] }),
      };
    },
  },
  push: {
    about: 'leans in and pushes something heavy; combine with a move',
    layer: 'upper', mode: 'loop', length: 60, key: 12, uses: whole, target: 'optional',
    play: ({ f, t, target }) => {
      const on = ramp(f, 0, 12);
      const heave = Math.sin(t * 5) * ramp(f, 12, 20);
      const at: Vec = target ?? [0, 1.4, 1.12];
      return {
        hip: [0, -0.14 * on, (0.2 + 0.03 * heave) * on],
        torso: [(0.52 + 0.04 * heave) * on, 0, 0.03 * Math.sin(t * 2.5) * on],
        head: [(-0.12 + 0.08 * heave) * on, 0, 0],
        face: [0, 0.4 * on, 0],
        feet: [foot(0, 0.1 * bump(f, 2, 12), -0.68 * ramp(f, 2, 12), 0, 0.6), foot(0, 0, 0, 0, 1)],
        arms: both((d) => ({ to: [at[0] + d * 0.46, mix(1.1, at[1], on), mix(0.3, at[2], on)] })),
      };
    },
  },
  pull: {
    about: 'leans back and pulls something heavy',
    layer: 'upper', mode: 'loop', length: 60, key: 14, uses: whole, target: 'optional',
    play: ({ f, t, target }) => {
      const on = ramp(f, 2, 14);
      const heave = (0.5 + 0.5 * rest(t * 4.4, 1.4)) * ramp(f, 12, 20);
      const at: Vec = target ?? [0, 1.25, 0.72];
      return {
        hip: [0, (-0.13 - 0.03 * heave) * on, (-0.22 - 0.1 * heave) * on],
        torso: [(-0.24 - 0.16 * heave) * on, 0, 0],
        head: [(-0.05 - 0.12 * heave) * on, 0, 0.06 * heave],
        face: [0.15 * heave, 0.7 * heave, 0],
        feet: [foot(0, 0, 0, 0, 1), foot(0, 0.1 * bump(f, 2, 12), 0.38 * ramp(f, 2, 12), 0, 1)],
        arms: both((d) => ({ to: [at[0] + d * 0.24, mix(1.05, at[1], on), mix(0.35, at[2] - 0.1 * heave, on)] })),
      };
    },
  },
  throw: {
    about: 'throws what they hold to someone, or to a point',
    layer: 'upper', needs: 'object', mode: 'once', length: 50, key: 19, uses: [...whole, 'object'], object: 'held', target: 'optional',
    play: ({ f, target }) => {
      const yaw = target ? towards(target)[0] : 0;
      const wind = keys(f, [[0, 0], [14, 1], [21, -0.7], [30, -0.45], [48, 0]]);
      return {
        hip: [0, -0.06 * bump(f, 4, 34), keys(f, [[0, 0], [12, -0.1], [21, 0.16], [30, 0.16], [48, 0]])],
        torso: [keys(f, [[0, 0], [13, -0.16], [22, 0.34], [30, 0.24], [48, 0]]), yaw * 0.5 * bump(f, 0, 50) - 0.62 * wind, 0],
        head: [keys(f, [[0, 0], [14, 0.05], [23, -0.22], [48, 0]]), 0.5 * wind + yaw * 0.5 * bump(f, 0, 50), 0],
        gaze: [clamp(yaw, -1, 1), 0],
        // Step into it with the left foot, then bring it back.
        feet: [
          foot(0, 0, 0, keys(f, [[14, 0], [22, 0.7], [30, 0.6], [42, 0]]), 1),
          foot(0, 0.17 * bump(f, 7, 19) + 0.07 * bump(f, 34, 48), 0.36 * (ramp(f, 8, 18) - ramp(f, 35, 47)), 0, 1),
        ],
        arms: {
          right: {
            swing: keys(f, [[0, 0], [13, -3.45], [15, -3.5], [19, -1.95], [24, -0.45], [30, -0.35], [48, 0]]),
            spread: keys(f, [[0, -0.09], [13, -0.45], [19, -0.1], [25, 0.25], [48, -0.09]]),
          },
          left: { swing: keys(f, [[0, 0], [13, -1.35], [22, 0.45], [32, 0.3], [48, 0]]), spread: 0.09 + 0.25 * bump(f, 0, 48) },
        },
        grip: [0, 0, -0.06, 0.16, 0, 0],
      };
    },
  },
  catch: {
    about: 'catches something in both hands',
    layer: 'upper', mode: 'once', length: 48, key: 14, uses: [...whole, 'object'], object: 'both-hands',
    play: ({ f, load }) => {
      const up = keys(f, [[2, 0], [11, 1], [34, 1], [47, 0]]);
      const give = spring(f - 14, 2.2, 0.55) * ramp(f, 14, 17);
      const wide = clamp(load[0] / 2 + 0.2, 0.26, 0.6);
      return {
        hip: [0, -0.07 * up - 0.05 * bump(f, 13, 26), -0.1 * give * up],
        torso: [(0.1 - 0.16 * give) * up, 0, 0],
        head: [(-0.12 + 0.3 * give) * up, 0, 0],
        gaze: [0, mix(0.6, -0.5, give) * up],
        feet: feet(() => foot(0, 0, 0, 0, 1)),
        arms: both((d) => ({ at: [d * mix(0.7, mix(wide + 0.16, wide, ramp(f, 12, 14)), up), mix(0.15, 0.72 - 0.2 * give, up), mix(0.2, 0.86 - 0.26 * give, up)] })),
        grip: [1, 0, -0.1, 0.04, 0, 0],
      };
    },
  },
  carry: {
    about: 'carries something with both hands; combine with a move',
    layer: 'upper', needs: 'object', mode: 'hold', length: 30, key: 10, uses: ['torso', 'left arm', 'right arm', 'object'], object: 'both-hands',
    play: ({ f, load }) => {
      const up = spring(f - 1, 2.2, 0.75);
      const wide = clamp(load[0] / 2 + 0.22, 0.26, 0.72);
      const deep = clamp(load[2] / 2 + 0.36, 0.5, 0.78);
      return {
        torso: [-0.1 * up, 0, 0],
        head: [0.08 * up, 0, 0],
        arms: both((d) => ({ at: [d * mix(0.7, wide, up), mix(0.1, 0.38, up), mix(0.25, deep, up)] })),
        grip: [1, 0, -Math.min(0.2, load[1] / 2), 0.02, 0, 0],
      };
    },
  },
  hug: {
    about: 'hugs another character',
    layer: 'upper', needs: 'character', mode: 'hold', length: 60, key: 20, uses: whole, target: 'partner', distance: 0.56, feeling: 'love',
    play: ({ f, t, partner, leads }) => {
      const open = keys(f, [[0, 0], [10, 1], [20, 0]]);
      const near = ramp(f, 9, 20);
      const reach = Math.max(ramp(f, 0, 9), near);
      const gap = partner?.distance ?? 0.56,
        size = partner?.scale ?? 1;
      const pat = 0.05 * Math.max(0, Math.sin(t * 9)) * ramp(f, 30, 36) * (1 - ramp(f, 62, 72));
      // One reaches over the shoulders and the other around the waist.
      const high = size === 1 ? leads : size < 1;
      const y = size * (HIP + (high ? 1.07 : 0.42));
      return {
        hip: [-0.1 * near, 0, 0.02 * near],
        torso: [0.05 * near, 0, 0.02 * Math.sin(t * 1.7) * near],
        // Each leans to their own right so the heads pass.
        head: [0.12 * near, 0.18 * near, 0.17 * near],
        face: [0, near, 0],
        arms: both((d) => ({
          to: [
            d * (mix(0.72, 0.36 * size + (high ? 0.1 : 0.12), near) + 0.38 * open) - 0.1 * near,
            mix(mix(1.0, 1.5, reach), y, near) - (high && d === 1 ? pat : 0),
            mix(mix(0.1, 0.55, reach), gap + 0.22 * size, near),
          ],
        })),
      };
    },
  },
  'high-five': {
    about: 'high-fives another character',
    layer: 'upper', needs: 'character', mode: 'once', length: 44, key: 15, uses: whole, target: 'partner', distance: 1.3, feeling: 'happy',
    play: (c) => {
      const { f } = c;
      const [, y, z] = meeting(c, HIP + 1.12, 1.3);
      const bend = lean([0, y, z], -1);
      const up = keys(f, [[0, 0], [9, 1], [30, 1], [42, 0]]);
      const hit = keys(f, [[9, 0], [15, 1], [18, 0.93], [26, 0.45], [36, 0]]);
      return {
        hip: [0, 0.02 * hit, 0.07 * hit],
        torso: [0.06 * hit - 0.08 * bump(f, 2, 14) + bend * up, 0.2 * hit - 0.22 * bump(f, 2, 14), 0],
        head: [-0.12 * up, 0, 0],
        face: [0.6 * bump(f, 8, 36), 0, 0],
        feet: feet((d) => foot(0, 0, 0, d === -1 ? 0.35 * bump(f, 9, 28) : 0, 0.5)),
        // Both right hands meet halfway, straight between the two.
        arms: one(-1, {
          to: [mix(-0.72, mix(-0.5, 0, hit), up), mix(1.0, y, up), mix(0.1, mix(z - 0.34, z, hit), up)],
        }),
      };
    },
  },
  handshake: {
    about: 'shakes hands with another character',
    layer: 'upper', needs: 'character', mode: 'once', length: 66, key: 14, uses: whole, target: 'partner', distance: 1.35,
    play: (c) => {
      const { f } = c;
      const [, y, z] = meeting(c, HIP + 0.42, 1.35);
      const bend = lean([0, y, z], -1);
      const out = keys(f, [[1, 0], [14, 1], [48, 1], [62, 0]]);
      const pump = 0.075 * Math.sin((f - 16) * 0.55) * ramp(f, 15, 19) * (1 - ramp(f, 38, 46));
      return {
        hip: [0, 0, 0.03 * out],
        torso: [(0.09 + bend) * out, 0.16 * out, 0],
        head: [0.1 * bump(f, 14, 34), -0.12 * out, 0],
        arms: one(-1, { to: [mix(-0.72, 0, out), mix(0.98, y, out) + pump, mix(0.1, z, out)] }),
      };
    },
  },
  sneeze: {
    about: 'sneezes: a long wind-up and a burst',
    layer: 'upper', mode: 'once', length: 58, key: 26, uses: whole,
    play: ({ f }) => {
      const breath = keys(f, [[0, 0], [9, 0.5], [13, 0.4], [23, 1], [27, 0]]);
      const burst = keys(f, [[23, 0], [27, 1], [33, 0.85], [54, 0]]);
      const up = keys(f, [[8, 0], [24, 0.85], [27, 1], [38, 1], [54, 0]]);
      return {
        hip: [0, 0.02 * breath - 0.12 * burst, -0.14 * burst - 0.03 * breath],
        torso: [-0.2 * breath + 0.62 * burst, 0, 0],
        head: [-0.34 * breath + 0.3 * burst, 0, 0.04 * breath],
        face: [Math.max(0.65 * breath, 0.5 * bump(f, 24, 31)), ramp(f, 7, 16) * (1 - ramp(f, 38, 44)), 0],
        feet: feet(() => foot(0, 0, 0, 0, burst)),
        arms: one(1, { at: [mix(0.7, 0.12, up), mix(0.05, 0.92, up), mix(0.15, 0.58, up)] }),
      };
    },
  },
  stomp: {
    about: 'stomps with clenched fists, furious',
    layer: 'upper', mode: 'loop', length: 56, key: 10, uses: whole, feeling: 'angry',
    play: ({ f, t }) => {
      const on = ramp(f, 0, 7);
      const k = (f + 4) % 14; // a stomp every fourteen frames, on frame ten first
      const n = Math.floor((f + 4) / 14);
      const side = n % 2 ? -1 : 1;
      const lift = n > 20 ? 0 : keys(k, [[0, 0], [9, 1], [14, 0]]) * on;
      const slam = Math.exp(-k / 3) * ramp(k, 0, 1) * (n > 0 ? 1 : 0);
      return {
        hip: [-0.05 * side * lift, 0.02 * lift - 0.05 * slam, 0],
        torso: [0.13 * on + 0.06 * slam, 0, 0.05 * side * lift],
        head: [0.14 * on + 0.08 * slam, 0.025 * Math.sin(f * 1.7) * on, 0],
        feet: feet((d) => (d === side ? foot(0, 0.3 * lift, 0.1 * lift, -0.15 * lift, 1) : foot(0, 0, 0, 0, 0.6))),
        arms: both((d) => ({
          swing: (0.22 - 0.35 * lift) * on + 0.012 * Math.sin(f * 2.1 + d),
          spread: d * (0.09 + (0.42 + 0.12 * lift - 0.1 * slam) * on),
          shift: [0, (0.07 + 0.03 * Math.sin(t * 4)) * on, 0],
        })),
      };
    },
  },
  bow: {
    about: 'bows deeply',
    layer: 'upper', mode: 'once', length: 58, key: 18, uses: ['root', ...upper],
    play: ({ f }) => {
      const down = keys(f, [[3, 0], [18, 1], [34, 1], [54, 0]]);
      const settle = 0.05 * bump(f, 16, 28);
      return {
        hip: [0, -0.02 * down, -0.2 * down],
        torso: [0.95 * down - settle - 0.06 * bump(f, 0, 8), 0, 0],
        head: [0.32 * down - 0.05 * bump(f, 0, 8), 0, 0],
        face: [0, ramp(f, 9, 14) * (1 - ramp(f, 38, 44)), 0],
        arms: both((d) => ({ swing: -0.6 * down, spread: d * mix(0.09, 0.02, down) })),
      };
    },
  },
  // A move written for the video. Its own code says what the body does; see moves.ts.
  custom: { about: 'a move of its own', layer: 'upper', mode: 'hold', length: 24, key: 8, uses: ['root', ...upper], play: () => ({}) },
} satisfies Record<string, Action>;

export type ActionName = keyof typeof table;
export const library: Record<ActionName, Action> = table;
export const actionNames = Object.keys(table).filter((a) => a !== 'custom') as [ActionName, ...ActionName[]];
// Frames an entry takes, so that getting up can play it backwards.
export const entries = { sit: SIT_IN, kneel: 22, lie: LIE_IN } as const;
// These get their legs from gaits.ts.
export const gaitActions = ['walk', 'run', 'sneak', 'treadmill'] as const;
export const isGait = (a: string): a is (typeof gaitActions)[number] => (gaitActions as readonly string[]).includes(a);
