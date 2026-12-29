import { ramp } from '../animation/curves.ts';
import { gaitOf } from '../animation/gaits.ts';
import { library, rocking, type ActionName } from '../animation/library.ts';
import { bodyAt, carries, partsAt, posed, type Way } from '../animation/moves.ts';
import { perform, type Act } from '../animation/Movement.ts';
import { fromTorso, mix, SHOULDER, turnX, turnY, turnZ } from '../animation/rig.ts';
import { headBoxes, objectOf, personOf, shoot, solids, type Panel, type Shot, jolted, WHIP } from '../render/camera.ts';
import type { Figure, Item, Scene } from '../render/jury.ts';
import { boundsOf } from '../library/registry.ts';
import type { Part } from '../library/parts.ts';
import type { CharacterItem, PropItem, ScreenKind } from '../library/schema.ts';
import { tilesOf } from '../props/tiles.ts';
import type { Tile } from '../props/screens.ts';
import { boxesOf, boxOf, boxOfSolid, laid, layOf, liesFlat, openOf, outside, pagesBehind, piecesOf, roomOfPieces, type Box } from './shape.ts';
import type { Focus } from './attention.ts';
import { fitOf, HEAD_AT, type Worn } from './wear.ts';
import { hiddenLayers, raisedBy } from '../places/stage.ts';
import { stageOf } from '../places/registry.ts';
import { actors as originals, locate, smooth, type Episode } from '../timeline.ts';
import type { SceneObject } from './schema.ts';
import {
  drawnScale,
  holdAt,
  numberAt,
  pointAt,
  segmentAt,
  valueAt,
  type ActorTrack,
  type ObjectTrack,
  type Hold,
  type CompiledScene,
  type CompiledShot,
  type Vec,
} from './compile.ts';

const REACH = 9; // frames to raise or lower a carrying arm
const clamp = (u: number) => Math.min(1, Math.max(0, u));

function carrying(id: string, { objects }: CompiledShot, f: number) {
  let weight = 0;
  for (const { holds } of objects.values())
    holds.forEach((h, i) => {
      if (h.holder !== id || h.worn) return;
      const end = holds[i + 1]?.start ?? Infinity;
      weight = Math.max(weight, Math.min(clamp((f - h.start) / REACH + 1), clamp((end - f) / REACH + 1)));
    });
  return smooth(weight);
}

const radians = (degrees = 0) => (degrees * Math.PI) / 180;
type Spot = { at: Vec; facing: number; scale: number };
// A world point as the character sees it, in their own size, and back again.
const inside = (p: Vec, { at, facing, scale }: Spot): Vec => {
  const [x, y, z] = p.map((v, i) => (v - at[i]) / scale);
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return [x * cos - z * sin, y, x * sin + z * cos];
};
const underway = (t: ActorTrack, f: number) => {
  const step = segmentAt(t.position, f);
  if (!step || f >= step.end) return null;
  const length = Math.hypot(step.to[0] - step.from[0], step.to[2] - step.from[2]);
  const gait = gaitOf(step.pace ?? 'walk', (f - step.start) / (step.end - step.start), length / drawnScale(t, f));
  return { step, length, gait };
};
// Where someone stands. On the way somewhere the feet decide, so they never slide.
function standing(t: ActorTrack, f: number): Spot {
  const way = underway(t, f);
  const scale = drawnScale(t, f);
  const at = way
    ? (way.step.from.map((v, i) => v + ((way.step.to[i] - v) * (way.gait.z * scale + way.length)) / way.length) as Vec)
    : pointAt(t.position, f);
  return { at, facing: numberAt(t.facing, f), scale };
}

