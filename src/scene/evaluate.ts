import { gaitOf } from '../animation/gaits.ts';
import { library, rocking, type ActionName } from '../animation/library.ts';
import { perform, type Act } from '../animation/Movement.ts';
import { fromTorso, mix } from '../animation/rig.ts';
import { headBoxes, objectOf, personOf, shoot, solids, type Panel, type Shot } from '../render/camera.ts';
import { boundsOf } from '../library/registry.ts';
import type { PropItem, ScreenKind } from '../library/schema.ts';
import { tilesOf } from '../props/tiles.ts';
import type { Tile } from '../props/screens.ts';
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
      if (h.holder !== id) return;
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
const outside = ([x, y, z]: Vec, { at, facing, scale }: Spot): Vec => {
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return [at[0] + scale * (x * cos + z * sin), at[1] + scale * y, at[2] + scale * (z * cos - x * sin)];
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
    if (action !== 'push' && action !== 'pull') return [base[0], base[1] + h / 2, base[2]];
    // The near side of something big, at a height the hands reach.
    const far = Math.hypot(base[0] - from.at[0], base[2] - from.at[2]) || 1;
    const way = Math.atan2(base[0] - from.at[0], base[2] - from.at[2]) - radians(thing.facing);
    const half = Math.min(w / 2 / Math.max(1e-6, Math.abs(Math.sin(way))), d / 2 / Math.max(1e-6, Math.abs(Math.cos(way))));
    const near = Math.max(0, far - half) / far;
    return [mix(from.at[0], base[0], near), base[1] + Math.min(1.45 * from.scale, 0.8 * h), mix(from.at[2], base[2], near)];
  };
  const holding = (at: number) => project.objects.filter((o) => compiled.objects.has(o.id) && holdAt(compiled.objects.get(o.id)!, at).holder === id);
  // Imported and Classic models have no knees: they stay on their feet by the seat or the bed.
  const stiff = models.get(id)?.model.type === 'gltf' || !inTown(scene, id);
  const list = stiff ? t.acts.filter((a) => !library[a.action].posture && a.action !== 'stand') : t.acts;
  const acts = list.map(({ target, seat, size, ...rest }): Act => {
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
  const way = underway(t, f);
  const turn = segmentAt(t.facing, f);
  const [item] = holding(f);
  const m = perform(acts, f, {
    clock: compiled.since + f,
    gait: way ? { ...way.gait, z: 0 } : undefined, // the position already includes its travel
    moving: way ? Math.min(1, (f - way.step.start) / 5, (way.step.end - f) / 5) : 0,
    turning: !way && turn && f < turn.end && Math.abs(turn.to - turn.from) > 0.3 ? (f - turn.start) / (turn.end - turn.start) : 0,
    hold: carrying(id, compiled, f),
    load: item && (sized(item, f).map((v) => v / me.scale) as Vec),
    expression: valueAt(t.expression, f),
  });
  // Someone who grows or shrinks on a seat stays on it: their knees move, not their hips.
  const down = list.findLast((a) => a.size !== undefined && a.start <= f);
  if (down) {
    const slip = -(me.scale - down.size!) * m.hip[2];
    me = { ...me, at: [me.at[0] + slip * Math.sin(me.facing), me.at[1], me.at[2] + slip * Math.cos(me.facing)] };
  }
  const belt = t.acts.findLast((a) => a.start <= f && f < a.end);
  return { m, me, treadmill: belt?.action === 'treadmill' ? f - belt.start : null };
}

// Drawn with the Town body, which can sit and lie down, rather than the Classic one.
const inTown = ({ project, models }: CompiledScene, id: string) => {
  const { model } = project.cast.find((c) => c.id === id)!;
  return project.characterStyle !== 'classic' || model === 'chef' || model === 'dino' || models.has(id);
};

// What to draw for an object: its own parts, or a prop from the library.
type Shown = { parts?: SceneObject['parts']; item?: PropItem; text?: string; screen?: ScreenKind; tiles?: Tile[]; grown?: number; scale: number };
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
function roomOf({ parts = [], item }: Omit<Shown, 'scale'>): Room {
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
  const shown = (o: SceneObject, scale: number): Shown => ({ parts: o.parts, item: props.get(o.id), text: o.text, screen: o.screen, tiles: tilesOf(o, props.get(o.id), scene), grown: knitted(scene, frame), scale });
  const held = (id: string) =>
    project.objects.flatMap((o) => {
      const t = compiled.objects.get(o.id);
      return t && holdAt(t, f).holder === id && valueAt(t.visible, f)
        ? [{ id: o.id, ...shown(o, numberAt(t.scale, f)) }]
        : [];
    });
  const actors = [...compiled.actors].map(([id, t]) => {
    const { model, color } = looks.get(id)!;
    const item = models.get(id);
    const { m, me, treadmill } = motion(id, t, compiled, f, scene);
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
      held: held(id),
      speaking: shot.speaker === id,
    };
  });
  const objects = project.objects.flatMap((o) => {
    const t = compiled.objects.get(o.id);
    if (!t || !valueAt(t.visible, f)) return [];
    const { holder, at, start, thrown } = holdAt(t, f);
    if (holder) return [];
    const thing = { id: o.id, at, facing: radians(o.facing), tip: tipped(o.id, compiled, f), ...shown(o, numberAt(t.scale, f)) };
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

// What the camera sees of the same stage. A shot is framed from several of its
// frames, so each result is kept; it depends only on the project and the frame.
const views = new WeakMap<CompiledShot, Shot['stage']>();
function viewOf(scene: CompiledScene, compiled: CompiledShot) {
  const known = views.get(compiled);
  if (known) return known;
  const frames = new Map<number, ReturnType<Shot['stage']>>();
  const view: Shot['stage'] = (f) => {
    let found = frames.get(f);
    if (!found) {
      const { actors, objects } = staged(scene, compiled, f);
      found = {
        people: actors.map((a) => personOf(a)),
        objects: [
          ...objects.map((o) => objectOf(o.id, roomOf(o), o)),
          ...actors.flatMap((a) =>
            a.held.map((o) => {
              // Where the hands carry it. A library prop hangs from its grip.
              const hand = outside(fromTorso(a.m.held.at, a.m.trunk), { at: a.position, facing: a.facing, scale: a.scale });
              const grip = (o.item?.attach.grip?.[1] ?? 0) * o.scale;
              return objectOf(o.id, roomOf(o), { at: [hand[0], hand[1] - grip, hand[2]], facing: a.facing, scale: o.scale }, a.id);
            }),
          ),
        ],
      };
      frames.set(f, found);
    }
    return found;
  };
  views.set(compiled, view);
  return view;
}

// Everything visible at one frame, computed from the compiled data alone.
export function evaluate(scene: CompiledScene, frame: number) {
  const { project, shots } = scene;
  const beat = locate(project.shots, frame);
  const compiled = shots[beat.index];
  const { shot, local: f } = beat;
  const { actors, objects } = staged(scene, compiled, f, frame);
  const stage = viewOf(scene, compiled);
  const strength = (kind: 'flash' | 'shake') =>
    Math.max(
      0,
      ...compiled.timed.map(({ event, start, end }) =>
        event.do === 'effect' && event.effect === kind && f >= start ? 1 - (f - start) / (end - start) : 0,
      ),
    );
  const { subjects, hide, ...camera } = shoot(
    {
      type: shot.camera.type,
      targets: [shot.camera.target ?? []].flat(),
      frames: shot.frames,
      quiet: compiled.quiet,
      stage,
      scenery: () => (shot.place ? stageOf(shot.place).solids : (solids[shot.location] ?? [])),
      round: Boolean(shot.place),
      storefront: shot.location === 'bakery',
    },
    f,
    strength('shake'),
  );
  return {
    frame,
    beat,
    actors: hide.length ? actors.filter((a) => !hide.includes(a.id)) : actors,
    objects,
    labelAt: compiled.labelAt,
    graphicsAt: compiled.graphicsAt,
    flash: strength('flash'),
    camera,
    subjects, // who the camera is on; the first is the point of focus
    heads: headBoxes(camera, stage(f).people.filter((p) => !hide.includes(p.id))),
  };
}
export type Snapshot = ReturnType<typeof evaluate>;
