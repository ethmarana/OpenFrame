import { speeds, type Pace } from '../animation/gaits.ts';
import { isGait, library, type ActionName } from '../animation/library.ts';
import { FPS, smooth } from '../timeline.ts';
import type { Word } from '../audio/captions.ts';
import type { Anchor, Expression, SceneEvent, SceneProject, SceneShot } from './schema.ts';

export type Vec = [number, number, number];
// One change to a value, in frames local to the shot. Later segments win.
type Segment<T> = { start: number; end: number; from: T; to: T; pace?: Pace };
export type Track<T> = { initial: T; segments: Segment<T>[] };
export type Hold = { start: number; holder: string | null; at: Vec };
// `start` is negative for an action that began before this shot, and `end` lies past
// the shot for one that runs on after it.
export type Act = {
  start: number;
  end: number;
  action: ActionName;
  pace?: number;
  target?: Vec | string;
  side?: number;
  seat?: number;
  leads?: boolean;
};
export type ActorTrack = {
  position: Track<Vec>;
  facing: Track<number>;
  scale: Track<number>;
  expression: Track<Expression>;
  acts: Act[];
};
export type ObjectTrack = { holds: Hold[]; scale: Track<number>; visible: Track<boolean> };
export type TimedEvent = { event: SceneEvent; start: number; end: number; key?: number }; // `key`: contact or landing
export type CompiledShot = {
  shot: SceneShot;
  actors: Map<string, ActorTrack>;
  objects: Map<string, ObjectTrack>;
  timed: TimedEvent[];
  labelAt?: number;
  graphicsAt: number[]; // start frame of each entry in shot.graphics
  wants: number; // frames needed to finish every action at its natural pace
};
export type CompiledScene = { project: SceneProject; shots: CompiledShot[]; issues: string[]; failed: Failure[]; absent: { line: number; id: string }[] };
// An event that cannot happen. `word` means only its spoken anchor is wrong.
export type Failure = { line: number; event: SceneEvent; word: boolean };

const TURN = 8; // frames
const RISE = { sit: 26, kneel: 22, lie: 34 }; // frames to get up before walking off
const TRANSFER = 18; // frames for a hand-over; ownership changes halfway
const SETTLED = 300; // long enough ago to be sitting still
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
export const valueAt = <T>(t: Track<T>, f: number) => segmentAt(t, f)?.to ?? t.initial;
export const holdAt = (o: ObjectTrack, f: number) => o.holds.findLast((h) => h.start <= f) ?? o.holds[0];
const final = <T>(t: Track<T>) => t.segments.at(-1)?.to ?? t.initial;

