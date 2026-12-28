import { pose } from '../animation/Movement.ts';
import { walk } from '../animation/walk.ts';
import { headBoxes, shoot, type Subject } from '../render/camera.ts';
import { boundsOf } from '../library/registry.ts';
import type { PropItem } from '../library/schema.ts';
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

// What to draw for an object: its own parts, or a prop from the library.
type Shown = { parts?: SceneObject['parts']; item?: PropItem; text?: string; scale: number };
// Overall width, height and depth.
function extent({ parts = [], item, scale }: Shown): Vec {
  if (item) return item.size.map((v) => v * scale) as Vec;
  if (!parts.length) return [scale, scale, scale];
  const { min, max } = boundsOf(parts);
  return max.map((v, i) => (v - min[i]) * scale) as Vec;
}
// Parts may start above or below an object's origin. Model files are stood on it.
function base({ parts = [], item, scale }: Shown) {
  const list = item?.model.type === 'parts' ? item.model.parts : parts;
  return list.length ? boundsOf(list).min[1] * scale : 0;
}

// Everything visible at one frame, computed from the compiled data alone.
export function evaluate({ project, models, props, shots }: CompiledScene, frame: number) {
  const beat = locate(project.shots, frame);
  const compiled = shots[beat.index];
  const { shot, local: f } = beat;
  const looks = new Map(project.cast.map((c) => [c.id, c]));
  const shown = (o: SceneObject, scale: number): Shown => ({ parts: o.parts, item: props.get(o.id), text: o.text, scale });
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
    const scale = drawnScale(t, f);
    const { m, treadmill } = motion(id, t, compiled, f, scale);
    return {
      id,
      item,
      // Drawn only without `item`. An unknown model is reported by compile, and
      // a draft that still has one shows the main character.
      model: ((originals as readonly string[]).includes(model) ? model : 'dino') as Episode['actor'],
      expression: valueAt(t.expression, f),
      color: shot.characters.find((c) => c.id === id)?.color ?? color,
      position: pointAt(t.position, f),
      facing: numberAt(t.facing, f),
      scale,
      m,
      treadmill,
      town: project.characterStyle !== 'classic' || model === 'chef' || model === 'dino' || item !== undefined || treadmill !== null,
      held: held(id),
      speaking: shot.speaker === id,
    };
  });
  const objects = project.objects.flatMap((o) => {
    const t = compiled.objects.get(o.id);
    if (!t || !valueAt(t.visible, f)) return [];
    const { holder, at } = holdAt(t, f);
    return holder ? [] : [{ id: o.id, at, ...shown(o, numberAt(t.scale, f)) }];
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
      // The raised left hand of the Town rig, turned with the body.
      // A library prop hangs from its grip, so its base is that much further.
      const grip = item.item?.attach.grip ?? [0, 0, 0];
      const [hx, hy, hz] = [-0.72, 1.55, 0.78].map((v, i) => v * a.scale - grip[i] * item.scale);
      const [sin, cos] = [Math.sin(a.facing), Math.cos(a.facing)];
      return [
        {
          id,
          at: [x + hx * cos + hz * sin, y + hy + base(item), z - hx * sin + hz * cos],
          scale: 1,
          town: false,
          running: false,
          object: { size: extent(item), holder: a.id },
        },
      ];
    }
    return [
      {
        id: a.id,
        at: [x + travel * Math.sin(a.facing), y, z + travel * Math.cos(a.facing)],
        scale: a.scale,
        town: a.town,
        running: a.treadmill !== null,
        lift: (a.m.altitude + a.m.bounce + (a.treadmill === null ? 0 : 0.19)) * a.scale,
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
