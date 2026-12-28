import { findCharacter, findProp, projectLibrary, statureOf } from '../library/registry.ts';
import type { CharacterItem, PropItem } from '../library/schema.ts';
import { actors as originals, FPS, smooth } from '../timeline.ts';
import type { Word } from '../audio/captions.ts';
import type { Anchor, Expression, SceneEvent, SceneProject, SceneShot } from './schema.ts';

export type Vec = [number, number, number];
// One change to a value, in frames local to the shot. Later segments win.
type Segment<T> = { start: number; end: number; from: T; to: T };
export type Track<T> = { initial: T; segments: Segment<T>[] };
export type Hold = { start: number; holder: string | null; at: Vec };
// `length` is how long the gesture would run undisturbed. It sets the pace, so a
// gesture looks the same on both sides of a cut.
type Act = { start: number; end: number; length: number; action: Extract<SceneEvent, { do: 'act' }>['action'] };
export type ActorTrack = {
  position: Track<Vec>;
  facing: Track<number>;
  scale: Track<number>; // as the scene asks
  stature: number; // the model's own height, which multiplies it
  expression: Track<Expression>;
  acts: Act[];
};
export type ObjectTrack = { holds: Hold[]; scale: Track<number>; visible: Track<boolean> };
export type TimedEvent = { event: SceneEvent; start: number; end: number };
export type CompiledShot = {
  shot: SceneShot;
  actors: Map<string, ActorTrack>;
  objects: Map<string, ObjectTrack>;
  timed: TimedEvent[];
  labelAt?: number;
  graphicsAt: number[]; // start frame of each entry in shot.graphics
  before: number; // frames since this unbroken take began, in earlier shots
  wants: number; // frames needed to finish every action at its natural pace
};
export type CompiledScene = {
  project: SceneProject;
  models: Map<string, CharacterItem>; // library characters by cast id; the original models have none
  props: Map<string, PropItem>; // library props by object id
  shots: CompiledShot[];
  issues: string[];
  failed: Failure[];
  absent: { line: number; id: string }[];
};
// An event that cannot happen. `word` means only its spoken anchor is wrong.
export type Failure = { line: number; event: SceneEvent; word: boolean };

const WALK_SPEED = 1.6; // units per second
const TURN = 8; // frames
const TRANSFER = 18; // frames for a hand-over; ownership changes halfway
const track = <T>(initial: T): Track<T> => ({ initial, segments: [] });
export function segmentAt<T>({ segments }: Track<T>, f: number) {
  let found: Segment<T> | undefined;
  for (const s of segments) if (s.start <= f) found = s;
  return found;
}
const progress = (s: Segment<unknown>, f: number) => Math.min(1, Math.max(0, (f - s.start) / (s.end - s.start)));
export function numberAt(t: Track<number>, f: number) {
  const s = segmentAt(t, f);
  return s ? s.from + (s.to - s.from) * smooth(progress(s, f)) : t.initial;
}
export function pointAt(t: Track<Vec>, f: number): Vec {
  const s = segmentAt(t, f);
  if (!s) return t.initial;
  const u = progress(s, f);
  return u === 1 ? s.to : (s.from.map((v, i) => v + (s.to[i] - v) * u) as Vec);
}
// The size a character is drawn at. Feet, sound, camera and captions all use it.
export const drawnScale = (a: ActorTrack, f: number) => numberAt(a.scale, f) * a.stature;
export const valueAt = <T>(t: Track<T>, f: number) => segmentAt(t, f)?.to ?? t.initial;
export const holdAt = (o: ObjectTrack, f: number) => o.holds.findLast((h) => h.start <= f) ?? o.holds[0];
// The same change seen from a shot that starts `by` frames later.
const shifted = <T>({ initial, segments }: Track<T>, by: number): Track<T> => ({
  initial,
  segments: segments.map((s) => ({ ...s, start: s.start - by, end: s.end - by })),
});
const later = (a: ActorTrack, by: number): ActorTrack => ({
  position: shifted(a.position, by),
  facing: shifted(a.facing, by),
  scale: shifted(a.scale, by),
  stature: a.stature,
  expression: shifted(a.expression, by),
  acts: a.acts.map((x) => ({ ...x, start: x.start - by, end: x.end - by })),
});
const final = <T>(t: Track<T>) => t.segments.at(-1)?.to ?? t.initial;

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Words come from narration. Without it a word is placed by its share of the shot.
function spoken(shot: SceneShot, words: Word[], word: number | string) {
  const written = shot.caption.trim().split(/\s+/).filter(Boolean);
  const list = words.length ? words.map((w) => w.w) : written;
  const index = typeof word === 'number' ? word : list.findIndex((w) => plain(w) === plain(word));
  if (index < 0 || index >= list.length) return null;
  return { seconds: words[index]?.s, share: index / list.length };
}