// Height of the surface one sits on: the top of the widest part, not of a chair's back.
export function surface(parts: SceneProject['objects'][number]['parts']) {
  const area = (p: (typeof parts)[number]) => p.size[0] * p.size[2];
  const widest = parts.reduce((a, b) => (area(b) > area(a) * 1.05 ? b : a));
  return widest.at[1] + widest.size[1];
}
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

  const places = new Map<string, { at: Vec; facing: number }>(); // by location and character
  const looks = new Map<string, { scale: number; expression: Expression }>();
  const rests = new Map<string, Act>(); // who is sitting, kneeling or lying, by location and character
  let previous: CompiledShot | undefined;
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

  let offset = 0;
  const shots = project.shots.map((shot, line): CompiledShot => {
    const last = shot.frames - 1;
    const here = `Shot ${line + 1}`;
    const complain = (text: string) => void issues.push(`${here}: ${text}`);
    const said = words.filter((w) => w.line === line);
    const base = offset;
    offset += shot.frames;
    // Actions run on through the cuts of one sentence.
    const linked = (n: number) => project.shots[n]?.continues && project.shots[n].location === shot.location;
    let horizon = shot.frames;
    for (let n = line + 1; linked(n); n++) horizon += project.shots[n].frames;
    const before = linked(line) && previous?.shot.location === shot.location ? previous : undefined;

    const actors = new Map<string, ActorTrack>();
    shot.characters.forEach((c, i) => {
      if (!cast.has(c.id)) return complain(`unknown character ${c.id}`);
      if (actors.has(c.id)) return complain(`${c.id} is listed twice`);
      const old = places.get(shot.location + ':' + c.id);
      const look = looks.get(c.id);
      const stayed = !c.at || (old && Math.hypot(c.at[0] - old.at[0], c.at[2] - old.at[2]) < 0.05);
      const resting = rests.get(shot.location + ':' + c.id);
      const acts = (stayed && before?.actors.get(c.id)?.acts.map((a) => ({ ...a, start: a.start - before.shot.frames, end: a.end - before.shot.frames }))) || [];
      if (stayed && resting && !acts.length) acts.push({ ...resting, start: -SETTLED, end: horizon });
      const slot: Vec = [(i - (shot.characters.length - 1) / 2) * 2.1, 0, 0];
      actors.set(c.id, {
        position: track(c.at ?? old?.at ?? slot),
        facing: track(c.facing === undefined ? (old?.facing ?? 0) : (c.facing * Math.PI) / 180),
        scale: track(look?.scale ?? 1),
        expression: track(look?.expression ?? 'neutral'),
        acts,
      });
    });
    // Present means lying in this location or held by someone on stage.
    const objects = new Map<string, ObjectTrack>();
    for (const [id, o] of world) {
      if (o.holder ? actors.has(o.holder) : o.location === shot.location)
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

    const timed: TimedEvent[] = [];
    let wants = 0;
    const ends = new Map<string, number>();
    // Late events are pulled inside the shot so their lasting result still happens.
    const clamp = (f: number) => Math.min(last, Math.max(0, Math.round(f)));
    function resolve(at: Anchor, estimate = true): number | null | undefined {
      if (typeof at === 'number') return clamp(at * FPS);
      if ('fromEnd' in at) return clamp(last - at.fromEnd * FPS);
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
    // The right hand goes to where the object changes hands, and is there when it does.
    function hand(id: string, target: Vec, f: number) {
      const pace = library.reach.key / (TRANSFER / 2);
      actors.get(id)!.acts.push({ start: f, end: Math.min(horizon, f + TRANSFER - 3), action: 'reach', pace, side: -1, target });
    }
    function transfer(object: string, f: number, holder: string | null, at: Vec) {
      const end = Math.min(last, f + TRANSFER);
      objects.get(object)!.holds.push({ start: Math.ceil((f + end) / 2), holder, at });
      return end;
    }

    // Get up first if sitting, kneeling or lying. Returns the frame they are on their feet.
    function rise(id: string, f: number) {
      const { acts } = actors.get(id)!;
      const body = acts.findLast((a) => library[a.action].layer === 'body');
      const down = body && body.end > f && library[body.action].posture;
      if (!down) return f;
      acts.push({ start: f, end: horizon, action: 'stand' });
      return Math.min(last, f + RISE[down]);
    }
    // Walk to within a distance of a point. Returns the frame of arrival.
    function approach(id: string, goal: Vec, gap: number, f: number) {
      const { position } = actors.get(id)!;
      const from = pointAt(position, f);
      const flat = Math.hypot(goal[0] - from[0], goal[2] - from[2]);
      if (Math.abs(flat - gap) < 0.04 || flat < 0.01) return f;
      const start = rise(id, f);
      const to = from.map((v, i) => (i === 1 ? v : v + ((goal[i] - v) * (flat - gap)) / flat)) as Vec;
      const end = Math.max(start + 1, Math.min(last, start + Math.max(10, Math.round((Math.abs(flat - gap) / speeds.walk) * FPS))));
      face(id, goal, start);
      position.segments.push({ start, end, from, to, pace: 'walk' });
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
        return Math.max(f + 1, Math.min(last, f + Math.round(n)));
      };
      switch (e.do) {
        case 'act': {
          const actor = actors.get(e.who)!;
          const { layer, mode, length, target: aims, seat: rest, distance = 1, key } = library[e.action];
          const span = e.seconds ? Math.round(e.seconds * FPS) : length;
          const begin = (id: string, start: number, more: Partial<Act> = {}) => {
            const { acts } = actors.get(id)!;
            const end = e.seconds ? Math.min(horizon, start + span) : horizon;
            // A one-shot action fits the time it is given. The rest repeat or hold.
            const pace = mode === 'once' && e.seconds && e.action !== 'jump' ? Math.min(2, Math.max(0.6, length / span)) : undefined;
            acts.push({ start, end: Math.max(start + 1, end), action: e.action, ...(pace ? { pace } : {}), ...more });
          };
          const place = typeof e.target === 'string' ? spot(e.target, f) : e.target;
          if (e.target && !place) return fail(`${e.target} is not in this shot`);
          // Someone already on their way runs or sneaks there.
          const under = actor.position.segments.at(-1);
          if ((e.action === 'run' || e.action === 'sneak') && under?.start === f) {
            under.pace = e.action;
            return until(under.end - f);
          }
          if (aims === 'partner') {
            const near = (id: string) => Math.hypot(...pointAt(actors.get(id)!.position, f).map((v, i) => v - pointAt(actor.position, f)[i]));
            const others = [...actors.keys()].filter((id) => id !== e.who).sort((a, b) => near(a) - near(b));
            const other = e.target ?? others[0];
            if (typeof other !== 'string' || !actors.has(other) || other === e.who) return fail('needs another character');
            const mate = actors.get(other)!;
            const goal = pointAt(mate.position, last);
            const gap = (distance * (numberAt(actor.scale, f) + numberAt(mate.scale, f))) / 2;
            const start = approach(e.who, goal, gap, f);
            const mine = pointAt(actor.position, start);
            face(e.who, goal, start);
            face(other, mine, f);
            begin(e.who, start, { target: other, leads: true });
            begin(other, start, { target: e.who, leads: false });
            return until(start - f + span);
          }
          if (rest && place) {
            const object = typeof e.target === 'string' ? project.objects.find((o) => o.id === e.target) : undefined;
            const seat = object ? place[1] + surface(object.parts) * numberAt(objects.get(object.id)!.scale, f) : place[1];
            const scale = numberAt(actor.scale, f);
            const angle = numberAt(actor.facing, f);
            // Stand in front of the seat, or at the foot of the bed, and sit back onto it.
            const step = (e.action === 'sit' ? 0.45 : seat > 0.15 ? 1.47 : 0) * scale;
            const start = approach(e.who, [place[0] + step * Math.sin(angle), pointAt(actor.position, f)[1], place[2] + step * Math.cos(angle)], 0, f);
            if (start > f) turn(e.who, angle, start);
            begin(e.who, start === f ? f : Math.min(last, start + 5), { seat: (seat - pointAt(actor.position, f)[1]) / scale });
            return until(start - f + span);
          }
          if (e.target && layer !== 'head') face(e.who, place!, f);
          begin(e.who, f, e.target ? { target: e.target } : {});
          // An open-ended gesture counts as complete once it has read on screen.
          return until(span);
        }
        case 'move': {
          const actor = actors.get(e.who)!;
          const from = pointAt(actor.position, f);
          const target = typeof e.to === 'string' ? spot(e.to, f) : e.to;
          if (!target) return fail(`${e.to} is not in this shot`);
          const flat = Math.hypot(target[0] - from[0], target[2] - from[2]);
          const gap = e.gap ?? (typeof e.to === 'string' ? 1.4 : 0);
          const distance = flat - gap;
          if (distance < 0.01) return (face(e.who, target, f), f);
          const start = rise(e.who, f);
          face(e.who, target, start);
          // "Run" and "move" at the same moment mean running there.
          const { acts } = actor;
          const gait = acts.at(-1);
          const how = e.pace ?? (gait && gait.start === f && (gait.action === 'run' || gait.action === 'sneak') ? gait.action : 'walk');
          if (gait && gait.start === f && isGait(gait.action)) acts.pop();
          const part = distance / flat;
          const to = from.map((v, i) => v + (target[i] - v) * part) as Vec;
          const end = Math.max(start + 1, until(start - f + (e.seconds ? e.seconds * FPS : Math.max(8, (distance / speeds[how]) * FPS))));
          actor.position.segments.push({ start, end, from, to, pace: how });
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
            hand(e.who, at, f);
            until(TRANSFER);
            return transfer(e.object, f, e.who, at);
          }
          if (holder !== e.who) return fail(`${e.who} does not hold ${e.object}`);
          const mine = pointAt(actors.get(e.who)!.position, f);
          if (e.do === 'give') {
            if (!actors.has(e.to) || e.to === e.who) return fail(`cannot give to ${e.to}`);
            face(e.who, pointAt(actors.get(e.to)!.position, f), f);
            face(e.to, mine, f);
            const theirs = pointAt(actors.get(e.to)!.position, f);
            const high = 1.45 * Math.min(numberAt(actors.get(e.who)!.scale, f), numberAt(actors.get(e.to)!.scale, f));
            const between = mine.map((v, i) => (v + theirs[i]) / 2 + (i === 1 ? high : 0)) as Vec;
            hand(e.who, between, f);
            hand(e.to, between, f);
            until(TRANSFER);
            return transfer(e.object, f, e.to, mine);
          }
          const angle = numberAt(actors.get(e.who)!.facing, f);
          if (e.to) face(e.who, e.to, f);
          until(TRANSFER);
          const down: Vec = e.to ?? [mine[0] + 0.8 * Math.sin(angle), mine[1], mine[2] + 0.8 * Math.cos(angle)];
          hand(e.who, down, f);
          return transfer(e.object, f, null, down);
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
    let pending = [...shot.events];
    const names = pending.flatMap((e) => e.id ?? []);
    if (new Set(names).size !== names.length) complain('duplicate event id');
    while (pending.length) {
      let next: SceneEvent | undefined,
        start = Infinity;
      for (const e of pending) {
        const f = resolve(e.at);
        if (f === null) {
          complain(`${e.do} · word not in the caption`);
          failed.push({ line, event: e, word: true });
          pending = pending.filter((x) => x !== e);
        } else if (f !== undefined && f < start) {
          next = e;
          start = f;
        }
      }
      if (!next) {
        if (pending.length) complain('an event waits for one that is missing, failed or circular');
        for (const event of pending) failed.push({ line, event, word: false });
        break;
      }
      const done = next;
      pending = pending.filter((e) => e !== done);
      const end = apply(done, start);
      if (end === null) {
        failed.push({ line, event: done, word: false });
        continue;
      }
      const deed = done.do === 'act' ? actors.get(done.who)?.acts.at(-1) : undefined;
      timed.push({ event: done, start, end, ...(deed && done.do === 'act' && deed.action === done.action ? { key: deed.start + Math.round(library[deed.action].key / (deed.pace ?? 1)) } : {}) });
      if (done.id) ends.set(done.id, end);
    }

    for (const [id, a] of actors) {
      places.set(shot.location + ':' + id, { at: final(a.position), facing: final(a.facing) });
      looks.set(id, { scale: final(a.scale), expression: final(a.expression) });
      const body = a.acts.findLast((x) => library[x.action].layer === 'body');
      if (body && library[body.action].posture && body.end >= shot.frames) rests.set(shot.location + ':' + id, body);
      else rests.delete(shot.location + ':' + id);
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
    previous = { shot, actors, objects, timed, labelAt, graphicsAt, wants };
    return previous;
  });
  return { project, shots, issues, failed, absent };
}