function motion(id: string, t: ActorTrack, compiled: CompiledShot, f: number, scene: CompiledScene) {
  const { project, models, props } = scene;
  const sized = (o: SceneObject, at: number) => extent({ parts: o.parts, item: props.get(o.id), scale: numberAt(thingOf(o.id)!.scale, at) });
  let me = standing(t, f);
  const mount = mountOf(id, compiled, f, scene);
  const actorOf = (id: string) => compiled.actors.get(id) ?? compiled.gone.actors.get(id);
  const thingOf = (id: string) => compiled.objects.get(id) ?? compiled.gone.objects.get(id);
  // What an action is aimed at, in world space.
  const aim = (action: ActionName, target: Vec | string, from: Spot, at: number): Vec => {
    if (typeof target !== 'string') return target;
    const other = actorOf(target);
    if (other) {
      const o = standing(other, at);
      return [o.at[0], o.at[1] + 1.9 * o.scale, o.at[2]];
    }
    const object = thingOf(target);
    if (!object) return outside([0, 1.4, 1], from);
    const hold = holdAt(object, at);
    const holder = hold.holder && actorOf(hold.holder);
    const base = holder ? outside([-0.6, 1.3, 0.6], standing(holder, at)) : hold.at;
    const thing = project.objects.find((o) => o.id === target)!;
    const [w, h, d] = sized(thing, at);
    if (action === 'type') {
      // A desk has its keyboard on top.
      const item = props.get(thing.id);
      return h > 0.9 && item?.attach.top ? outside(item.attach.top, { at: base, facing: radians(thing.facing), scale: numberAt(object.scale, at) }) : [base[0], base[1] + 0.05, base[2]];
    }
    // Hands go to the front of a machine at the height of the chest, not up at its middle.
    const machine = action === 'reach' && h > 2 * from.scale && !holder;
    if (action !== 'push' && action !== 'pull' && !machine) return [base[0], base[1] + h / 2, base[2]];
    // The near side of something big, at a height the hands reach.
    const far = Math.hypot(base[0] - from.at[0], base[2] - from.at[2]) || 1;
    const way = Math.atan2(base[0] - from.at[0], base[2] - from.at[2]) - radians(thing.facing);
    const half = Math.min(w / 2 / Math.max(1e-6, Math.abs(Math.sin(way))), d / 2 / Math.max(1e-6, Math.abs(Math.cos(way))));
    const near = Math.max(0, far - half) / far;
    return [mix(from.at[0], base[0], near), base[1] + Math.min((machine ? 1.2 : 1.45) * from.scale, 0.8 * h), mix(from.at[2], base[2], near)];
  };
  const holding = (at: number) => trayFirst(project.objects.filter((o) => compiled.objects.has(o.id) && carried(holdAt(compiled.objects.get(o.id)!, at)) === id), (o) => props.get(o.id));
  // Imported and Classic models have no knees: they stay on their feet by the seat or the bed.
  const stiff = models.get(id)?.model.type === 'gltf' || !inTown(scene, id);
  const own = stiff ? t.acts.filter((a) => !library[a.action].posture && a.action !== 'stand') : t.acts;
  // On a vehicle the legs rest, whatever else someone does up there.
  const list = !mount ? own : own.filter((a) => library[a.action].layer !== 'body');
  if (mount?.seat !== undefined && !stiff) list.unshift({ start: mount.start, end: 1e6, action: 'sit', seat: mount.seat });
  const acts = list.map(({ target, seat, size, move, ...given }): Act => {
    const rest = !move ? given : { ...given, play: (c: { target?: Vec }) => bodyAt(move, (f - given.start) / 30, (compiled.since + f) / 30, c.target).part };
    const act = { ...rest, ...(seat === undefined ? {} : { seat: seat / me.scale }) };
    if (target === undefined || f < act.start) return act;
    const other = typeof target === 'string' && library[act.action].target === 'partner' ? actorOf(target) : undefined;
    if (other) {
      const o = standing(other, f);
      return { ...act, partner: { distance: Math.hypot(o.at[0] - me.at[0], o.at[2] - me.at[2]) / me.scale, scale: o.scale / me.scale } };
    }
    // Choose the hand once, when the action starts, and leave a full one alone.
    const first = act.start;
    const from = standing(t, first);
    const side = act.side ?? (holding(first).length || inside(aim(act.action, target, from, first), { ...from, facing: segmentAt(t.facing, first)?.to ?? from.facing })[0] >= 0 ? 1 : -1);
    return { ...act, side, target: inside(aim(act.action, target, me, f), me) };
  });
  // What a move of its own does to the body as a whole. Gestures go on over it.
  const deed = t.acts.findLast((a) => a.start <= f && (a.move ? carries(a.move) && (f < a.end || a.move.mode !== 'once') : a.action === 'stand'));
  const whole = deed?.move && f < deed.end ? bodyAt(deed.move, (f - deed.start) / 30, (compiled.since + f) / 30).whole : undefined;
  if (whole) {
    // It is eased in and out, in case the code begins or ends away from rest.
    const w = deed!.move!.mode === 'once' ? 1 : smoothStep((f - deed!.start) / 8);
    const [x, y, z] = whole.shift.map((v) => v * w);
    me = { ...me, at: outside([x, y, z], me), facing: me.facing + whole.turn * w };
    Object.assign(whole, { flip: whole.flip * w, roll: whole.roll * w });
  }
  const airborne = Boolean(whole && whole.shift[1] > 0.15);
  const way = mount || airborne ? null : underway(t, f);
  const turn = segmentAt(t.facing, f);
  const [item] = holding(f);
  const m = perform(acts, f, {
    clock: compiled.since + f,
    gait: way ? { ...way.gait, z: 0 } : undefined, // the position already includes its travel
    moving: way ? Math.min(1, (f - way.step.start) / 5, (way.step.end - f) / 5) : 0,
    turning: !way && turn && f < turn.end && Math.abs(turn.to - turn.from) > 0.3 ? (f - turn.start) / (turn.end - turn.start) : 0,
    hold: carrying(id, compiled, f),
    load: item && (sized(item, f).map((v) => v / me.scale) as Vec),
    base: item && baseOf(item, props.get(item.id), numberAt(thingOf(item.id)!.scale, f) / me.scale),
    expression: valueAt(t.expression, f),
    seed: compiled.shot.place && [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7),
    ...attending(t, f, me, (on) => {
      if (typeof on !== 'string') return on;
      const other = actorOf(on);
      if (other) return eyesOf(other, f);
      // A screen is looked at in its middle.
      const [thing, object] = [project.objects.find((o) => o.id === on), thingOf(on)];
      const hold = object && holdAt(object, f);
      const { screen } = thing ? roomOf({ parts: thing.parts, item: props.get(on) }) : {};
      return screen && hold && !hold.holder ? outside(screen.center, { at: hold.at, facing: radians(thing!.facing), scale: numberAt(object.scale, f) }) : aim('look', on, me, f);
    }),
  });
  // Nobody reads the cover of an open book.
  if (item && m.held.turn[1] !== 0 && pagesBehind(item.parts, props.get(item.id))) m.held.turn = [m.held.turn[0], 0, 0];
  // Someone who grows or shrinks on a seat stays on it: their knees move, not their hips.
  const down = list.findLast((a) => a.size !== undefined && a.start <= f);
  if (down) {
    const slip = -(me.scale - down.size!) * m.hip[2];
    me = { ...me, at: [me.at[0] + slip * Math.sin(me.facing), me.at[1], me.at[2] + slip * Math.cos(me.facing)] };
  }
  if (mount?.deck || mount?.lift) me = { ...me, at: [me.at[0], me.at[1] + (mount.deck ?? 0) + mount.lift, me.at[2]] };
  const belt = t.acts.findLast((a) => a.start <= f && f < a.end);
  return { m, me, mount, flip: whole && (whole.flip || whole.roll) ? ([whole.flip, whole.roll] as [number, number]) : undefined, treadmill: belt?.action === 'treadmill' ? f - belt.start : null };
}

