import { bump, ramp, rest } from './curves.ts';
import { beltGait, gaitOf, type Gait } from './gaits.ts';
import { blendFoot, entries, GRIP, isGait, library, type ActionName, type ArmGoal, type Body, type Context, type Feeling } from './library.ts';
import { clamp, clearOf, fromTorso, handOf, HIP, legOf, mix, reach, toTorso, turnX, type Arm, type Foot, type Trunk, type Vec } from './rig.ts';

// Everything is a function of the requested frame so playback, scrubbing and
// multi-worker export agree. Actions stack: a posture or gait for the legs, a
// gesture for the arms over it, and the head over both.
export type Act = {
  action: ActionName;
  start: number; // may be negative: the action began before this shot
  end: number; // when it is told to stop, or the end of the shot
  pace?: number; // plays a one-shot action faster or slower than its natural length
  target?: Vec; // in the character's own space, at this frame
  side?: number; // hand to use for the target; decide it once per action
  seat?: number; // height of the seat or bed
  desk?: number; // height of a table top in front of the seat, for the hands
  partner?: { distance: number; scale: number };
  leads?: boolean;
  play?: (c: Context) => Partial<Body>; // the body of a `custom` action
};
type Layers = {
  gait?: Gait; // legs of a move, over any act
  moving?: number; // 0..1, eases gestures that use the legs out of the way of a move
  turning?: number; // 0..1 through a turn on the spot, so the feet step round
  clock?: number; // keeps breathing and blinking steady when an action starts mid-shot
  hold?: number; // 0..1, right arm raised to carry
  load?: Vec; // size of what is held
  base?: { min: Vec; max: Vec }; // the room it takes up around the point it is held by
  // What has their attention, in their own space, or what is in their hands; before
  // and after it last changed, `since` frames ago.
  attend?: { from: Vec | 'hands' | null; to: Vec | 'hands' | null; since: number };
  seed?: number; // keeps two people from glancing about together
  release?: number; // 1..0, lets a gesture settle before it ends
  expression?: string;
};
const IN = 7,
  OUT = 9; // frames to blend into an action, and back out of it
const HEAD: Vec = [0, 1.21, 0]; // middle of the head, in torso space
const rank = { body: 0, upper: 1, head: 2 };

// A new action ends the ones before it, but leaves the layers beneath it alone:
// a gesture keeps the posture, and a nod keeps the gesture. Actions that start
// together combine.
export function successor(acts: Act[], i: number) {
  const act = acts[i],
    mine = rank[library[act.action].layer];
  return acts.slice(i + 1).find((next) => {
    const theirs = rank[library[next.action].layer];
    return next.start > act.start ? mine >= theirs : mine === theirs;
  });
}

const step = (y = 0, z = 0, pitch = 0, bend = 0): Foot => ({ x: 0, y, z, pitch, bend, raise: 0, hinge: 0 });
const blend = <T extends number[]>(a: T, b: T | undefined, w: number) =>
  (b ? a.map((v, i) => mix(v, b[i], w)) : a) as T;
const add = <T extends number[]>(a: T, b: T | undefined, w: number) =>
  (b ? a.map((v, i) => v + b[i] * w) : a) as T;
const both = (feet: Body['feet'], other: Body['feet'] | undefined, w: number): Body['feet'] =>
  other ? [blendFoot(feet[0], other[0], w), blendFoot(feet[1], other[1], w)] : feet;

