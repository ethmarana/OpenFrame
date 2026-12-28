import { gaitOf } from '../animation/gaits.ts';
import { library, type ActionName } from '../animation/library.ts';
import { perform, type Act } from '../animation/Movement.ts';
import { fromTorso, mix } from '../animation/rig.ts';
import { headBoxes, shoot, type Subject } from '../render/camera.ts';
import { locate, smooth } from '../timeline.ts';
import type { SceneObject, SceneProject } from './schema.ts';
import {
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
  const gait = gaitOf(step.pace ?? 'walk', (f - step.start) / (step.end - step.start), length / numberAt(t.scale, f));
  return { step, length, gait };
};
// Where someone stands. On the way somewhere the feet decide, so they never slide.
function standing(t: ActorTrack, f: number): Spot {
  const way = underway(t, f);
  const scale = numberAt(t.scale, f);
  const at = way
    ? (way.step.from.map((v, i) => v + ((way.step.to[i] - v) * (way.gait.z * scale + way.length)) / way.length) as Vec)
    : pointAt(t.position, f);
  return { at, facing: numberAt(t.facing, f), scale };
}

function motion(id: string, t: ActorTrack, compiled: CompiledShot, f: number, project: SceneProject) {
  const me = standing(t, f);
  // What an action is aimed at, in world space.
  const aim = (action: ActionName, target: Vec | string, from: Spot, at: number): Vec => {
    if (typeof target !== 'string') return target;
    const other = compiled.actors.get(target);
    if (other) {
      const o = standing(other, at);
      return [o.at[0], o.at[1] + 1.9 * o.scale, o.at[2]];
    }
    const object = compiled.objects.get(target)!;
    const hold = holdAt(object, at);
    const holder = hold.holder && compiled.actors.get(hold.holder);
    const base = holder ? outside([-0.6, 1.3, 0.6], standing(holder, at)) : hold.at;
    const parts = project.objects.find((o) => o.id === target)!.parts;
    const [, h, d] = extent({ parts, scale: numberAt(object.scale, at) });
    if (action === 'type') return [base[0], base[1] + 0.05, base[2]];
    if (action !== 'push' && action !== 'pull') return [base[0], base[1] + h / 2, base[2]];
    // The near side of something big, at a height the hands reach.
    const far = Math.hypot(base[0] - from.at[0], base[2] - from.at[2]) || 1;
    const near = Math.max(0, far - d / 2) / far;
    return [mix(from.at[0], base[0], near), base[1] + Math.min(1.45 * from.scale, 0.8 * h), mix(from.at[2], base[2], near)];
  };
  const holding = (at: number) => project.objects.filter((o) => compiled.objects.has(o.id) && holdAt(compiled.objects.get(o.id)!, at).holder === id);
  const acts = t.acts.map(({ target, ...act }): Act => {
    if (target === undefined || f < act.start) return act;
    const other = typeof target === 'string' && library[act.action].target === 'partner' ? compiled.actors.get(target) : undefined;
    if (other) {
      const o = standing(other, f);
      return { ...act, partner: { distance: Math.hypot(o.at[0] - me.at[0], o.at[2] - me.at[2]) / me.scale, scale: o.scale / me.scale } };
    }
    // Choose the hand once, when the action starts, and leave a full one alone.
    const first = Math.max(0, act.start);
    const from = standing(t, first);
    const side = act.side ?? (holding(first).length || inside(aim(act.action, target, from, first), { ...from, facing: segmentAt(t.facing, first)?.to ?? from.facing })[0] >= 0 ? 1 : -1);
    return { ...act, side, target: inside(aim(act.action, target, me, f), me) };
  });
  const way = underway(t, f);
  const turn = segmentAt(t.facing, f);
  const [item] = holding(f);
  const m = perform(acts, f, {
    gait: way ? { ...way.gait, z: 0 } : undefined, // the position already includes its travel
    moving: way ? Math.min(1, (f - way.step.start) / 5, (way.step.end - f) / 5) : 0,
    turning: !way && turn && f < turn.end && Math.abs(turn.to - turn.from) > 0.3 ? (f - turn.start) / (turn.end - turn.start) : 0,
    hold: carrying(id, compiled, f),
    load: item && (extent({ parts: item.parts, scale: numberAt(compiled.objects.get(item.id)!.scale, f) }).map((v) => v / me.scale) as Vec),
    expression: valueAt(t.expression, f),
  });
  const belt = t.acts.findLast((a) => a.start <= f && f < a.end);
  return { m, me, treadmill: belt?.action === 'treadmill' ? f - belt.start : null };
}

// Overall width, height and depth of an object built from parts.
function extent({ parts, scale }: { parts: SceneObject['parts']; scale: number }): Vec {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (const { at, size } of parts)
    [0, 1, 2].forEach((i) => {
      const start = i === 1 ? at[i] : at[i] - size[i] / 2;
      low[i] = Math.min(low[i], start);
      high[i] = Math.max(high[i], start + size[i]);
    });
  return high.map((v, i) => (v - low[i]) * scale) as Vec;
}