// Where the middle of someone's face is, near enough to look at.
function eyesOf(t: ActorTrack, f: number): Vec {
  const spot = standing(t, f);
  const down = t.acts.findLast((a) => a.start <= f && f < a.end && a.seat !== undefined);
  if (!down) return outside([0, 2.2, 0], spot);
  const go = ramp(f - down.start, 3, 24);
  return outside([0, mix(2.2, down.seat! / spot.scale + (down.action === 'lie' || down.action === 'sleep' ? 0.3 : 1.34), go), -0.62 * go], spot);
}
// What has someone's attention, now and just before, as points in their own space.
function attending(t: ActorTrack, f: number, me: Spot, point: (on: Vec | string) => Vec) {
  const i = t.focus.findLastIndex((x) => x.start <= f);
  if (i < 0) return {};
  const read = (x?: Focus): Vec | 'hands' | null => (x?.held ? 'hands' : x?.on === undefined ? null : inside(point(x.on), me));
  const since = i === 0 ? 99 : f - t.focus[i].start;
  return { attend: { from: since < 14 ? read(t.focus[i - 1]) : null, to: read(t.focus[i]), since } };
}
const smoothStep = (x: number) => {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
};
// Where the parts of a thing are in the move it makes, if it makes one.
function poseOf({ plays }: ObjectTrack, f: number, since: number): Record<string, Way> | undefined {
  const now = plays.findLast((p) => p.start <= f && f < p.end);
  return now && partsAt(now.move, (f - now.start) / 30, (since + f) / 30);
}
// The same thing in that pose. A model file has no parts, so only the whole moves.
function inPose(shown: Shown, pose?: Record<string, Way>): Shown {
  if (!pose) return shown;
  const { item, parts } = shown;
  const list = item?.model.type === 'parts' ? item.model.parts : parts;
  if (!list) return shown;
  const joints = item?.model.type === 'parts' ? item.model.joints : undefined;
  let moved = posed(list as Part[], pose, joints);
  if (pose.all) moved = posed(moved.map((p) => ({ ...p, group: 'all' })), { all: pose.all }, { all: joints?.all ?? [0, 0, 0] }).map((p, i) => ({ ...p, group: list[i].group }));
  return item ? { ...shown, item: { ...item, model: { ...item.model, parts: moved } } as PropItem } : { ...shown, parts: moved };
}
// What someone rides now, since when, and how high its seat or its deck is.
function mountOf(id: string, { objects }: CompiledShot, f: number, { props }: CompiledScene) {
  for (const [on, o] of objects) {
    const item = props.get(on);
    const hold = holdAt(o, f);
    if (hold.holder !== id || !hold.worn || !item?.actions.includes('ride') || !valueAt(o.visible, f)) continue;
    const size = numberAt(o.scale, f);
    const { seat, grip } = item.attach;
    const lift = poseOf(o, f, 0)?.all?.at[1] ?? 0;
    return { on, size, lift: lift * size, start: Math.max(-300, hold.start), at: seat ?? grip ?? [0, 0, 0], ...(seat ? { seat: seat[1] * size } : { deck: (grip?.[1] ?? 0) * size }) } as Mount;
  }
}
type Mount = { on: string; size: number; lift: number; start: number; at: Vec; seat?: number; deck?: number };
// Something flat carries the other things in the same hand, so it comes first.
const isTray = (item?: PropItem) => Boolean(item && (item.actions.includes('place-on') || item.size[1] < 0.35 * Math.min(item.size[0], item.size[2])));
const flatness = (item?: PropItem) => (isTray(item) ? item!.size[1] / Math.min(item!.size[0], item!.size[2]) : Infinity);
const trayFirst = <T,>(list: T[], itemOf: (x: T) => PropItem | undefined) => (list.length > 1 ? list.map((x) => ({ x, flat: flatness(itemOf(x)) })).sort((a, b) => (a.flat === b.flat ? 0 : a.flat - b.flat)).map(({ x }) => x) : list);
// Things on a tray in someone's hand stand on it: their grip becomes the tray's.
function onTray<T extends Shown>(list: T[]): T[] {
  const [tray, ...rest] = trayFirst(list, (o) => o.item);
  if (!rest.length || !isTray(tray.item)) return list;
  const [x, y, z] = tray.item!.attach.grip ?? [0, 0, 0];
  const top = tray.item!.attach.top?.[1] ?? tray.item!.size[1];
  return [
    tray,
    ...rest.map((o, i) => {
      const aside = rest.length > 1 ? (i - (rest.length - 1) / 2) * (tray.item!.size[0] / rest.length) : 0;
      const grip = [x - aside, y - top, z].map((v) => (v * tray.scale) / o.scale) as Vec;
      if (o.item) return { ...o, item: { ...o.item, attach: { ...o.item.attach, grip } } };
      return { ...o, parts: o.parts?.map((p) => ({ ...p, at: (p.at ?? [0, 0, 0]).map((v, k) => v - grip[k]) as Vec })) };
    }),
  ];
}
// Whose hand something is in, if it is in one.
const carried = ({ holder, worn }: Hold) => (worn ? null : holder);
// How far a held object reaches below the point it is held by.
function baseOf(o: SceneObject, item: PropItem | undefined, scale: number) {
  const { min, max } = roomOfPieces(piecesOf(o.parts, item));
  const [x, y, z] = item?.attach.grip ?? [0, 0, 0];
  const move = (v: Vec): Vec => [(v[0] - x) * scale, (v[1] - y) * scale, (v[2] - z) * scale];
  return { min: move(min), max: move(max) };
}