// Turn a project into per-shot tracks. State flows from shot to shot here, once,
// so any frame can later be evaluated alone and in any order.
export function compile(project: SceneProject, words: Word[] = []): CompiledScene {
  const issues: string[] = [];
  const failed: Failure[] = [];
  const absent: CompiledScene['absent'] = []; // speakers and camera targets that are not there
  const cast = new Set(project.cast.map((c) => c.id));
  const things = new Set(project.objects.map((o) => o.id));
  if (cast.size + things.size !== new Set([...cast, ...things]).size)
    issues.push('A character and an object share an id');
  if (cast.size !== project.cast.length) issues.push('Duplicate character id');
  if (things.size !== project.objects.length) issues.push('Duplicate object id');

  const library = projectLibrary(project.library);
  if (new Set(project.library?.map((i) => i.id)).size !== (project.library?.length ?? 0))
    issues.push('Two saved models in this project share an id');
  const models: CompiledScene['models'] = new Map();
  for (const { id, model } of project.cast) {
    const item = findCharacter(library, model);
    if (item) models.set(id, item);
    else if (!(originals as readonly string[]).includes(model))
      issues.push(`Character ${id} uses "${model}", which is not in the library`);
  }
  const props: CompiledScene['props'] = new Map();
  for (const { id, prop } of project.objects) {
    if (prop === undefined) continue;
    const item = findProp(library, prop);
    if (item) props.set(id, item);
    else issues.push(`Object ${id} uses "${prop}", which is not a prop in the library`);
  }

  const places = new Map<string, { at: Vec; facing: number }>(); // by location and character
  const looks = new Map<string, { scale: number; expression: Expression }>();
  const world = new Map(
    project.objects.map((o) => {
      if (o.holder && !cast.has(o.holder)) issues.push(`Object ${o.id}: unknown holder ${o.holder}`);
      return [
        o.id,
        {
          location: o.location ?? project.shots[0].location,
          holder: o.holder ?? null,
          at: o.at ?? ([0, 0, 0] as Vec),
          scale: 1,
          visible: true,
        },
      ];
    }),
  );

  // A shot that `continues` in the same place is one take filmed from another
  // angle: whatever was under way when the cut came carries on.
  const joined = (line: number) => {
    const [a, b] = [project.shots[line - 1], project.shots[line]];
    return Boolean(a && b?.continues && a.location === b.location);
  };
  type Late = { event: SceneEvent; line: number; start?: number };
  let take: { frames: number; shot: CompiledShot; ends: Map<string, number>; late: Late[] } | null = null;

  let offset = 0;
  const shots = project.shots.map((shot, line): CompiledShot => {
    const last = shot.frames - 1;
    const before = joined(line) ? take : null;
    // Frames of the same take after this shot. Actions may run on into them.
    let rest = 0;
    for (let i = line + 1; joined(i); i++) rest += project.shots[i].frames;
    const here = `Shot ${line + 1}`;
    const complain = (text: string) => void issues.push(`${here}: ${text}`);
    const said = words.filter((w) => w.line === line);
    const base = offset;
    offset += shot.frames;

    const actors = new Map<string, ActorTrack>();
    shot.characters.forEach((c, i) => {
      if (!cast.has(c.id)) return complain(`unknown character ${c.id}`);
      if (actors.has(c.id)) return complain(`${c.id} is listed twice`);
      const old = places.get(shot.location + ':' + c.id);
      const look = looks.get(c.id);
      const slot: Vec = [(i - (shot.characters.length - 1) / 2) * 2.1, 0, 0];
      const running = c.at === undefined && c.facing === undefined && before?.shot.actors.get(c.id);
      if (running) return void actors.set(c.id, later(running, before!.frames));
      actors.set(c.id, {
        position: track(c.at ?? old?.at ?? slot),
        facing: track(c.facing === undefined ? (old?.facing ?? 0) : (c.facing * Math.PI) / 180),
        scale: track(look?.scale ?? 1),
        stature: statureOf(models.get(c.id)),
        expression: track(look?.expression ?? 'neutral'),
        acts: [],
      });
    });
    // Present means lying in this location or held by someone on stage.
    const objects = new Map<string, ObjectTrack>();
    for (const [id, o] of world) {
      const running = before?.shot.objects.get(id);
      if (running)
        objects.set(id, {
          holds: running.holds.map((h) => ({ ...h, start: h.start - before!.frames })),
          scale: shifted(running.scale, before!.frames),
          visible: shifted(running.visible, before!.frames),
        });
      else if (o.holder ? actors.has(o.holder) : o.location === shot.location)
        objects.set(id, {
          holds: [{ start: -Infinity, holder: o.holder, at: o.at }],
          scale: track(o.scale),
          visible: track(o.visible),
        });
    }
    const spot = (id: string, f: number): Vec | null => {
      const actor = actors.get(id);
      if (actor) return pointAt(actor.position, f);
      const object = objects.get(id);
      if (!object) return null;
      const { holder, at } = holdAt(object, f);
      return holder ? spot(holder, f) : at;
    };
    for (const id of [shot.speaker, shot.camera.target].flat())
      if (id && !spot(id, 0)) {
        complain(`${id} is not in this shot`);
        absent.push({ line, id });
      }

    // Everything already under way keeps its place in time, before this shot began.
    const timed: TimedEvent[] = (before?.shot.timed ?? [])
      .map((t) => ({ ...t, start: t.start - before!.frames, end: t.end - before!.frames }))
      .filter((t) => t.end > 0);
    let wants = before ? before.shot.wants - before.frames : 0;
    const ends = new Map([...(before?.ends ?? [])].map(([id, end]) => [id, end - before!.frames]));
    // Late events are pulled inside the shot so their lasting result still happens.
    const clamp = (f: number) => Math.min(last + rest, Math.max(0, Math.round(f)));
    function resolve(at: Anchor, estimate = true): number | null | undefined {
      if (typeof at === 'number') return clamp(at * FPS);
      if ('fromEnd' in at) return Math.min(last, clamp(last - at.fromEnd * FPS));
      if ('after' in at) {
        const end = ends.get(at.after);
        return end === undefined ? undefined : clamp(end + (at.offset ?? 0) * FPS);
      }
      const word = spoken(shot, said, at.word);
      if (!word) return null;
      if (word.seconds === undefined && !estimate) return undefined;
      const f = word.seconds === undefined ? word.share * shot.frames : Math.ceil(word.seconds * FPS) - base;
      return clamp(f + (at.offset ?? 0) * FPS);
    }

    function face(id: string, target: Vec, f: number) {
      const actor = actors.get(id)!;
      const [x, , z] = pointAt(actor.position, f);
      if (Math.hypot(target[0] - x, target[2] - z) < 0.01) return;
      turn(id, Math.atan2(target[0] - x, target[2] - z), f);
    }
    function turn(id: string, angle: number, f: number) {
      const { facing } = actors.get(id)!;
      const from = numberAt(facing, f);
      const delta = angle - from;
      const to = from + Math.atan2(Math.sin(delta), Math.cos(delta)); // shortest way round
      if (Math.abs(to - from) > 1e-6) facing.segments.push({ start: f, end: f + TURN, from, to });
    }
    function transfer(object: string, f: number, holder: string | null, at: Vec) {
      const end = Math.min(last + rest, f + TRANSFER);
      objects.get(object)!.holds.push({ start: Math.ceil((f + end) / 2), holder, at });
      return end;
    }

    // Apply one event and return the frame it completes, or null if it is impossible.
    function apply(e: SceneEvent, f: number): number | null {
      const fail = (text: string) => (complain(`${e.do} · ${text}`), null);
      if ('who' in e && !actors.has(e.who)) return fail(`${e.who} is not on stage`);
      // Events tied to the end move with it, so they must not push it further away.
      const free = typeof e.at === 'object' && 'fromEnd' in e.at;
      const until = (n: number) => {
        if (!free) wants = Math.max(wants, f + Math.round(n) + 6);
        return Math.max(f + 1, Math.min(last + rest, f + Math.round(n)));
      };
      switch (e.do) {
        case 'act': {
          const { acts } = actors.get(e.who)!;
          const previous = acts.at(-1);
          if (previous) acts[acts.length - 1] = { ...previous, end: Math.min(previous.end, f) };
          const stop = shot.frames + rest;
          const end = Math.max(f + 1, e.seconds ? Math.min(stop, f + Math.round(e.seconds * FPS)) : stop);
          acts.push({ start: f, end, length: end - f, action: e.action });
          // An open-ended gesture counts as complete once it has read on screen.
          return until(e.seconds ? e.seconds * FPS : e.action === 'jump' ? 35 : 45);
        }
        case 'move': {
          const actor = actors.get(e.who)!;
          const from = pointAt(actor.position, f);
          const target = typeof e.to === 'string' ? spot(e.to, f) : e.to;
          if (!target) return fail(`${e.to} is not in this shot`);
          face(e.who, target, f);
          const flat = Math.hypot(target[0] - from[0], target[2] - from[2]);
          const gap = e.gap ?? (typeof e.to === 'string' ? 1.4 : 0);
          const distance = flat - gap;
          if (distance < 0.01) return f;
          const part = distance / flat;
          const to = from.map((v, i) => v + (target[i] - v) * part) as Vec;
          const end = until(e.seconds ? e.seconds * FPS : Math.max(8, (distance / WALK_SPEED) * FPS));
          actor.position.segments.push({ start: f, end, from, to });
          return end;
        }
        case 'face': {
          const target = typeof e.to === 'string' && e.to !== 'camera' ? spot(e.to, f) : e.to;
          if (!target) return fail(`${e.to} is not in this shot`);
          if (typeof target === 'string') turn(e.who, 0, f);
          else face(e.who, target, f);
          return until(TURN);
        }
        case 'take':
        case 'give':
        case 'put': {
          const object = objects.get(e.object);
          if (!object) return fail(`${e.object} is not in this shot`);
          // Judge ownership after hand-overs already under way.
          const { holder, at } = object.holds.at(-1)!;
          if (e.do === 'take') {
            if (holder) return fail(`${e.object} is held by ${holder}`);
            face(e.who, at, f);
            until(TRANSFER);
          return transfer(e.object, f, e.who, at);
          }
          if (holder !== e.who) return fail(`${e.who} does not hold ${e.object}`);
          const mine = pointAt(actors.get(e.who)!.position, f);
          if (e.do === 'give') {
            if (!actors.has(e.to) || e.to === e.who) return fail(`cannot give to ${e.to}`);
            face(e.who, pointAt(actors.get(e.to)!.position, f), f);
            face(e.to, mine, f);
            until(TRANSFER);
            return transfer(e.object, f, e.to, mine);
          }
          const angle = numberAt(actors.get(e.who)!.facing, f);
          if (e.to) face(e.who, e.to, f);
          until(TRANSFER);
          return transfer(e.object, f, null, e.to ?? [
            mine[0] + 0.8 * Math.sin(angle),
            mine[1],
            mine[2] + 0.8 * Math.cos(angle),
          ]);
        }
        case 'set': {
          const actor = actors.get(e.target);
          const target = actor ?? objects.get(e.target);
          if (!target) return fail(`${e.target} is not in this shot`);
          if (actor ? e.visible !== undefined : e.expression !== undefined)
            return fail(actor ? 'visible applies to objects' : 'expression applies to characters');
          const end = until((e.seconds ?? 0.5) * FPS);
          if (e.scale !== undefined)
            target.scale.segments.push({ start: f, end, from: numberAt(target.scale, f), to: e.scale });
          const swap = <T>(t: Track<T>, to: T) =>
            t.segments.push({ start: f, end: f + 1, from: valueAt(t, f), to });
          if (actor && e.expression) swap(actor.expression, e.expression);
          const object = objects.get(e.target);
          if (object && e.visible !== undefined) swap(object.visible, e.visible);
          return e.scale === undefined ? f : end;
        }
        case 'sound':
          return f;
        case 'effect':
          return until((e.seconds ?? 0.4) * FPS);
      }
    }

    // Always apply the earliest event whose start is known. An `after` start is
    // never earlier than its dependency, so state is complete when it is read.
    // An event due after the cut waits for the next shot of the take.
    for (const e of shot.events) if (e.id) ends.delete(e.id);
    let pending: Late[] = [
      ...(before?.late ?? []).map((x) => ({ ...x, start: x.start === undefined ? undefined : x.start - before!.frames })),
      ...shot.events.map((event) => ({ event, line })),
    ];
    const names = shot.events.flatMap((e) => e.id ?? []);
    if (new Set(names).size !== names.length) complain('duplicate event id');
    const late: Late[] = [];
    while (pending.length) {
      let next: Late | undefined,
        start = Infinity;
      for (const x of pending) {
        const f = x.start ?? resolve(x.event.at);
        if (f === null) {
          complain(`${x.event.do} · word not in the caption`);
          failed.push({ line, event: x.event, word: true });
          pending = pending.filter((y) => y !== x);
        } else if (f !== undefined && f < start) {
          next = x;
          start = f;
        }
      }
      if (next && start > last && rest) {
        // Everything else that is known comes later still.
        for (const x of pending) late.push({ ...x, start: x.start ?? resolve(x.event.at) ?? undefined });
        break;
      }
      if (!next) {
        if (pending.length) complain('an event waits for one that is missing, failed or circular');
        for (const x of pending) failed.push({ line: x.line, event: x.event, word: false });
        break;
      }
      const done = next;
      pending = pending.filter((x) => x !== done);
      const end = apply(done.event, start);
      if (end === null) {
        failed.push({ line: done.line, event: done.event, word: false });
        continue;
      }
      timed.push({ event: done.event, start, end });
      if (done.event.id) ends.set(done.event.id, end);
    }

    for (const [id, a] of actors) {
      places.set(shot.location + ':' + id, { at: final(a.position), facing: final(a.facing) });
      looks.set(id, { scale: final(a.scale), expression: final(a.expression) });
    }
    for (const [id, o] of objects) {
      const { holder, at } = o.holds.at(-1)!;
      world.set(id, {
        location: shot.location,
        holder,
        at,
        scale: final(o.scale),
        visible: final(o.visible),
      });
    }
    // Before narration is timed, labels simply show from the start.
    const labelAt = shot.labelAt === undefined ? undefined : (resolve(shot.labelAt, false) ?? undefined);
    const graphicsAt = (shot.graphics ?? []).map((g) => resolve(g.at) ?? 0);
    const compiled = { shot, actors, objects, timed, labelAt, graphicsAt, wants, before: before ? before.shot.before + before.frames : 0 };
    take = rest ? { frames: shot.frames, shot: compiled, ends, late } : null;
    // The last shot of a take waits for its actions; the ones before are cut on words.
    return rest ? { ...compiled, wants: 0 } : compiled;
  });
  return { project, models, props, shots, issues, failed, absent };
}