// Parts may start above or below an object's origin.
const base = ({ parts, scale }: { parts: SceneObject['parts']; scale: number }) =>
  Math.min(...parts.map((p) => p.at[1])) * scale;

// Everything visible at one frame, computed from the compiled data alone.
export function evaluate({ project, shots }: CompiledScene, frame: number) {
  const beat = locate(project.shots, frame);
  const compiled = shots[beat.index];
  const { shot, local: f } = beat;
  const looks = new Map(project.cast.map((c) => [c.id, c]));
  const held = (id: string) =>
    project.objects.flatMap((o) => {
      const t = compiled.objects.get(o.id);
      return t && holdAt(t, f).holder === id && valueAt(t.visible, f)
        ? [{ id: o.id, parts: o.parts, scale: numberAt(t.scale, f) }]
        : [];
    });
  const actors = [...compiled.actors].map(([id, t]) => {
    const { model, color } = looks.get(id)!;
    const { m, me, treadmill } = motion(id, t, compiled, f, project);
    return {
      id,
      model,
      color: shot.characters.find((c) => c.id === id)?.color ?? color,
      position: me.at,
      facing: me.facing,
      scale: me.scale,
      m,
      treadmill,
      town: project.characterStyle !== 'classic' || model === 'chef' || model === 'dino' || treadmill !== null,
      held: held(id),
      speaking: shot.speaker === id,
    };
  });
  const objects = project.objects.flatMap((o) => {
    const t = compiled.objects.get(o.id);
    if (!t || !valueAt(t.visible, f)) return [];
    const { holder, at } = holdAt(t, f);
    return holder ? [] : [{ id: o.id, parts: o.parts, at, scale: numberAt(t.scale, f) }];
  });
  const locateSubject = (id: string): Subject[] => {
    const object = objects.find((o) => o.id === id);
    if (object)
      return [
        { id, at: [object.at[0], object.at[1] + base(object), object.at[2]], scale: 1, town: false, running: false, object: { size: extent(object) } },
      ];
    const a =
      actors.find((x) => x.id === id) ?? actors.find((x) => x.held.some((o) => o.id === id));
    if (!a) return [];
    const [x, y, z] = a.position;
    const travel = a.m.gait.z * a.scale;
    const item = a.held.find((o) => o.id === id);
    if (item && shot.camera.type === 'insert') {
      return [
        {
          id,
          at: outside(fromTorso(a.m.held.at, a.m.trunk).map((v, i) => v + (i === 1 ? base(item) / a.scale : 0)) as Vec, { at: a.position, facing: a.facing, scale: a.scale }),
          scale: 1,
          town: false,
          running: false,
          object: { size: extent(item), holder: a.id },
        },
      ];
    }
    const lifted = a.treadmill === null ? 0 : 0.19;
    // Sitting back or lying down moves the body away from where the character stood.
    const [ox, oy, oz] = a.m.headOffset,
      [hipX, , hipZ] = a.m.hip;
    const flat = 0.4 * smooth(clamp(-a.m.torso[0] - 0.4));
    const own = { at: [0, 0, 0] as Vec, facing: a.facing, scale: a.scale };
    const middle = outside([hipX + flat * (ox - hipX), 0, hipZ + flat * (oz - hipZ)], own);
    const head = outside([ox, oy, oz], own);
    return [
      {
        id: a.id,
        at: [x + travel * Math.sin(a.facing) + middle[0], y, z + travel * Math.cos(a.facing) + middle[2]],
        scale: a.scale,
        town: a.town,
        running: a.treadmill !== null,
        lift: head[1] + lifted * a.scale,
        drift: [head[0] - middle[0], head[2] - middle[2]],
      },
    ];
  };
  const everyone = actors.map((a) => a.id);
  const subjects = (shot.camera.target ? [shot.camera.target].flat() : everyone).flatMap(locateSubject);
  const strength = (kind: 'flash' | 'shake') =>
    Math.max(
      0,
      ...compiled.timed.map(({ event, start, end }) =>
        event.do === 'effect' && event.effect === kind && f >= start ? 1 - (f - start) / (end - start) : 0,
      ),
    );
  const camera = shoot(
    shot.camera.type,
    beat.u,
    shot.location === 'bakery',
    subjects,
    0.12 * strength('shake'),
    f,
  );
  return {
    beat,
    actors,
    objects,
    labelAt: compiled.labelAt,
    graphicsAt: compiled.graphicsAt,
    flash: strength('flash'),
    camera,
    subjects, // who the camera is on; the first is the point of focus
    heads: headBoxes(camera, everyone.flatMap(locateSubject)),
  };
}
export type Snapshot = ReturnType<typeof evaluate>;