// Drawn with the Town body, which can sit and lie down, rather than the Classic one.
const inTown = ({ project, models }: CompiledScene, id: string) => {
  const { model } = project.cast.find((c) => c.id === id)!;
  return project.characterStyle !== 'classic' || model === 'chef' || model === 'dino' || models.has(id);
};

// What to draw for an object: its own parts, or a prop from the library.
type Shown = { parts?: SceneObject['parts']; item?: PropItem; text?: string; screen?: ScreenKind; tiles?: Tile[]; grown?: number; scale: number; lay?: Vec }; // `lay` moves it to its place after turning it onto its back
// How far a piece of knitting has come: it starts with the first stitch and is done after half a minute.
const starts = new WeakMap<CompiledScene, number>();
function knitted(scene: CompiledScene, frame: number) {
  let first = starts.get(scene);
  if (first === undefined) {
    let at = 0;
    first = Infinity;
    for (const { shot, actors } of scene.shots) {
      if ([...actors.values()].some((a) => a.acts.some((x) => x.action === 'knit'))) first = Math.min(first, at);
      at += shot.frames;
    }
    starts.set(scene, first);
  }
  return first === Infinity ? 0.5 : clamp((frame - first) / 900);
}
// How far a rocking chair has tipped under whoever sits in it.
function tipped(id: string, { actors, since }: CompiledShot, f: number) {
  for (const { acts } of actors.values()) {
    const now = acts.findLast((a) => library[a.action].layer === 'body' && a.start <= f);
    if (now?.action === 'rock' && f < now.end && acts.findLast((a) => a.on && a.start <= f)?.on === id) return rocking(f - now.start, (since + f) / 30);
  }
  return 0;
}
// The room it takes up around its origin. Model files are stood on it.
type Room = { min: Vec; max: Vec; size?: Vec; screen?: Panel };
function screenOf(list: readonly Pick<NonNullable<SceneObject['parts']>[number], 'at' | 'size' | 'turn' | 'screen'>[]): Panel | undefined {
  const p = list.find((x) => x.screen);
  if (!p) return undefined;
  const [pitch, yaw] = (p.turn ?? [0, 0]).map((d) => radians(d));
  return { center: [p.at[0], p.at[1] + p.size[1] / 2, p.at[2] + p.size[2] / 2], size: [p.size[0], p.size[1]], yaw, pitch: -pitch };
}
function roomOf({ parts = [], item, lay }: Omit<Shown, 'scale'>): Room {
  if (lay) return roomOfPieces(laid(piecesOf(parts, item)));
  const list = item?.model.type === 'parts' ? item.model.parts : parts;
  if (list.length) return { ...boundsOf(list), size: item?.size, screen: screenOf(list) };
  const [w, h, d] = item?.size ?? [1, 1, 1];
  return { min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] };
}
// Overall width, height and depth.
function extent(o: Shown): Vec {
  const { min, max, size } = roomOf(o);
  return (size ?? max.map((v, i) => v - min[i])).map((v) => v * o.scale) as Vec;
}

