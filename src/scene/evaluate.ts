import { pose } from '../animation/Movement.ts';
import { walk } from '../animation/walk.ts';
import { locate, smooth, type Shot } from '../timeline.ts';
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

function motion(id: string, t: ActorTrack, compiled: CompiledShot, f: number, scale: number) {
  const { frames } = compiled.shot;
  const act = t.acts.findLast((a) => a.start <= f && f < a.end);
  const step = segmentAt(t.position, f);
  let gait;
  if (step && f < step.end) {
    const length = Math.hypot(step.to[0] - step.from[0], step.to[2] - step.from[2]) / scale;
    // The track already moves the body, so drop the gait's own travel.
    gait = { ...walk((f - step.start) / (step.end - step.start), length), z: 0 };
  }
  const local = act ? f - act.start : f;
  const m = pose(
    { shot: { action: act?.action ?? 'idle', frames: act ? act.end - act.start : frames }, local },
    {
      gait,
      clock: f,
      hold: carrying(id, compiled, f),
      release: act && act.end < frames ? smooth(clamp((act.end - f) / 8)) : 1,
      expression: valueAt(t.expression, f),
    },
  );
  return { m, treadmill: act?.action === 'treadmill' ? local : null };
}

export const VIEW = { fov: 36, aspect: 9 / 16 };
const halfWidth = Math.tan((VIEW.fov * Math.PI) / 360) * VIEW.aspect;

function shoot(mode: Shot['camera'], u: number, bakery: boolean, subjects: Subject[], shake: number, f: number) {
  const ease = smooth(u);
  const n = Math.max(1, subjects.length);
  const [tx, ty, tz] = [0, 1, 2].map((i) => subjects.reduce((v, s) => v + s.at[i], 0) / n);
  const size = subjects.length ? Math.max(...subjects.map((s) => s.scale)) : 1;
  const town = subjects[0]?.town ?? false;
  const running = subjects.some((s) => s.running);
  const [x, y, distance, target] = {
    wide: [0.92 - 0.84 * ease, 1.61, 8.48, 1.39],
    push: [0.21, 1.86, 6.86 - 1.44 * ease, 1.76],
    close: [-0.17, 2.08, 4.62 - 0.24 * ease, 2.01],
    orbit: [-2.4 + 4.8 * ease, 1.49, 7.48, 1.39],
    pull: [0.14 + 0.94 * ease, 1.62 + 0.86 * ease, 6.16 + 2.63 * ease, 1.5],
  }[mode];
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
type Subject = { at: Vec; scale: number; town: boolean; running: boolean };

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
    const scale = numberAt(t.scale, f);
    const { m, treadmill } = motion(id, t, compiled, f, scale);
    return {
      id,
      model,
      color: shot.characters.find((c) => c.id === id)?.color ?? color,
      position: pointAt(t.position, f),
      facing: numberAt(t.facing, f),
      scale,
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
  const ids = shot.camera.target ? [shot.camera.target].flat() : actors.map((a) => a.id);
  const subjects = ids.flatMap((id): Subject[] => {
    const object = objects.find((o) => o.id === id);
    if (object) return [{ at: object.at, scale: 1, town: false, running: false }];
    const a =
      actors.find((x) => x.id === id) ?? actors.find((x) => x.held.some((o) => o.id === id));
    if (!a) return [];
    const [x, y, z] = a.position;
    const travel = a.m.gait.z * a.scale;
    return [
      {
        at: [x + travel * Math.sin(a.facing), y, z + travel * Math.cos(a.facing)],
        scale: a.scale,
        town: a.town,
        running: a.treadmill !== null,
      },
    ];
  });
  const strength = (kind: 'flash' | 'shake') =>
    Math.max(
      0,
      ...compiled.timed.map(({ event, start, end }) =>
        event.do === 'effect' && event.effect === kind && f >= start ? 1 - (f - start) / (end - start) : 0,
      ),
    );
  return {
    beat,
    actors,
    objects,
    labelAt: compiled.labelAt,
    flash: strength('flash'),
    camera: shoot(
      shot.camera.type,
      beat.u,
      shot.location === 'bakery',
      subjects,
      0.12 * strength('shake'),
      f,
    ),
  };
}
export type Snapshot = ReturnType<typeof evaluate>;
