import { pose } from '../animation/Movement.ts';
import { walk } from '../animation/walk.ts';
import { headBoxes, objectOf, personOf, shoot, solids, type Shot } from '../render/camera.ts';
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
  const clock = compiled.before + f; // steady across the cuts of one take
  const local = act ? f - act.start : clock;
  const m = pose(
    { shot: { action: act?.action ?? 'idle', frames: act ? act.length : frames }, local },
    {
      gait,
      clock,
      hold: carrying(id, compiled, f),
      release: act && act.end < frames ? smooth(clamp((act.end - f) / 8)) : 1,
      expression: valueAt(t.expression, f),
    },
  );
  return { m, treadmill: act?.action === 'treadmill' ? local : null };
}

// What to draw for an object: its own parts, or a prop from the library.
type Shown = { parts?: SceneObject['parts']; item?: PropItem; text?: string; scale: number };
// The room it takes up around its origin. Model files are stood on it.
function roomOf({ parts = [], item }: Shown): { min: Vec; max: Vec; size?: Vec } {
  const list = item?.model.type === 'parts' ? item.model.parts : parts;
  if (list.length) return { ...boundsOf(list), size: item?.size };
  const [w, h, d] = item?.size ?? [1, 1, 1];
  return { min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] };
}

// Who and what is on stage at one frame of a shot.
function staged({ project, models, props }: CompiledScene, compiled: CompiledShot, f: number) {
  const { shot } = compiled;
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
      const people = actors.map((a) => personOf(a));
      found = {
        people,
        objects: [
          ...objects.map((o) => objectOf(o.id, roomOf(o), o.scale, o)),
          ...actors.flatMap((a, i) =>
            // A library prop hangs from its grip.
            a.held.map((o) => objectOf(o.id, roomOf(o), o.scale, { holder: people[i], grip: o.item?.attach.grip })),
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
  const { actors, objects } = staged(scene, compiled, f);
  const stage = viewOf(scene, compiled);
  const strength = (kind: 'flash' | 'shake') =>
    Math.max(
      0,
      ...compiled.timed.map(({ event, start, end }) =>
        event.do === 'effect' && event.effect === kind && f >= start ? 1 - (f - start) / (end - start) : 0,
      ),
    );
  const { subjects, ...camera } = shoot(
    {
      type: shot.camera.type,
      targets: [shot.camera.target ?? []].flat(),
      frames: shot.frames,
      stage,
      scenery: () => solids[shot.location] ?? [],
      storefront: shot.location === 'bakery',
    },
    f,
    strength('shake'),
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
    heads: headBoxes(camera, stage(f).people),
  };
}
export type Snapshot = ReturnType<typeof evaluate>;