// Who and what is on stage at one frame of a shot.
function staged(scene: CompiledScene, compiled: CompiledShot, f: number, frame = 0) {
  const { project, models, props } = scene;
  const { shot } = compiled;
  const looks = new Map(project.cast.map((c) => [c.id, c]));
  const shown = (o: SceneObject, scale: number): Shown => inPose({ parts: o.parts, item: props.get(o.id), text: o.text, screen: o.screen, tiles: tilesOf(o, props.get(o.id), scene), grown: knitted(scene, frame), scale }, poseOf(compiled.objects.get(o.id)!, f, compiled.since));
  const held = (id: string, worn = false) =>
    project.objects.flatMap((o) => {
      const t = compiled.objects.get(o.id);
      return t && holdAt(t, f).holder === id && Boolean(holdAt(t, f).worn) === worn && valueAt(t.visible, f)
        ? [{ id: o.id, ...shown(o, numberAt(t.scale, f)) }]
        : [];
    });
  const actors = [...compiled.actors].map(([id, t]) => {
    const { model, color } = looks.get(id)!;
    const item = models.get(id);
    const { m, me, mount, flip, treadmill } = motion(id, t, compiled, f, scene);
    return {
      id,
      item,
      // Drawn only without `item`. An unknown model is reported by compile, and
      // a draft that still has one shows the main character.
      model: ((originals as readonly string[]).includes(model) ? model : 'dino') as Episode['actor'],
      expression: valueAt(t.expression, f),
      color: shot.characters.find((c) => c.id === id)?.color ?? color,
      position: me.at,
      facing: me.facing,
      scale: me.scale,
      m,
      treadmill,
      town: inTown(scene, id) || treadmill !== null,
      mount,
      flip,
      held: onTray(held(id)),
      worn: held(id, true).filter((o) => o.id !== mount?.on).map((o) => ({ ...o, ...wornBy(fitOf(o, o.item), o.scale, item) })),
      speaking: shot.speaker === id,
      reads: t.acts.some((a) => a.action === 'read' && a.start <= f && f < a.end),
    };
  });
  const objects = project.objects.flatMap((o) => {
    const t = compiled.objects.get(o.id);
    if (!t || !valueAt(t.visible, f)) return [];
    const { holder, at: goal, start, thrown, fell } = holdAt(t, f);
    if (holder) {
      const rider = actors.find((a) => a.mount?.on === o.id);
      if (!rider) return [];
      // Under whoever rides it, where the hips or the feet are.
      const { size, at: on, seat } = rider.mount!;
      const back = seat === undefined ? 0 : rider.m.hip[2] * rider.scale;
      const floor = rider.position[1] - (rider.mount!.deck ?? 0) - rider.mount!.lift;
      const at = outside([-on[0] * size, 0, back - on[2] * size], { at: [rider.position[0], floor, rider.position[2]], facing: rider.facing, scale: 1 });
      return [{ id: o.id, at, facing: rider.facing, tip: 0, rider: rider.id, ...shown(o, size) }];
    }
    const at = fell && f < fell.until ? (goal.map((v, i) => mix(fell.from[i], v, i === 1 ? ((f - start) / (fell.until - start)) ** 2 : (f - start) / (fell.until - start))) as Vec) : goal;
    const flying = thrown && f < thrown.until;
    const item = props.get(o.id);
    const lay = !flying && liesFlat(item) ? layOf(roomOfPieces(piecesOf(o.parts, item))) : undefined;
    const moving = t.plays.some((p) => p.start <= f && f < p.end);
    const thing = { id: o.id, at, ...(moving ? { moving } : {}), facing: radians(o.facing), tip: tipped(o.id, compiled, f), ...shown(o, numberAt(t.scale, f)), ...(lay ? { lay } : {}) };
    const thrower = thrown && f < thrown.until && (compiled.actors.get(thrown.by) ?? compiled.gone.actors.get(thrown.by));
    if (!thrower) return [thing];
    // In the air: from where the hand was when it let go.
    const { m, me } = motion(thrown.by, thrower, compiled, start, scene);
    const from = outside(fromTorso(m.held.at, m.trunk), me);
    const u = (f - start) / (thrown.until - start);
    const arc = 4 * u * (1 - u) * (0.15 + 0.1 * Math.hypot(at[0] - from[0], at[2] - from[2]));
    return [{ ...thing, at: from.map((v, i) => mix(v, at[i], u) + (i === 1 ? arc : 0)) as Vec }];
  });
  return { actors, objects };
}