// How the whole body goes with the feet of a walk, a run or a sneak.
function going(gait: Gait, t: number): Partial<Body> {
  const { swing, style, effort = 0 } = gait;
  const leg = (s: number) => {
    const { y, z, pitch, bend } = gait.foot(s);
    return step(y, z, pitch, bend);
  };
  const feet: Body['feet'] = [leg(-1), leg(1)];
  const hip: Vec = [0, gait.bounce, 0];
  if (style === 'run')
    return {
      feet,
      hip,
      torso: [0.36 * effort, 0.2 * swing, 0],
      head: [-0.22 * effort, -0.1 * swing, 0],
      arms: {
        right: { swing: 1.3 * swing - 0.45 * effort, spread: -0.14 },
        left: { swing: -1.3 * swing - 0.45 * effort, spread: 0.14 },
      },
    };
  if (style === 'sneak') {
    const paw = (d: number): ArmGoal => ({
      swing: -1.12 * effort - 0.22 * d * swing,
      spread: d * mix(0.09, -0.1, effort),
      shift: [0, 0.05 * effort, 0],
    });
    return {
      feet,
      hip: [0, hip[1] - 0.1 * effort, 0],
      torso: [0.3 * effort, 0.08 * swing, 0],
      head: [-0.12 * effort, 0.42 * Math.sin(t * 2.3) * effort, 0],
      gaze: [Math.sin(t * 2.3 + 0.5) * effort, 0],
      arms: { right: paw(-1), left: paw(1) },
    };
  }
  const belt = style === 'treadmill' ? 1 : 0;
  return {
    feet,
    hip,
    torso: [0.05 * belt, 0.09 * swing, 0.02 * swing],
    head: [0, 0.05 * Math.sin(t * 2) - 0.05 * swing, 0.05 * Math.sin(t * 2.5)],
    arms: {
      right: { swing: 0.56 * swing - 0.185 * belt, spread: -0.09 },
      left: { swing: -0.56 * swing - 0.185 * belt, spread: 0.09 },
    },
  };
}
// Acts that arrive from behind their mark, in the time they have.
export function gaitAct(action: 'walk' | 'run' | 'sneak' | 'treadmill', f: number, frames: number): Gait {
  if (action === 'treadmill') return beltGait(f);
  const span = Math.max(1, Math.min(library[action].length, frames - 1));
  const u = Math.min(1, f / span);
  if (action === 'walk') return gaitOf('walk', u, 2.4);
  return action === 'run' ? gaitOf('run', u, clamp(span * 0.1, 1.2, 4.8)) : gaitOf('sneak', u, clamp(span * 0.025, 0.5, 2.1));
}

// Gestures that need the head for themselves, and how much of it.
const HEADSTRONG: Partial<Record<ActionName, number>> = { custom: 0.8, sleep: 1, lie: 1, fall: 1, dance: 1, wish: 1, facepalm: 1, bow: 1, sneeze: 1, cry: 0.6, laugh: 0.4, think: 0.5 };
const NECK = 1.05; // sixty degrees