// A larger object of the scene is worn larger, around the point it is worn at. A
// child's big head wears bigger hats.
function wornBy({ bone, at, scale }: Worn, times: number, item?: CharacterItem): Worn {
  const head = bone === 'head' && item?.model.type === 'look' ? item.model.look.head : 1;
  return { bone, at: at.map((v) => v * head) as Vec, scale: scale * times * head };
}
type Performer = ReturnType<typeof staged>['actors'][number];
// Where the origin of something worn is in the world.
export function wornAt(a: Pick<Performer, 'm' | 'position' | 'facing' | 'scale'>, { bone, at }: Pick<Worn, 'bone' | 'at'>): Vec {
  const turned = bone === 'torso' ? at : turnX(turnY(turnZ(at, a.m.tilt), a.m.headYaw), a.m.pitch);
  const p = bone === 'torso' ? turned : (turned.map((v, k) => v + HEAD_AT[k]) as Vec);
  return outside(fromTorso(p, a.m.trunk), { at: a.position, facing: a.facing, scale: a.scale });
}
// Where the hands carry something. A library prop hangs from its grip.
export function heldAt(a: Pick<Performer, 'm' | 'position' | 'facing' | 'scale'>, o: Pick<Shown, 'item' | 'scale'>): Vec {
  const grip = (o.item?.attach.grip ?? [0, 0, 0]).map((v) => (-v * o.scale) / a.scale) as Vec;
  const [pitch, yaw] = a.m.held.turn;
  const from = turnX(turnY(grip, yaw), pitch);
  return outside(fromTorso(a.m.held.at.map((v, k) => v + from[k]) as Vec, a.m.trunk), { at: a.position, facing: a.facing, scale: a.scale });
}

// The screen of something held, as it is in the world.
function panelInHand(a: Performer, o: Performer['held'][number]): Panel | undefined {
  const { min, max, screen: lit } = roomOf(o);
  // A page has no screen, but it is read the same way.
  const page = o.item?.actions.includes('read') || a.reads;
  const out = !lit && pagesBehind(o.parts, o.item) ? -1 : 1; // the side with the writing
  const screen = lit ?? (page ? { center: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, out < 0 ? min[2] : max[2]] as Vec, size: [max[0] - min[0], max[1] - min[1]] as [number, number] } : undefined);
  if (!screen) return;

  const g = o.item?.attach.grip ?? [0, 0, 0];
  const [pitch, yaw] = a.m.held.turn;
  const world = (p: Vec) => {
    const from = turnX(turnY(p.map((v, k) => ((v - g[k]) * o.scale) / a.scale) as Vec, yaw), pitch);
    return outside(fromTorso(a.m.held.at.map((v, k) => v + from[k]) as Vec, a.m.trunk), { at: a.position, facing: a.facing, scale: a.scale });
  };
  const [x, y, z] = screen.center;
  const center = world([x, y, z]);
  const ahead = world([x, y, z + out]).map((v, k) => v - center[k]);
  return { center, size: screen.size.map((v) => v * o.scale) as [number, number], yaw: Math.atan2(ahead[0], ahead[2]), pitch: Math.atan2(ahead[1], Math.hypot(ahead[0], ahead[2])) };
}

// The front of something with writing or a picture on it, in its own space.
function frontOf({ parts = [], item, lay }: Omit<Shown, 'scale'>) {
  const list = item?.model.type === 'parts' ? item.model.parts : parts;
  const p = list.filter((x) => x.screen || x.text).sort((a, b) => b.size[0] * b.size[1] - a.size[0] * a.size[1])[0];
  if (!p) {
    // A machine delivered as a model file faces +z like everything else.
    const [w, h, d] = item?.model.type === 'gltf' ? item.size : [0, 0, 0];
    return h > 1.5 && h > 0.8 * w && !lay ? { at: [0, h / 2, d / 2] as Vec, way: [0, 0, 1] as Vec } : undefined;
  }
  const [pitch, yaw, roll] = (p.turn ?? [0, 0, 0]).map((d) => radians(d));
  const way = turnY(turnX(turnZ([0, 0, 1], roll), pitch), yaw);
  const at: Vec = [p.at[0], p.at[1] + p.size[1] / 2, p.at[2] + p.size[2] / 2];
  // Lying on its back, what was in front is on top.
  return lay ? { at: [at[0], at[2] + lay[1], lay[2] - at[1]] as Vec, way: [way[0], way[2], -way[1]] as Vec } : { at, way };
}
// The drawn bodies and the pieces of things, for judging a picture.
function measured({ actors, objects }: ReturnType<typeof staged>): Scene {
  const people = new Map(
    actors.map((a): [string, Figure] => {
      const spot = { at: a.position, facing: a.facing, scale: a.scale };
      const head = (at: Vec) => wornAt(a, { bone: 'head', at });
      const [middle, front] = [head([0, 0, 0]), head([0, 0, 1])];
      const { hip } = a.m.trunk;
      const top = fromTorso([0, 0.96, 0], a.m.trunk);
      const body = (p: Vec) => outside(p, spot);
      return [
        a.id,
        {
          head: middle,
          ahead: front.map((v, k) => (v - middle[k]) / a.scale) as Vec,
          face: [[-0.13, 0.02, 0.32], [0.13, 0.02, 0.32], [0, -0.12, 0.32], [0, 0.14, 0.32]].map((p) => head(p as Vec)),
          size: a.scale,
          arms: [-1, 1].map((s) => [body(fromTorso([s * SHOULDER[0], SHOULDER[1], 0], a.m.trunk)), body(a.m.hand(s))]) as [Vec, Vec][],
          trunk: boxOf({ min: [hip[0] - 0.46, Math.min(hip[1], top[1]), Math.min(hip[2], top[2]) - 0.22], max: [hip[0] + 0.46, Math.max(hip[1], top[1]), Math.max(hip[2], top[2]) + 0.22] }, spot),
        },
      ];
    }),
  );
  const items = [
    ...objects.map((o): Item => {
      const front = frontOf(o);
      return {
        id: o.id,
        boxes: boxesOf(o.lay ? laid(piecesOf(o.parts, o.item)) : piecesOf(o.parts, o.item), o),
        ...(front ? { front: { at: outside(front.at, o), way: outside(front.way, { at: [0, 0, 0], facing: o.facing, scale: 1 }) } } : {}),
      };
    }),
    ...actors.flatMap((a) =>
      a.held.map((o): Item => {
        const front = a.reads ? undefined : frontOf(o);
        const page = a.reads ? panelInHand(a, o) : undefined;
        const g = o.item?.attach.grip ?? [0, 0, 0];
        const [pitch, yaw] = a.m.held.turn;
        const spot = { at: a.position, facing: a.facing, scale: a.scale };
        const world = (p: Vec) => {
          const from = turnX(turnY(p.map((v, k) => ((v - g[k]) * o.scale) / a.scale) as Vec, yaw), pitch);
          return outside(fromTorso(a.m.held.at.map((v, k) => v + from[k]) as Vec, a.m.trunk), spot);
        };
        const at = front && world(front.at);
        const out = front && world(front.at.map((v, k) => v + front.way[k]) as Vec);
        return {
          id: o.id,
          holder: a.id,
          boxes: boxesOf(piecesOf(o.parts, o.item), { at: heldAt(a, o), facing: a.facing + yaw, scale: o.scale }),
          ...(page ? { front: { at: page.center, way: [Math.sin(page.yaw) * Math.cos(page.pitch), Math.sin(page.pitch), Math.cos(page.yaw) * Math.cos(page.pitch)] as Vec } } : {}),
          ...(at && out ? { front: { at, way: out.map((v, k) => (v - at[k]) / o.scale) as Vec } } : {}),
        };
      }),
    ),
  ];
  return { people, items };
}
// The scenery as it is drawn for a camera, without the walls it stands behind.
const drawn = new WeakMap<CompiledShot, Map<string, Box[]>>();
function wallsFrom(compiled: CompiledShot, eye: Vec): Box[] {
  const { place } = compiled.shot;
  if (!place) return [];
  const built = stageOf(place);
  const gone = hiddenLayers(built, [eye]);
  const known = drawn.get(compiled) ?? new Map<string, Box[]>();
  drawn.set(compiled, known);
  const key = [...gone].join();
  let found = known.get(key);
  if (!found) {
    const people = [...compiled.actors.values()].map((a) => pointAt(a.position, 0));
    const [x, z] = [0, 2].map((k) => people.reduce((n, p) => n + p[k], 0) / Math.max(1, people.length));
    found = built.solids
      .filter((s) => s.part !== 'room' && !gone.has(s.layer) && !(s.loose && place.cleared?.includes(s.loose)))
      .map(boxOfSolid)
      .filter((b) => Math.hypot(b.x - x, b.z - z) - Math.hypot(b.hx, b.hz) < 18 && Math.max(b.hx, b.hz, (b.y1 - b.y0) / 2) > 0.04 && b.y1 > 0.3);
    known.set(key, found);
  }
  return found;
}