export function perform(acts: Act[], f: number, layers: Layers = {}) {
  const { clock = f, hold = 0, load = [0.4, 0.3, 0.3], moving = layers.gait ? 1 : 0, release = 1, expression = 'neutral' } = layers;
  const t = clock / 30;
  const sway = Math.sin(t * 1.15);
  let hip: Vec = [0.012 * sway, 0, 0],
    torso: Vec = [0, 0, 0.008 * sway],
    head: Vec = [0.04 * Math.sin(2.6 * t), 0.036 * Math.sin(2 * t), 0.05 * Math.sin(2.5 * t)],
    gaze: Body['gaze'] = [0, 0],
    face: Body['face'] = [0, 0, 0],
    grip = GRIP,
    feet: Body['feet'] = [step(), step()],
    air = 0,
    rooted = moving, // how far a posture or a gait has taken the legs
    pop = 0,
    belt: Gait | undefined,
    feeling: Feeling | undefined;
  const weights: Partial<Record<ActionName, number>> = {};
  const hang = (d: number): ArmGoal => ({ swing: 0, spread: d * (0.09 + 0.02 * Math.sin(3 * t)) });
  const arms = { right: [[hang(-1), 1]] as [ArmGoal, number][], left: [[hang(1), 1]] as [ArmGoal, number][] };
  const want = (part: Partial<Body>, w: number) => {
    for (const s of ['right', 'left'] as const) {
      const goal = part.arms?.[s];
      if (goal) arms[s].push([goal, w]);
    }
  };

  const live = acts.flatMap((act, i) => {
    if (f < act.start) return [];
    const { layer, mode, length } = library[act.action];
    const next = successor(acts, i);
    const end = Math.min(act.end, next?.start ?? Infinity);
    if (f >= end + OUT) return [];
    const local = (f - act.start) * (act.pace ?? 1);
    if (mode === 'once' && local >= length) return [];
    const finish = mode === 'once' ? 1 - ramp(local, length - OUT, length) : 1;
    const into = ramp(f - act.start, 0, IN) * finish * release;
    const context: Context = {
      f: local,
      t: local / 30,
      clock: t,
      frames: act.end - act.start,
      target: act.target,
      side: act.side ?? (act.target && act.target[0] < 0 ? -1 : 1),
      seat: act.seat ?? acts.findLast((a) => a.seat !== undefined && a.start <= f && f < a.end)?.seat ?? 0,
      load,
      partner: act.partner,
      leads: act.leads ?? true,
    };
    return [{ act, i, layer, next, end, context, into, out: 1 - ramp(f, end, end + OUT) }];
  });

  // 1. Legs and posture. The later one takes over from the earlier one, without
  // dipping towards standing in between.
  for (const { act, i, layer, next, context, into, out } of live) {
    if (layer !== 'body') continue;
    const fade = next && library[next.action].layer === 'body' && f >= next.start ? 1 : out;
    let part: Partial<Body>,
      w = into * fade;
    if (isGait(act.action)) {
      belt = gaitAct(act.action, context.f, context.frames);
      part = going(belt, t);
      w = fade * release; // it starts away from its mark, so it cannot blend in from there
    } else part = posture(act, acts.slice(0, i), context);
    hip = blend(hip, part.hip, w);
    torso = blend(torso, part.torso, w);
    head = blend(head, part.head, w);
    gaze = blend(gaze, part.gaze, w);
    face = blend(face, part.face, w);
    air = mix(air, part.air ?? 0, w);
    feet = both(feet, part.feet, w);
    want(part, w);
    // Someone at a desk rests their hands on it, or the arms would hang through it.
    if (act.desk !== undefined) {
      const on = (d: number): ArmGoal => ({ to: [d * 0.52, act.desk! + 0.23, 0.06] });
      want({ arms: { right: on(-1), left: on(1) } }, w * ramp(context.f, 12, 24));
    }
    const { posture: stays, feeling: mood } = library[act.action];
    if (w > 0.5) feeling = mood;
    weights[act.action] = Math.max(weights[act.action] ?? 0, w);
    if (stays || (isGait(act.action) ? belt!.z !== 0 || act.action === 'treadmill' : act.action !== 'stand'))
      rooted = Math.max(rooted, w);
  }
  if (layers.gait) {
    const part = going(layers.gait, t);
    hip = add(part.hip!, hip, 1 - moving);
    torso = blend(torso, part.torso, moving);
    head = blend(head, part.head, moving);
    gaze = blend(gaze, part.gaze, moving);
    feet = part.feet!;
    want(part, moving);
  }
  // 2. An arm held out for whatever it carries.
  if (hold > 0) arms.right.push([{ swing: -1.05, spread: 0 }, hold]);
  // 3. Gestures. Torso and head add to the posture; arms replace it.
  const free = 1 - rooted;
  for (const { act, layer, next, context, into, out } of live) {
    if (layer === 'body') continue;
    const { play, feeling: mood } = library[act.action];
    const part = (act.play ?? play)(context);
    const w = into * out;
    // A hand with something in it stays out of gestures that bring it to the body or
    // the face, unless they are about what it holds.
    if (hold > 0.5 && !library[act.action].object && !act.target && part.arms?.right && 'at' in part.arms.right) part.arms = { ...part.arms, right: undefined };
    hip = add(hip, part.hip, w * free);
    torso = add(torso, part.torso, w);
    head = add(head, part.head, w);
    gaze = add(gaze, part.gaze, w);
    face = add(face, part.face, w);
    air += (part.air ?? 0) * w * free;
    feet = both(feet, part.feet, w * free);
    if (part.grip) grip = blend(grip, part.grip, w);
    // While the next gesture takes the same arm, hold still under it.
    const taken =
      next && f >= next.start && library[next.action].layer !== 'body'
        ? (next.play ?? library[next.action].play)({ ...context, target: next.target, partner: next.partner, f: 0, t: 0 })
        : undefined;
    want(part, taken ? into : w);
    if (taken) want({ arms: { right: taken.arms?.right ? undefined : hang(-1), left: taken.arms?.left ? undefined : hang(1) } }, 1 - out);
    if (w > 0.5 && mood) feeling = mood;
    weights[act.action] = Math.max(weights[act.action] ?? 0, w);
    if (act.action === 'react' || act.action === 'gasp') pop = w * Math.sin(Math.PI * Math.min(1, context.f / 13));
  }
  // 4. Eyes, then head, then shoulders go to what has their attention. Gestures go on
  // under it, unless they are about the head themselves.
  if (layers.attend) {
    const { from, to, since } = layers.attend;
    const own = Math.max(0, ...Object.entries(weights).map(([a, w]) => w! * (HEADSTRONG[a as ActionName] ?? 0)));
    const at = (goal: Vec | 'hands' | null): Vec => {
      if (!goal) return [0, 0, 0];
      const [x, y, z] = goal === 'hands' ? [0, 0.45, 0.62] : toTorso(goal, { hip: [hip[0], HIP + hip[1] + air, hip[2]], torso });
      const [dy, flat] = [y - HEAD[1], Math.hypot(x, z)];
      // Something right underneath or behind is not worth breaking a neck for.
      return [Math.atan2(x, z), -Math.atan2(dy, Math.max(0.2, flat)), 1];
    };
    const [a, b] = [at(from), at(to)];
    const [quick, slow] = [ramp(since, 0, 5), ramp(since, 1, 13)];
    const w = mix(a[2], b[2], slow) * (1 - own);
    // Coming from nothing, start from straight ahead rather than from the side.
    const blended = (k: 0 | 1, u: number) => mix(a[2] ? a[k] : 0, b[2] ? b[k] : 0, u);
    const shoulders = clamp(0.3 * blended(0, slow), -0.35, 0.35) * (weights.type ? 0.4 : 1);
    torso = add(torso, [0, shoulders, 0], w);
    const nod = Math.max(weights.nod ?? 0, weights.shake ?? 0);
    // The eyes go first, and the last bit of the way is theirs.
    const left = blended(0, slow) - shoulders;
    const yaw = clamp(left - Math.sign(left) * Math.min(0.3, 0.5 * Math.abs(left)), -NECK, NECK);
    const pitch = clamp(0.55 * blended(1, slow), -0.5, 0.14);
    const keep = mix(0.3, 1, nod);
    head = [mix(head[0], pitch + keep * Math.min(head[0], 0.1 + nod), w), mix(head[1], yaw + keep * head[1], w), head[2]];
    // Now and then a glance at the keys.
    const keys = (weights.type ?? 0) * ramp(Math.sin(t * 1.9 + (layers.seed ?? 0)), 0.72, 0.86);
    gaze = blend(gaze, [clamp((blended(0, quick) - shoulders - yaw) / 0.5, -1, 1), clamp(-(blended(1, quick) - pitch) / 0.6 - 0.8 * keys, -1, 1)], mix(a[2], b[2], quick) * (1 - own));
    // Nothing in particular: small idle glances to the side.
    const idle = layers.seed === undefined ? 0 : (1 - w) * (1 - own);
    const glance = rest(t * 0.9 + (layers.seed ?? 0), 2.6);
    gaze = add(gaze, [0.45 * glance, 0], idle);
  }
  if (layers.turning) {
    // Pivot by lifting one foot after the other rather than spinning on both.
    const [a, b] = [bump(layers.turning, 0, 0.55) * free, bump(layers.turning, 0.45, 1) * free];
    feet = [
      { ...feet[0], y: feet[0].y + 0.07 * a, bend: Math.max(feet[0].bend, a) },
      { ...feet[1], y: feet[1].y + 0.07 * b, bend: Math.max(feet[1].bend, b) },
    ];
  }

  // 5. With the trunk settled, turn hand targets into angles.
  const breath = 0.017 * Math.sin(t * 3.7);
  const waist: Vec = [hip[0], HIP + hip[1] + air, hip[2]];
  const trunk: Trunk = { hip: [waist[0], waist[1] + breath, waist[2]], torso };
  const solve = (goals: [ArmGoal, number][], side: number) =>
    goals.reduce<Arm>(
      (arm, [g, w]) => {
        if (w <= 0) return arm;
        const to = 'at' in g ? reach(g.at, side) : 'to' in g ? reach(toTorso(g.to, trunk), side) : g;
        return { swing: mix(arm.swing, to.swing, w), spread: mix(arm.spread, to.spread, w), shift: blend(arm.shift, to.shift ?? [0, 0, 0], w) };
      },
      { swing: 0, spread: 0, shift: [0, 0, 0] },
    );
  const [right, left] = [solve(arms.right, -1), solve(arms.left, 1)];
  const hands = [handOf(right, -1), handOf(left, 1)];
  const middle = fromTorso(HEAD, trunk);
  // What is held stays upright when the body bends, up to lying down.
  const upright = -clamp(torso[0], -0.5, 1.2);
  const offset = turnX([grip[1], grip[2], grip[3]], upright);

  // Things held by their lower end stand on the hands instead of cutting through
  // them. A handle or a stem goes through the fist, and a bag hangs below it.
  const heldAt = hands[0].map((v, i) => mix(v, (v + hands[1][i]) / 2, grip[0]) + offset[i]) as Vec;
  const { base } = layers;
  if (base && -base.min[1] < 0.5 * base.max[1] + 0.1 && Math.max(base.max[0] - base.min[0], base.max[2] - base.min[2]) > 0.16) {
    const busy = Math.max(0, ...(['drink', 'eat', 'throw', 'catch', 'carry'] as const).map((a) => weights[a] ?? 0));
    const turn = [grip[4] + upright, grip[5]];
    const up = Math.max(clearOf(right, -1, heldAt, turn, base), clearOf(left, 1, heldAt, turn, base));
    const way = turnX([0, 1, 0], turn[0]);
    for (const i of [0, 1, 2]) heldAt[i] += way[i] * Math.min(0.6, up) * (1 - clamp(busy));
  }

  const gait: Gait = layers.gait ?? belt ?? { z: 0, bounce: 0, swing: 0, foot: () => ({ z: 0, y: 0 }) };
  const footOf = (s: number) => feet[s === 1 ? 1 : 0];
  const blinking = clock % 98 >= 64 && clock % 98 <= 66;
  return {
    // Read by both character styles.
    gait: { ...gait, foot: (s: number) => ({ y: footOf(s).y, z: footOf(s).z }) },
    bounce: hip[1],
    altitude: air,
    breath,
    pitch: head[0],
    headYaw: head[1],
    tilt: head[2],
    pop,
    blink: expression === 'eyes-closed' || face[1] > 0.55 || blinking,
    surprise: expression === 'surprised' ? 1 : clamp(face[2]),
    arm: (s: number) => {
      const { swing, spread, shift } = s === 1 ? left : right;
      return { swing, spread, shift, elbow: -0.2 * Math.min(1, Math.abs(swing) + Math.abs(spread) / 2) };
    },
    wish: weights.wish ?? 0,
    point: weights.point ?? 0,
    dance: weights.dance ?? 0,
    pulse: Math.sin(t * 8),
    // The full body, for the Town rig. Lengths are scene units at scale 1.
    hip, // waist offset from standing, without `altitude`
    torso, // pitch, yaw, roll around the waist
    leg: (s: number) => legOf({ ...footOf(s), y: footOf(s).y + air }, waist, s),
    // Base of a held object in torso space, and its pitch and yaw.
    held: {
      at: heldAt,
      turn: [grip[4] + upright, grip[5], 0] as Vec,
    },
    gaze: [clamp(gaze[0], -1, 1), clamp(gaze[1], -1, 1)] as [number, number], // left and up
    mouth: clamp(face[0]), // opened by the action rather than speech
    feeling, // face that suits the action, when the scene does not choose one
    // For cameras, captions and contact, in the character's own space.
    headOffset: [middle[0], middle[1] - HIP - HEAD[1], middle[2]] as Vec, // from standing
    hand: (s: number) => fromTorso(hands[s === 1 ? 1 : 0], trunk),
    trunk, // turns torso space into character space; see fromTorso
  };
}
export type Motion = ReturnType<typeof perform>;