// What the camera sees of the same stage. A shot is framed from several of its
// frames, so each result is kept; it depends only on the project and the frame.
type Views = { stage: Shot['stage']; scene: (f: number) => Scene };
const views = new WeakMap<CompiledShot, Views>();
function viewOf(scene: CompiledScene, compiled: CompiledShot) {
  const known = views.get(compiled);
  if (known) return known;
  const frames = new Map<number, ReturnType<Shot['stage']>>();
  const seen = new Map<number, Scene>();
  const view: Shot['stage'] = (f) => {
    let found = frames.get(f);
    if (!found) {
      const drawing = staged(scene, compiled, f);
      const { actors, objects } = drawing;
      if (compiled.shot.place) seen.set(f, measured(drawing));
      found = {
        people: actors.map((a) => personOf(a)),
        objects: [
          ...objects.map((o) => {
            const it = objectOf(o.id, roomOf(o), o);
            const pieces = o.lay ? undefined : openOf(piecesOf(o.parts, o.item), o);
            return pieces ? { ...it, object: { ...it.object!, pieces } } : it;
          }),
          ...actors.flatMap((a) =>
            // Something held to read is turned towards its holder.
            a.held.map((o) => {
              const it = objectOf(o.id, roomOf(o), { at: heldAt(a, o), facing: a.facing + a.m.held.turn[1], scale: o.scale }, a.id);
              const screen = panelInHand(a, o);
              return screen ? { ...it, object: { ...it.object!, screen } } : it;
            }),
          ),
          ...actors.flatMap((a) =>
            a.worn.map((o) => ({ ...objectOf(o.id, roomOf(o), { at: wornAt(a, o), facing: a.facing, scale: o.scale * a.scale }, a.id), worn: true })),
          ),
        ],
      };
      frames.set(f, found);
    }
    return found;
  };
  const both = { stage: view, scene: (f: number) => (view(f), seen.get(f)!) };
  views.set(compiled, both);
  return both;
}

// Everything visible at one frame, computed from the compiled data alone.
export function evaluate(scene: CompiledScene, frame: number) {
  const { project, shots } = scene;
  const beat = locate(project.shots, frame);
  const compiled = shots[beat.index];
  const { shot, local: f } = beat;
  const { actors, objects } = staged(scene, compiled, f, frame);
  const { stage, scene: seen } = viewOf(scene, compiled);
  const strength = (kind: 'flash' | 'shake') =>
    Math.max(
      0,
      ...compiled.timed.map(({ event, start, end }) =>
        event.do === 'effect' && event.effect === kind && f >= start ? 1 - (f - start) / (end - start) : 0,
      ),
    );
  const since = (kind: 'kick' | 'snap') => {
    const last = compiled.timed.findLast(({ event, start }) => event.do === 'effect' && event.effect === kind && f >= start);
    return last && f - last.start;
  };
  // How far the picture is turned away, going out of one shot and into the next.
  const left = shot.frames - 1 - f;
  const whip =
    shot.enter === 'whip' && f < WHIP ? -((1 - f / WHIP) ** 2) : project.shots[beat.index + 1]?.enter === 'whip' && left < WHIP - 1 ? (1 - left / (WHIP - 1)) ** 2 : 0;
  const { subjects, hide, ...seenBy } = shoot(
    {
      type: shot.camera.type,
      targets: [shot.camera.target ?? []].flat(),
      frames: shot.frames,
      quiet: compiled.quiet,
      stage,
      scenery: () => (shot.place ? stageOf(shot.place).solids : (solids[shot.location] ?? [])),
      ceiling: () => {
        const top = shot.place && stageOf(shot.place).walls.find((w) => w.layer === 'top')?.at[1];
        const people = [0, shot.frames >> 1, shot.frames - 1].flatMap((at) => stage(at).people);
        return top ? top + raisedBy(top, Math.max(1, ...people.map((s) => s.scale))) : Infinity;
      },
      speaker: shot.speaker,
      busy: compiled.timed.flatMap(({ event: e }) => [('who' in e && e.who) || '', 'target' in e && typeof e.target === 'string' ? e.target : '', 'to' in e && typeof e.to === 'string' ? e.to : '']),
      round: Boolean(shot.place),
      ...(shot.place ? { drawn: seen, walls: (eye: Vec) => wallsFrom(compiled, eye) } : {}),
      storefront: shot.location === 'bakery',
    },
    f,
    strength('shake'),
  );
  const camera = jolted(seenBy, { kick: since('kick'), snap: since('snap'), whip });
  return {
    frame,
    beat,
    actors: hide.length ? actors.filter((a) => !hide.includes(a.id)) : actors,
    hidden: actors.filter((a) => hide.includes(a.id)), // there, but out of the camera's way
    objects: hide.length ? objects.filter((o) => !hide.includes(o.id)) : objects,
    labelAt: compiled.labelAt,
    graphicsAt: compiled.graphicsAt,
    flash: strength('flash'),
    whip: Math.abs(whip),
    camera,
    subjects, // who the camera is on; the first is the point of focus
    heads: headBoxes(camera, stage(f).people.filter((p) => !hide.includes(p.id))),
  };
}
export type Snapshot = ReturnType<typeof evaluate>;