// Postures that follow each other start from where the last one left off.
function posture(act: Act, before: Act[], c: Context): Partial<Body> {
  const own = library[act.action];
  const was = before.findLast((a) => library[a.action].layer === 'body' && a.start < act.start);
  const kind = was && library[was.action].posture;
  if (!was || !kind) return own.play(c);
  const seat = act.seat ?? was.seat ?? 0;
  if (act.action === 'stand') {
    // Getting down, backwards, with a heave forward to get going.
    const part = library[kind].play({ ...c, seat, f: entries[kind] * (1 - ramp(c.f, 0, kind === 'lie' ? 36 : 27)) });
    const [p, y, r] = part.torso!;
    return { ...part, torso: [p + (kind === 'lie' ? 0 : 0.12) * bump(c.f, 0, 24), y, r] };
  }
  if (!own.posture) return own.play(c);
  if (own.posture === kind) return own.play({ ...c, seat, f: c.f + entries[kind] });
  if (kind === 'sit' && own.posture === 'lie') return own.play({ ...c, seat, f: c.f + 21 });
  if (kind === 'lie' && own.posture === 'sit') return library.lie.play({ ...c, seat, f: mix(entries.lie, 21, ramp(c.f, 0, 18)) });
  return own.play({ ...c, seat });
}

// One action by itself. The older entry point, still used for version 1 shots.
type Pose = { shot: { action: ActionName; frames: number }; local: number };
export const pose = ({ shot: { action, frames }, local }: Pose, layers: Layers = {}) =>
  perform([{ action, start: 0, end: frames }], local, layers);
