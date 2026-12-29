import { speeds, type Pace } from '../animation/gaits.ts';
import { isGait, library as moves, standOff, type ActionName } from '../animation/library.ts';
import { findCharacter, findProp, projectLibrary, statureOf } from '../library/registry.ts';
import type { CharacterItem, PropItem } from '../library/schema.ts';
import { carries, type Move } from '../animation/moves.ts';
import { actors as originals, FPS, smooth } from '../timeline.ts';
import { tilesOf } from '../props/tiles.ts';
import { PAN } from '../render/camera.ts';
import type { Word } from '../audio/captions.ts';
import { spotsOf } from '../places/registry.ts';
import { attention, bodyTurns, type Focus } from './attention.ts';
import { bodyOf, boxesOfThing, deskAt, groundLevel, groundOf, settle, spread, type Land } from './placement.ts';
import { findPlaces, floorOf, type PlacedProject, type PlacedShot } from './places.ts';
import { boxOf, covers, laid, liesFlat, outside, piecesOf, reachOf, roomOfPieces } from './shape.ts';
import type { Anchor, Expression, SceneEvent, SceneProject, SceneShot } from './schema.ts';

export type Vec = [number, number, number];
// One change to a value, in frames local to the shot. Later segments win.
type Segment<T> = { start: number; end: number; from: T; to: T; pace?: Pace };
export type Track<T> = { initial: T; segments: Segment<T>[] };
// `thrown` is on its way through the air from someone's hand to `at`.
// `worn` is on the holder's body instead of in their hand.
// `fell` has lost what it stood on, and drops from there to `at`.
export type Hold = { start: number; holder: string | null; worn?: boolean; at: Vec; thrown?: { by: string; until: number }; fell?: { from: Vec; until: number } };
// `start` is negative for an action that began before this shot, and `end` lies past
// the shot for one that runs on after it.
export type Act = {
  start: number;
  end: number;
  action: ActionName;
  pace?: number;
  target?: Vec | string;
  side?: number;
  seat?: number; // height of the seat above the ground, in world units
  look?: Vec; // where on its target the eyes go, when that is not the middle
  upright?: boolean; // sits up a little for a high table
  desk?: number; // height of the table in front of a seat, at scale 1
  size?: number; // how large the character was on sitting down
  leads?: boolean;
  on?: string; // the object sat or lain on
  move?: Move; // what a `custom` action does
};
// Who or what the script asks someone to look at, from a frame on.
export type Heed = { start: number; target?: Vec | string };
export type ActorTrack = {
  position: Track<Vec>;
  facing: Track<number>;
  scale: Track<number>; // as the scene asks
  stature: number; // the model's own height, which multiplies it
  expression: Track<Expression>;
  acts: Act[];
  heeds: Heed[];
  focus: Focus[]; // what has their attention, worked out from all of the shot
};
export type Playing = { start: number; end: number; move: Move };
export type ObjectTrack = { holds: Hold[]; scale: Track<number>; visible: Track<boolean>; plays: Playing[] };
export type TimedEvent = { event: SceneEvent; start: number; end: number; key?: number }; // `key`: contact or landing
export type CompiledShot = {
  shot: PlacedShot;
  // Whoever this sentence left behind at a cut. They are not drawn, but an action
  // that runs on may still be aimed at them.
  gone: { actors: Map<string, ActorTrack>; objects: Map<string, ObjectTrack> };
  since: number; // frames the sentence had been running when this shot began
  actors: Map<string, ActorTrack>;
  objects: Map<string, ObjectTrack>;
  timed: TimedEvent[];
  labelAt?: number;
  graphicsAt: number[]; // start frame of each entry in shot.graphics
  quiet: number; // frame at which the last word ends; 0 when nobody speaks
  wants: number; // frames needed to finish every action at its natural pace
};
export type CompiledScene = {
  project: PlacedProject;
  models: Map<string, CharacterItem>; // library characters by cast id; the original models have none
  props: Map<string, PropItem>; // library props by object id
  shots: CompiledShot[];
  issues: string[];
  failed: Failure[];
  absent: { line: number; id: string }[];
  notes: string[]; // playable, but probably not what was meant
};
// An event that cannot happen. `word` means only its spoken anchor is wrong.
export type Failure = { line: number; event: SceneEvent; word: boolean };

const TURN = 8, // frames for a small turn
  ROUND = 22; // and to turn right round
const RISE = { sit: 26, kneel: 22, lie: 34 }; // frames to get up before walking off
const TRANSFER = 18; // frames for a hand-over; ownership changes halfway
const SETTLED = 300; // long enough ago to be sitting still
// Actions that are simply under way when a shot opens on them.
const ready = new Set<ActionName>(['read', 'phone', 'type', 'carry']);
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
const final = <T>(t: Track<T>) => t.segments.at(-1)?.to ?? t.initial;

// Height of the surface one sits on: the top of the widest part, not of a chair's back.
export function surface(parts: NonNullable<SceneProject['objects'][number]['parts']>) {
  const area = (p: (typeof parts)[number]) => p.size[0] * p.size[2];
  if (!parts.length) return 0;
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
// It is done once to learn where everyone goes, and again with people and objects
// moved out of each other's way.
export function compile(source: SceneProject, words: Word[] = [], { place = true } = {}): CompiledScene {
  const { project, issues } = findPlaces(source);
  const draft = assemble(project, words, issues);
  if (!place || (!project.objects.length && draft.shots.every((s) => s.actors.size < 2))) return draft;
  const apart = spread(draft);
  const { project: placed, land } = settle(apart === project ? draft : assemble(apart, words, issues));
  return assemble(placed, words, issues, land);
}
function assemble(project: PlacedProject, words: Word[], found: readonly string[], land?: Land): CompiledScene {
  const issues = [...found];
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
  const written = new Map((project.moves ?? []).map((m) => [m.id, m]));
  if (written.size !== (project.moves?.length ?? 0)) issues.push('Two moves share an id');
  const props: CompiledScene['props'] = new Map();
  for (const { id, prop } of project.objects) {
    if (prop === undefined) continue;
    const item = findProp(library, prop);
    if (item) props.set(id, item);
    else issues.push(`Object ${id} uses "${prop}", which is not a prop in the library`);
  }

  const places = new Map<string, { at: Vec; facing: number }>(); // by location and character
  const looks = new Map<string, { scale: number; expression: Expression }>();
  const rests = new Map<string, Act>(); // who is sitting, kneeling or lying, by location and character
  const flights = new Map<string, Act[]>(); // moves of their own that go on, in frames of the video
  const chores = new Map<string, Act>(); // knitting goes on from shot to shot, like the seat it is done on
  // Tracks of everyone seen since the sentence began, and the frame they count from.
  const running = new Map<string, { track: ActorTrack; at: number }>();
  const kept = new Map<string, { track: ObjectTrack; at: number }>();
  const notes: string[] = [];
  let opened = 0; // frame the sentence began
  // Events of this sentence that are due after a cut, when each named one ends, and
  // the frame by which everything has finished. All in frames of the whole video.
  type Late = { event: SceneEvent; line: number; start?: number };
  let late: Late[] = [];
  const ended = new Map<string, number>();
  let underway: TimedEvent[] = [];
  let owed = 0;
  const fetching = new Map<string, number>(); // who is on their way to something in reach of their hands, and until when
  const world = new Map(
    project.objects.map((o) => {
      const holder = o.holder ?? o.wornBy ?? null;
      if (holder && !cast.has(holder)) issues.push(`Object ${o.id}: unknown holder ${holder}`);
      return [
        o.id,
        {
          location: o.location ?? project.shots[0].location,
          holder,
          worn: o.wornBy !== undefined,
          at: o.at ?? ([0, 0, 0] as Vec),
          scale: 1,
          visible: true,
          plays: [] as Playing[],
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
    // Moves and actions run on through the cuts of one sentence.
    const linked = (n: number) => project.shots[n]?.continues && project.shots[n].location === shot.location;
    let horizon = shot.frames;
    for (let n = line + 1; linked(n); n++) horizon += project.shots[n].frames;
    if (!shot.continues || project.shots[line - 1]?.location !== shot.location) {
      running.clear();
      kept.clear();
      ended.clear();
      late = [];
      underway = [];
      owed = opened = base;
      fetching.clear();
    }

    // An earlier track of this sentence, counted from the start of this shot.
    const later = <T>(t: Track<T>, at: number): Track<T> => ({
      ...t,
      segments: t.segments.map((s) => ({ ...s, start: s.start - base + at, end: s.end - base + at })),
    });
    const laterActor = ({ track: t, at }: { track: ActorTrack; at: number }): ActorTrack => ({
      ...t,
      position: later(t.position, at),
      facing: later(t.facing, at),
      scale: later(t.scale, at),
      expression: later(t.expression, at),
      acts: t.acts.map((a) => ({ ...a, start: a.start - base + at, end: a.end - base + at })),
      heeds: t.heeds.map((h) => ({ ...h, start: h.start - base + at })),
    });
    const laterObject = ({ track: t, at }: { track: ObjectTrack; at: number }): ObjectTrack => ({
      scale: later(t.scale, at),
      visible: later(t.visible, at),
      plays: t.plays.map((p) => ({ ...p, start: p.start - base + at, end: p.end - base + at })),
      holds: t.holds.map((h) => ({ ...h, start: h.start - base + at, ...(h.thrown ? { thrown: { ...h.thrown, until: h.thrown.until - base + at } } : {}), ...(h.fell ? { fell: { ...h.fell, until: h.fell.until - base + at } } : {}) })),
    });

    const actors = new Map<string, ActorTrack>();
    shot.characters.forEach((given, i) => {
      let c = given;
      if (!cast.has(c.id)) return complain(`unknown character ${c.id}`);
      if (actors.has(c.id)) return complain(`${c.id} is listed twice`);
      // On a seat the feet stand in front of it.
      let onSeat: Act | undefined;
      if (c.seat) {
        const { at, pose } = c.seat;
        const floor = floorOf(c.seat);
        const size = (looks.get(c.id)?.scale ?? 1) * statureOf(models.get(c.id));
        const step = standOff(pose, (at[1] - floor) / size) * size;
        const angle = ((c.facing ?? 0) * Math.PI) / 180;
        onSeat = { start: -SETTLED, end: horizon, action: pose === 'lie' ? 'lie' : 'sit', seat: at[1] - floor, size };
        c = { ...c, at: [at[0] + step * Math.sin(angle), floor, at[2] + step * Math.cos(angle)] };
      }
      const old = places.get(shot.location + ':' + c.id);
      const look = looks.get(c.id);
      const run = running.get(c.id);
      const near = (at?: Vec) => at && c.at && Math.hypot(c.at[0] - at[0], c.at[2] - at[2]) < 0.05;
      const stayed = !c.at || near(old?.at) || near(run?.track.position.initial);
      const going = stayed && run ? laterActor(run) : undefined;
      const moving = going?.position.segments.some((s) => s.end > 0);
      const resting = rests.get(shot.location + ':' + c.id);
      const acts = going?.acts ?? [];
      if (stayed && resting && !acts.length) {
        acts.push({ ...resting, start: -SETTLED, end: horizon });
        const chore = chores.get(shot.location + ':' + c.id);
        if (chore) acts.push({ ...chore, start: -SETTLED, end: horizon });
      }
      else if (onSeat && !acts.length) acts.push(onSeat);
      if (stayed && !going) for (const x of flights.get(shot.location + ':' + c.id) ?? []) acts.push({ ...x, start: x.start - base, end: x.end - base });
      const slot: Vec = [(i - (shot.characters.length - 1) / 2) * 2.1, 0, 0];
      actors.set(c.id, {
        position: going?.position ?? track(land && !c.seat && (c.at || !old) ? [(c.at ?? slot)[0], groundLevel(shot, c.at ?? slot), (c.at ?? slot)[2]] : (c.at ?? old?.at ?? slot)),
        facing: going && (moving || c.facing === undefined) ? going.facing : track(c.facing === undefined ? (old?.facing ?? 0) : (c.facing * Math.PI) / 180),
        scale: going?.scale ?? track(look?.scale ?? 1),
        stature: statureOf(models.get(c.id)),
        expression: track(look?.expression ?? 'neutral'),
        acts,
        heeds: going?.heeds ?? [],
        focus: [],
      });
    });
    // Present means lying in this location or held by someone on stage.
    const objects = new Map<string, ObjectTrack>();
    for (const [id, o] of world) {
      if (!(o.holder ? actors.has(o.holder) : o.location === shot.location)) continue;
      const before = kept.get(id);
      objects.set(
        id,
        before
          ? laterObject(before)
          : { holds: [{ start: -Infinity, holder: o.holder, worn: o.worn, at: o.at }], scale: track(o.scale), visible: track(o.visible), plays: o.plays.map((p) => ({ ...p, start: p.start - base, end: p.end - base })) },
      );
    }
    const gone: CompiledShot['gone'] = { actors: new Map(), objects: new Map() };
    for (const [id, run] of running) if (!actors.has(id)) gone.actors.set(id, laterActor(run));
    for (const [id, was] of kept) if (!objects.has(id)) gone.objects.set(id, laterObject(was));
    // The size of a character as drawn, and where the ground is under them.
    const sizeOf = (id: string, f: number) => drawnScale(actors.get(id)!, f);
    // Named spots of the place, such as sofa_1.
    let named: ReturnType<typeof spotsOf> | undefined;
    const placeSpot = (id: string) => (shot.place ? (named ??= spotsOf(shot.place)).find((s) => s.name === id) : undefined);
    const spot = (id: string, f: number): Vec | null => {
      const actor = actors.get(id);
      if (actor) return pointAt(actor.position, f);
      const object = objects.get(id);
      if (!object) return placeSpot(id)?.at ?? null;
      const { holder, at } = holdAt(object, f);
      return holder ? spot(holder, f) : at;
    };
    // Someone can also speak from a tile of a class on a screen.
    const calling = (id: string) => project.objects.some((o) => objects.has(o.id) && tilesOf(o, props.get(o.id), { project, models })?.some((t) => t.id === id));
    for (const id of [shot.speaker && !actors.has(shot.speaker) && calling(shot.speaker) ? undefined : shot.speaker, shot.camera.target].flat())
      if (id && ((!actors.has(id) && !objects.has(id)) || !spot(id, 0))) {
        complain(`${id} is not in this shot`);
        absent.push({ line, id });
      }

    // Nobody just sits in a rocking chair.
    function eased(e: SceneEvent): SceneEvent {
      const rocks = e.do === 'act' && e.action === 'sit' && typeof e.target === 'string' && props.get(e.target)?.actions.includes('rock');
      return rocks ? { ...e, action: 'rock' } : e;
    }
    // Whoever sits down where they already are, as the shot opens, is seated by then.
    for (const e of shot.events.map(eased)) {
      if (e.do !== 'act' || typeof e.at !== 'number' || e.at > 0.2 || !moves[e.action].seat || typeof e.target !== 'string') continue;
      const actor = actors.get(e.who);
      const object = project.objects.find((o) => o.id === e.target);
      if (!actor || actor.position.segments.length || actor.acts.length || !object || !objects.has(object.id) || holdAt(objects.get(object.id)!, 0).holder) continue;
      const mine = actor.position.initial;
      const { at, angle } = seatOf(object, e.who, 0);
      if (Math.hypot(at[0] - mine[0], at[2] - mine[2]) > 1.4) continue;
      const size = sizeOf(e.who, 0),
        height = Math.max(0, at[1] - mine[1]);
      const step = standOff(e.action, height / size) * size;
      actor.position.initial = [at[0] + step * Math.sin(angle), mine[1], at[2] + step * Math.cos(angle)];
      actor.facing = track(angle);
      actor.acts.push({ start: -SETTLED, end: horizon, action: e.action, seat: height, size, on: object.id });
    }

    const timed: TimedEvent[] = underway.map((t) => ({ ...t, start: t.start - base, end: t.end - base })).filter((t) => t.end > 0);
    let wants = owed - base;
    // Everything may run on past the cuts, up to the end of the sentence.
    const limit = horizon - 1;
    for (const e of shot.events) if (e.id) ended.delete(e.id);
    // Late events are pulled inside the sentence so their lasting result still happens.
    const clamp = (f: number) => Math.min(limit, Math.max(0, Math.round(f)));
    function resolve(at: Anchor, estimate = true): number | null | undefined {
      if (typeof at === 'number') return clamp(at * FPS);
      if ('fromEnd' in at) return Math.min(last, clamp(last - at.fromEnd * FPS));
      if ('after' in at) {
        const end = ended.get(at.after);
        return end === undefined ? undefined : clamp(end - base + (at.offset ?? 0) * FPS);
      }
      const word = spoken(shot, said, at.word);
      if (!word) return null;
      if (word.seconds === undefined && !estimate) return undefined;
      const f = word.seconds === undefined ? word.share * shot.frames : Math.ceil(word.seconds * FPS) - base;
      return clamp(f + (at.offset ?? 0) * FPS);
    }

    // On a seat only the head and shoulders turn, or the back of the chair would end up in front.
    // `company` is another person: like actors on a stage, two who talk stand a little
    // open to the audience, and their heads and eyes do the rest.
    function face(id: string, target: Vec, f: number, company = false) {
      const actor = actors.get(id)!;
      const body = actor.acts.findLast((a) => a.start <= f && f < a.end && moves[a.action].layer === 'body');
      if (body?.seat !== undefined && !actor.position.segments.some((s) => s.end > f)) {
        return Math.min(limit, f + TURN);
      }
      const [x, , z] = pointAt(actor.position, f);
      if (Math.hypot(target[0] - x, target[2] - z) < 0.01) return f;
      const way = Math.atan2(target[0] - x, target[2] - z);
      return turn(id, company && shot.place ? way - Math.sign(way) * Math.min(0.55, Math.abs(way)) : way, f);
    }
    // Behind a wide row of screens nobody's face can be seen from the front, so
    // whoever sits there looks at the outer one, on the side nearer the audience.
    function edgeOf(id: string, who: string, f: number): Vec | undefined {
      const item = props.get(id);
      const o = project.objects.find((x) => x.id === id);
      const hold = objects.has(id) ? holdAt(objects.get(id)!, f) : undefined;
      if (!item || !o || !hold || hold.holder || item.size[0] < 2.6 || item.size[1] < 1.8) return;
      const [x, y, z] = outside([0.42 * item.size[0], 1.7, 0], { at: hold.at, facing: ((o.facing ?? 0) * Math.PI) / 180, scale: 1 });
      const [x2, , z2] = outside([-0.42 * item.size[0], 1.7, 0], { at: hold.at, facing: ((o.facing ?? 0) * Math.PI) / 180, scale: 1 });
      return z2 > z + 0.1 ? [x2, y, z2] : [x, y, z];
    }
    function turn(id: string, angle: number, f: number) {
      const { facing } = actors.get(id)!;
      const from = numberAt(facing, f);
      const delta = angle - from;
      const to = from + Math.atan2(Math.sin(delta), Math.cos(delta)); // shortest way round
      if (Math.abs(to - from) < 1e-6) return f;
      // At a cut they already face the right way. Otherwise a big turn takes longer.
      if (f <= 2) {
        facing.initial = to;
        facing.segments = [];
        return f;
      }
      const end = f + Math.max(TURN, Math.round((ROUND * Math.abs(to - from)) / Math.PI));
      facing.segments.push({ start: f, end, from, to });
      return end;
    }
    // The right hand goes to where the object changes hands, and is there when it does.
    function hand(id: string, target: Vec, f: number) {
      const pace = moves.reach.key / (TRANSFER / 2);
      actors.get(id)!.acts.push({ start: f, end: Math.min(horizon, f + TRANSFER - 3), action: 'reach', pace, side: -1, target });
    }
    function transfer(object: string, f: number, holder: string | null, at: Vec, worn = false) {
      const end = Math.max(f, Math.min(limit, f + TRANSFER));
      const { holds } = objects.get(object)!;
      const start = Math.ceil((f + end) / 2);
      const { holder: before, at: from } = holds.at(-1)!;
      holds.push({ start, holder, at, ...(worn ? { worn } : {}) });
      if (!before) topple(object, from, start);
      return end;
    }
    // Take away what something stands on, and it falls to whatever is below.
    function topple(object: string, from: Vec, f: number) {
      if (!land) return;
      const roomAt = (id: string, at: Vec) => {
        const o = project.objects.find((x) => x.id === id)!;
        const item = props.get(id);
        const list = piecesOf(o.parts, item);
        return boxOf(roomOfPieces(liesFlat(item) ? laid(list) : list), { at, facing: ((o.facing ?? 0) * Math.PI) / 180, scale: numberAt(objects.get(id)!.scale, f) });
      };
      const under = roomAt(object, from);
      for (const [id, o] of objects) {
        const { holder, at, thrown } = o.holds.at(-1)!;
        if (id === object || holder || thrown || !valueAt(o.visible, f)) continue;
        const box = roomAt(id, at);
        if (box.y0 < 0.15 || box.y0 < under.y0 + 0.1 || box.y0 > under.y1 + 0.1 || !covers(under, box.x, box.z)) continue;
        const to = resting(id, at, f);
        const down = at[1] - to[1];
        if (down < 0.05) continue;
        o.holds.push({ start: f, holder: null, at: to, fell: { from: at, until: f + Math.max(3, Math.round(Math.sqrt(down / 6) * FPS)) } });
        topple(id, at, f);
      }
    }

    // Where something put down or thrown comes to rest, clear of all that is there.
    function resting(object: string, at: Vec, f: number) {
      const own = project.objects.find((o) => o.id === object)!;
      const others = project.objects.flatMap((o) => {
        const t = objects.get(o.id);
        const hold = t && o.id !== object && valueAt(t.visible, f) ? t.holds.at(-1)! : undefined;
        return hold && !hold.holder ? [{ object: o, at: hold.at, scale: numberAt(t!.scale, f) }] : [];
      });
      return land ? land(own, at, shot, others, [...actors.keys()].flatMap((id) => bodyOf({ actors }, id, f))) : at;
    }

    // Get up first if sitting, kneeling or lying. Returns the frame they are on their feet.
    function rise(id: string, f: number) {
      const { acts } = actors.get(id)!;
      const body = acts.findLast((a) => moves[a.action].layer === 'body');
      const down = body && body.end > f && moves[body.action].posture;
      if (!down) return f;
      acts.push({ start: f, end: horizon, action: 'stand' });
      return Math.min(limit, f + RISE[down]);
    }
    const level = (at: Vec): Vec => (land ? [at[0], groundLevel(shot, at), at[2]] : at);
    // How far someone can go in a direction before there is furniture in front of them.
    function room(id: string, from: Vec, [dx, dz]: number[], far: number, f: number) {
      if (!land || far <= 0) return far;
      const size = sizeOf(id, f);
      const boxes = [...groundOf(shot).fixed, ...project.objects.flatMap((o) => {
        const hold = objects.has(o.id) && valueAt(objects.get(o.id)!.visible, f) ? holdAt(objects.get(o.id)!, f) : undefined;
        return hold && !hold.holder ? boxesOfThing({ list: piecesOf(o.parts, props.get(o.id)), at: hold.at, facing: ((o.facing ?? 0) * Math.PI) / 180, scale: numberAt(objects.get(o.id)!.scale, f) }) : [];
      })].filter((b) => b.y1 > from[1] + 0.3 && b.y0 < from[1] + 2 * size);
      const hit = (d: number) => boxes.some((b) => covers(b, from[0] + dx * d, from[2] + dz * d, 0.44 * size));
      let was = hit(0);
      for (let d = 0; d < far; d += 0.06) {
        const now = hit(d);
        if (now && !was) return Math.max(0, d - 0.06);
        was = now;
      }
      return far;
    }
    // Walk to within a distance of a point. Returns the frame of arrival.
    function approach(id: string, goal: Vec, gap: number, f: number, short = false) {
      const { position } = actors.get(id)!;
      const from = pointAt(position, f);
      const flat = Math.hypot(goal[0] - from[0], goal[2] - from[2]);
      if (Math.abs(flat - gap) < 0.04 || flat < 0.01) return f;
      const start = rise(id, f);
      const way = [(goal[0] - from[0]) / flat, (goal[2] - from[2]) / flat];
      const far = short ? room(id, from, way, flat - gap, f) : flat - gap;
      if (Math.abs(far) < 0.04) return f;
      const to = level([from[0] + way[0] * far, from[1], from[2] + way[1] * far]);
      const end = Math.max(start + 1, Math.min(limit, start + Math.max(10, Math.round((Math.abs(far) / speeds.walk) * FPS))));
      turn(id, Math.atan2(goal[0] - from[0], goal[2] - from[2]), start);
      position.segments.push({ start, end, from, to, pace: 'walk' });
      return end;
    }

    // Whoever is out of reach of something goes up to it first.
    function near(id: string, goal: Vec, most: number, gap: number, f: number, standing = false) {
      const walk = actors.get(id)!.position.segments.at(-1);
      if (walk && walk.end > f) f = Math.max(f, Math.min(walk.end, limit - TRANSFER));
      const [x, , z] = pointAt(actors.get(id)!.position, f);
      const size = sizeOf(id, f);
      const far = Math.hypot(goal[0] - x, goal[2] - z);
      if (far <= most * size || (standing && actors.get(id)!.acts.some((a) => a.seat !== undefined && a.start <= f && f < a.end))) return f;
      const free = room(id, [x, pointAt(actors.get(id)!.position, f)[1], z], [(goal[0] - x) / far, (goal[2] - z) / far], far - gap * size, f);
      const there = approach(id, goal, gap * size, f, standing || most > 2 || far - free < 1.4 * most * size);
      // Hurry when there is too little time left to arrive and still use the hands.
      const way = actors.get(id)!.position.segments.at(-1)!;
      const by = Math.max(way.start + 8, limit - TRANSFER - 2);
      if (way.end !== there || there <= by) {
        fetching.set(id, base + there + TRANSFER);
        return there;
      }
      fetching.set(id, base + by + TRANSFER);
      if ((Math.hypot(way.to[0] - way.from[0], way.to[2] - way.from[2]) * FPS) / (by - way.start) > 1.3 * speeds.walk) way.pace = 'run';
      return (way.end = by);
    }
    // A point under someone's chin, where the hands go to put something on.
    function chest(id: string, f: number): Vec {
      const { position, facing } = actors.get(id)!;
      const [x, y, z] = pointAt(position, f),
        size = sizeOf(id, f),
        angle = numberAt(facing, f);
      return [x + 0.4 * size * Math.sin(angle), y + 1.75 * size, z + 0.4 * size * Math.cos(angle)];
    }
    // How far an object reaches from its middle towards someone.
    function halfOf(id: string, at: Vec, from: Vec, f: number) {
      const o = project.objects.find((x) => x.id === id);
      if (!o || !objects.has(id)) return 0;
      const box = boxOf(roomOfPieces(piecesOf(o.parts, props.get(id))), { at, facing: ((o.facing ?? 0) * Math.PI) / 180, scale: numberAt(objects.get(id)!.scale, f) });
      const far = Math.hypot(at[0] - from[0], at[2] - from[2]) || 1;
      return reachOf(box, (at[0] - from[0]) / far, (at[2] - from[2]) / far);
    }

    // The middle of a seat, its height and the way it faces. A wide one has two places.
    function seatOf(o: SceneProject['objects'][number], who: string, f: number): { at: Vec; angle: number } {
      const { at } = holdAt(objects.get(o.id)!, f);
      const scale = numberAt(objects.get(o.id)!.scale, f);
      const angle = ((o.facing ?? 0) * Math.PI) / 180;
      const item = props.get(o.id);
      const put = ([x, y, z]: Vec): Vec => [
        at[0] + scale * (x * Math.cos(angle) + z * Math.sin(angle)),
        at[1] + scale * y,
        at[2] + scale * (z * Math.cos(angle) - x * Math.sin(angle)),
      ];
      const [x, y, z] = item ? (item.attach.seat ?? [0, item.size[1], 0]) : [0, surface(o.parts ?? []), 0];
      const wide = item?.size[0] ?? 0;
      if (!item?.attach.seat || wide < 3) return { at: put([x, y, z]), angle };
      const mine = pointAt(actors.get(who)!.position, f);
      const taken = (p: Vec) => [...actors].some(([id, a]) => id !== who && Math.hypot(final(a.position)[0] - p[0], final(a.position)[2] - p[2]) < 1);
      const away = (p: Vec) => Math.hypot(p[0] - mine[0], p[2] - mine[2]);
      const places = [-1, 1].map((d) => put([x + (d * wide) / 4, y, z])).sort((a, b) => away(a) - away(b));
      return { at: places.find((p) => !taken(p)) ?? places[0], angle };
    }
    // What leaves a throwing hand flies to its target. A character catches it.
    function launch(who: string, f: number, target?: Vec | string) {
      // Only what can be seen in the hand, the last thing picked up first.
      const found = [...objects].filter(([, o]) => o.holds.at(-1)!.holder === who && !o.holds.at(-1)!.worn && valueAt(o.visible, f)).sort((a, b) => b[1].holds.at(-1)!.start - a[1].holds.at(-1)!.start || 0)[0];
      const at = pointAt(actors.get(who)!.position, f);
      const angle = final(actors.get(who)!.facing);
      const catcher = typeof target === 'string' && actors.has(target) ? target : undefined;
      const goal = (typeof target === 'string' ? spot(target, f) : target) ?? [at[0] + 3 * Math.sin(angle), at[1], at[2] + 3 * Math.cos(angle)];
      const far = Math.hypot(goal[0] - at[0], goal[2] - at[2]);
      if (!found || found[1].holds.at(-1)!.worn) return;
      const near = (0.62 * (catcher ? sizeOf(catcher, f) : 0)) / Math.max(far, 0.01);
      let down: Vec = [goal[0] + (at[0] - goal[0]) * near, goal[1] + (catcher ? 1.4 * sizeOf(catcher, f) : 0), goal[2] + (at[2] - goal[2]) * near];
      if (!catcher) down = resting(found[0], down, f);
      const { holds } = found[1];
      f = Math.max(f, holds.at(-1)!.start); // not before it has been caught itself
      const until = Math.min(limit, f + Math.round(Math.max(8, Math.min(36, far * 4))));
      // Too late to see it fly: it has arrived by the end.
      if (until - f < 4) return void holds.push({ start: Math.max(limit, holds.at(-1)!.start), holder: catcher ?? null, at: catcher ? goal : down });
      holds.push({ start: f, holder: null, at: down, thrown: { by: who, until } });
      if (!catcher) return;
      holds.push({ start: until, holder: catcher, at: goal });
      const ready = Math.max(0, until - moves.catch.key);
      face(catcher, at, ready);
      actors.get(catcher)!.acts.push({ start: ready, end: horizon, action: 'catch' });
    }

    // Apply one event and return the frame it completes, or null if it is impossible.
    function apply(given: SceneEvent, f: number): number | null {
      const e = eased(given);
      const fail = (text: string) => (complain(`${e.do} · ${text}`), null);
      if ('who' in e && !actors.has(e.who)) return fail(`${e.who} is not on stage`);
      // Events tied to the end move with it, so they must not push it further away.
      const free = typeof e.at === 'object' && 'fromEnd' in e.at;
      const until = (n: number, need = n) => {
        if (!free) wants = Math.max(wants, f + Math.round(need) + 6);
        return Math.max(f + 1, Math.min(limit, f + Math.round(n)));
      };
      switch (e.do) {
        case 'act': {
          const actor = actors.get(e.who)!;
          const { layer, mode, length, target: aims, seat: rest, distance = 1, key } = moves[e.action];
          const span = e.seconds ? Math.round(e.seconds * FPS) : length;
          const begin = (id: string, start: number, more: Partial<Act> = {}) => {
            const { acts } = actors.get(id)!;
            const end = e.seconds ? Math.min(horizon, start + span) : horizon;
            // A one-shot action fits the time it is given. The rest repeat or hold.
            // Hands that meet stay together for as long as the sentence lasts.
            const long = e.action === 'handshake' && !e.seconds ? Math.max(span, Math.min(length / 0.55, horizon - start)) : span;
            const pace = mode === 'once' && (e.seconds || long > span) && e.action !== 'jump' ? Math.min(2, Math.max(0.55, length / long)) : undefined;
            // Reading or typing as the shot opens has been going on for a while.
            const under = start <= 2 && ready.has(e.action) ? 24 : 0;
            acts.push({ start: start - under, end: Math.max(start + 1, end), action: e.action, ...(pace ? { pace } : {}), ...more });
          };
          if (rest && typeof e.target === 'string' && actors.has(e.target))
            return fail(`${e.who} cannot ${e.action} on ${e.target}, who is a character; give a seat, a bed or a point`);
          if (moves[e.action].needs === 'object' && ![...objects.values()].some((o) => holdAt(o, f).holder === e.who || o.holds.at(-1)!.holder === e.who))
            notes.push(`${here}: ${e.who} has nothing in hand to ${e.action}`);
          // Sit down first, then type.
          const chair = e.action === 'type' && actor.acts.findLast((a) => a.seat !== undefined && a.start > f);
          if (chair) f = Math.min(limit, chair.start + 18);
          // First have it in hand, then use it.
          if (moves[e.action].needs === 'object' && ![...objects.values()].some((o) => holdAt(o, f).holder === e.who && !holdAt(o, f).worn)) {
            const coming = [...objects.values()].map((o) => o.holds.at(-1)!).find((h) => h.holder === e.who && !h.worn && h.start > f);
            if (coming) f = Math.min(limit, coming.start + 3);
          }
          // Too far away to touch: go up to it.
          if (e.action === 'reach' && typeof e.target === 'string' && objects.has(e.target)) f = near(e.who, spot(e.target, f)!, 1.6, 1, f);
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
            const [one, two] = [sizeOf(e.who, f), sizeOf(other, f)];
            const ratio = Math.max(one, two) / Math.min(one, two);
            const hug = e.action === 'hug';
            if (ratio > (hug ? 2 : 1.7)) return fail(`${e.who} and ${other} are too different in size for a ${e.action}`);
            const goal = pointAt(mate.position, limit);
            // The taller one of an uneven pair bends down, which takes some room.
            const gap = ((distance * (one + two)) / 2) * (hug || ratio < 1.2 ? 1 : 1.15);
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
            const known = typeof e.target === 'string' && !object ? placeSpot(e.target) : undefined;
            const seat = object ? seatOf(object, e.who, f) : { at: place, angle: known ? (known.facing * Math.PI) / 180 : numberAt(actor.facing, f) };
            const scale = sizeOf(e.who, f);
            const { angle } = seat;
            const floor = pointAt(actor.position, f)[1];
            const height = Math.max(0, seat.at[1] - floor);
            // Stand in front of the seat, or at the foot of the bed, and sit back onto it.
            const step = standOff(e.action, height / scale) * scale;
            const start = approach(e.who, [seat.at[0] + step * Math.sin(angle), floor, seat.at[2] + step * Math.cos(angle)], 0, f);
            turn(e.who, angle, start);
            // Already rocking in it: the chair keeps its swing.
            if (e.action === 'rock' && object && actor.acts.findLast((a) => a.on && a.start < f)?.on === object.id) return until(span);
            begin(e.who, start === f ? f : Math.min(limit, start + 5), { seat: height, size: scale, ...(object ? { on: object.id } : {}) });
            return until(start - f + span);
          }
          if (e.target && layer !== 'head') face(e.who, place!, f, typeof e.target === 'string' && actors.has(e.target) && !['throw', 'push', 'pull', 'reach', 'point'].includes(e.action));
          const look = typeof e.target === 'string' ? edgeOf(e.target, e.who, f) : undefined;
          begin(e.who, f, e.target ? { target: e.target, ...(look ? { look } : {}) } : {});
          if (e.action === 'look' && e.target) actor.heeds.push({ start: f, target: e.target });
          if (e.action === 'throw') launch(e.who, f + key, e.target);
          // An open-ended gesture counts as complete once it has read on screen. It
          // keeps going under the next line, so nobody has to wait for all of it.
          return until(span, mode === 'once' || e.seconds ? span : Math.min(span, 24));
        }
        case 'move': {
          const actor = actors.get(e.who)!;
          // Whoever went to fetch or hand over something does that first.
          f = Math.max(f, Math.min(limit, (fetching.get(e.who) ?? 0) - base));
          const from = pointAt(actor.position, f);
          const goal = typeof e.to === 'string' ? spot(e.to, f) : e.to;
          if (!goal) return fail(`${e.to} is not in this shot`);
          // Walk to the floor in front of a named seat, not up onto it.
          const known = typeof e.to === 'string' && !actors.has(e.to) && !objects.has(e.to) ? placeSpot(e.to) : undefined;
          const ahead = known && known.pose !== 'stand' ? 0.9 * sizeOf(e.who, f) : 0;
          const angle = ((known?.facing ?? 0) * Math.PI) / 180;
          const target: Vec = known ? [goal[0] + ahead * Math.sin(angle), floorOf(known), goal[2] + ahead * Math.cos(angle)] : goal;
          const flat = Math.hypot(target[0] - from[0], target[2] - from[2]);
          const gap = e.gap ?? (typeof e.to === 'string' && !known ? Math.max(1.4, 0.75 + halfOf(e.to, target, from, f)) : 0);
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
          const to = level(from.map((v, i) => v + (target[i] - v) * part) as Vec);
          const end = Math.max(start + 1, until(start - f + (e.seconds ? e.seconds * FPS : Math.max(8, (distance / speeds[how]) * FPS))));
          actor.position.segments.push({ start, end, from, to, pace: how });
          return end;
        }
        case 'face': {
          const target = typeof e.to === 'string' && e.to !== 'camera' ? spot(e.to, f) : e.to;
          if (!target) return fail(`${e.to} is not in this shot`);
          const [x, y, z] = pointAt(actors.get(e.who)!.position, f);
          const ahead: Vec = [x, y + 2, z + 20];
          const end = face(e.who, typeof target === 'string' ? ahead : target, f, typeof e.to === 'string' && actors.has(e.to));
          actors.get(e.who)!.heeds.push({ start: f <= 2 ? f - SETTLED : f, target: e.to === 'camera' ? ahead : e.to });
          return until(Math.max(TURN, end - f));
        }
        case 'take':
        case 'give':
        case 'put': {
          const object = objects.get(e.object);
          if (!object) return fail(`${e.object} is not in this shot`);
          // Judge ownership after hand-overs already under way.
          const { holder, at, worn } = object.holds.at(-1)!;
          if (e.do === 'take') {
            if (worn && holder === e.who) {
              hand(e.who, chest(e.who, f), f);
              until(TRANSFER);
              return transfer(e.object, f, e.who, at);
            }
            if (holder) return fail(`${e.object} is held by ${holder}`);
            // Down on the ground is further away for the hands.
            f = at[1] - pointAt(actors.get(e.who)!.position, f)[1] < 0.5 * sizeOf(e.who, f) ? near(e.who, at, 0.95, 0.7, f) : near(e.who, at, 1.5, 0.95, f);
            face(e.who, at, f);
            hand(e.who, at, f);
            until(TRANSFER);
            return transfer(e.object, f, e.who, at);
          }
          if (holder !== e.who) return fail(`${e.who} does not hold ${e.object}`);
          if (e.do === 'put' && e.to) f = near(e.who, e.to, 1.7, 1, f);
          let mine = pointAt(actors.get(e.who)!.position, f);
          if (e.do === 'give') {
            if (!actors.has(e.to) || e.to === e.who) return fail(`cannot give to ${e.to}`);
            const [asked, goal] = [f, pointAt(actors.get(e.to)!.position, f)];
            f = near(e.who, goal, 2.9, 1.9, f);
            // With a counter between them, the other one comes up to it as well.
            f = Math.max(f, near(e.to, pointAt(actors.get(e.who)!.position, f), 2.9, 1.9, asked, true));
            mine = pointAt(actors.get(e.who)!.position, f);
            face(e.who, pointAt(actors.get(e.to)!.position, f), f, true);
            face(e.to, mine, f, true);
            const theirs = pointAt(actors.get(e.to)!.position, f);
            const high = 1.45 * Math.min(sizeOf(e.who, f), sizeOf(e.to, f));
            const between = mine.map((v, i) => (v + theirs[i]) / 2 + (i === 1 ? high : 0)) as Vec;
            hand(e.who, between, f);
            hand(e.to, between, f);
            until(TRANSFER);
            return transfer(e.object, f, e.to, mine);
          }
          const angle = numberAt(actors.get(e.who)!.facing, f);
          if (e.to) face(e.who, e.to, f);
          until(TRANSFER);
          let down: Vec = e.to ?? [mine[0] + 0.8 * Math.sin(angle), mine[1], mine[2] + 0.8 * Math.cos(angle)];
          down = resting(e.object, down, f);
          hand(e.who, down, f);
          return transfer(e.object, f, null, down);
        }
        case 'wear': {
          const object = objects.get(e.object);
          if (!object) return fail(`${e.object} is not in this shot`);
          const { holder, at, worn } = object.holds.at(-1)!;
          if (holder && holder !== e.who) return fail(`${e.object} is held by ${holder}`);
          if (worn) return f;
          // Someone gets on a vehicle where it stands.
          if (props.get(e.object)?.actions.includes('ride')) {
            if (!holder) f = near(e.who, at, 0.3, 0.05, f);
            until(TRANSFER);
            return transfer(e.object, f, e.who, at, true);
          }
          hand(e.who, holder ? chest(e.who, f) : at, f);
          until(TRANSFER);
          return transfer(e.object, f, e.who, at, true);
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
          if (object && e.visible !== undefined) {
            const { holder, at } = holdAt(object, f);
            swap(object.visible, e.visible);
            if (!e.visible && !holder && f > 2) topple(e.target, at, f + 1);
          }
          return e.scale === undefined ? f : end;
        }
        case 'perform':
        case 'play': {
          const move = written.get(e.move);
          if (!move) return fail(`there is no move called ${e.move}`);
          const span = Math.round((e.seconds ?? move.seconds) * FPS);
          // Still going on from the shot before: it does not begin again.
          const before = e.do === 'play' ? objects.get(e.object)?.plays.at(-1) : actors.get(e.who)?.acts.findLast((a) => a.move === move || a.action === 'stand');
          if (f === 0 && move.mode !== 'once' && before?.move === move && before.start < 0 && before.end > shot.frames) return until(1);
          const end = e.seconds || move.mode === 'once' ? f + span : 1e6;
          if (e.do === 'play') {
            const object = objects.get(e.object);
            if (!object) return fail(`${e.object} is not in this shot`);
            if (move.who !== 'object') return fail(`${e.move} is for a character`);
            if (move.prop && project.objects.find((o) => o.id === e.object)?.prop !== move.prop) return fail(`${e.move} is for ${move.prop}`);
            object.plays.push({ start: f, end, move });
          } else {
            if (move.who !== 'character') return fail(`${e.move} is for an object`);
            const place = typeof e.target === 'string' ? spot(e.target, f) : e.target;
            if (e.target && !place) return fail(`${e.target} is not in this shot`);
            if (place) face(e.who, place, f, typeof e.target === 'string' && actors.has(e.target));
            actors.get(e.who)!.acts.push({ start: f, end, action: 'custom', move, ...(e.target ? { target: e.target } : {}) });
          }
          return until(move.mode === 'loop' ? Math.min(span, 1.2 * FPS) : span);
        }
        case 'sound':
          return f;
        case 'effect':
          return until((e.seconds ?? 0.4) * FPS);
      }
    }

    // Always apply the earliest event whose start is known. An `after` start is
    // never earlier than its dependency, so state is complete when it is read.
    let pending: Late[] = [...late.map((x) => ({ ...x, start: x.start === undefined ? undefined : x.start - base })), ...shot.events.map((event) => ({ event, line }))];
    late = [];
    const names = shot.events.flatMap((e) => e.id ?? []);
    if (new Set(names).size !== names.length) complain('duplicate event id');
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
      if (!next) {
        if (pending.length) complain('an event waits for one that is missing, failed or circular');
        for (const x of pending) failed.push({ line: x.line, event: x.event, word: false });
        break;
      }
      // Due after the cut: it waits for the next shot, if everyone it needs is there.
      // So does all that follows, because this was the earliest.
      if (start > last) {
        const { event } = next;
        const after = new Set(project.shots[line + 1].characters.map((c) => c.id));
        const needs = ['who', 'to', 'target'].map((k) => (event as Record<string, unknown>)[k]);
        if (needs.every((id) => typeof id !== 'string' || !actors.has(id) || after.has(id))) {
          late = pending.map((x) => {
            const f = x.start ?? resolve(x.event.at);
            return { ...x, start: typeof f === 'number' ? f + base : undefined };
          });
          break;
        }
        start = last;
      }
      const chosen = next;
      const done = next.event;
      // Nothing can be handed on before it has arrived.
      if (done.do === 'take' || done.do === 'give' || done.do === 'put' || done.do === 'wear') start = Math.max(start, objects.get(done.object)?.holds.at(-1)!.start ?? 0);
      pending = pending.filter((x) => x !== chosen);
      const end = apply(done, start);
      if (end === null) {
        failed.push({ line: chosen.line, event: done, word: false });
        continue;
      }
      const deed = done.do === 'act' ? actors.get(done.who)?.acts.at(-1) : undefined;
      const same = deed && done.do === 'act' && deed.action === done.action;
      timed.push({ event: done, start, end, ...(same ? { key: Math.max(start, deed.start + Math.round(moves[deed.action].key / (deed.pace ?? 1))) } : {}) });
      if (done.id) ended.set(done.id, end + base);
    }

    // Hands of the seated go on the table in front of them, if there is one.
    if (land)
      for (const [id, a] of actors)
        for (const act of a.acts) {
          if ((act.action !== 'sit' && act.action !== 'rock') || !act.seat || !act.size) continue;
          const f = Math.max(0, act.start);
          const tables = project.objects.flatMap((object) => {
            const t = objects.get(object.id);
            const hold = t && object.id !== act.target && valueAt(t.visible, f) ? t.holds.at(-1)! : undefined;
            return hold && !hold.holder ? [{ object, at: hold.at, scale: numberAt(t!.scale, f) }] : [];
          });
          const desk = deskAt({ props }, shot, tables, { at: final(a.position), facing: final(a.facing), scale: act.size }, act.seat / act.size);
          if (desk !== undefined) {
            // At a high table they sit up, so that their arms stay below their face.
            if (!act.upright) act.seat += Math.min(0.08, Math.max(0, desk - act.seat / act.size - 0.45)) * act.size;
            act.upright = true;
            act.desk = desk;
          }
          else delete act.desk;
        }

    // What everyone attends to, and whoever has to turn round for it.
    for (const [id, a] of actors) {
      const who = { id, actors: new Map([...gone.actors, ...actors]), objects: new Map([...gone.objects, ...objects]), speaker: shot.speaker, from: opened - base, frames: shot.frames };
      a.focus = attention(who);
      for (const { start, angle } of bodyTurns(who, a.focus, (on, f) => (typeof on === 'string' ? spot(on, f) : on) ?? undefined)) {
        const later = a.facing.segments.filter((s) => s.start >= start);
        a.facing.segments = a.facing.segments.filter((s) => s.start < start);
        const running = a.facing.segments.at(-1);
        if (running && running.end > start) running.to = angle;
        else turn(id, angle, start);
        if (later.length) {
          later[0].from = final(a.facing);
          a.facing.segments.push(...later);
        }
      }
    }
    for (const [id, a] of actors) {
      places.set(shot.location + ':' + id, { at: final(a.position), facing: final(a.facing) });
      looks.set(id, { scale: final(a.scale), expression: final(a.expression) });
      const body = a.acts.findLast((x) => moves[x.action].layer === 'body');
      if (body && moves[body.action].posture && body.end >= shot.frames) rests.set(shot.location + ':' + id, body);
      else rests.delete(shot.location + ':' + id);
      // Hovering, and a gesture held meanwhile, both go on until the body stands.
      const lasting = a.acts.slice(a.acts.findLastIndex((x) => x.action === 'stand') + 1).filter((x) => x.move && x.move.mode !== 'once' && x.end >= shot.frames);
      const own = [...new Set([lasting.findLast((x) => carries(x.move!)), lasting.at(-1)])].filter((x) => x !== undefined);
      flights.set(shot.location + ':' + id, own.map((x) => ({ ...x, start: x.start + base, end: x.end >= horizon ? 1e6 : x.end + base })).sort((x, y) => x.start - y.start));
      const busy = a.acts.findLast((x) => moves[x.action].layer === 'upper');
      if (busy?.action === 'knit' && busy.end >= shot.frames) chores.set(shot.location + ':' + id, busy);
      else chores.delete(shot.location + ':' + id);
    }
    for (const [id, o] of objects) {
      const { holder, at, worn = false } = o.holds.at(-1)!;
      world.set(id, {
        location: shot.location,
        holder,
        worn,
        at,
        scale: final(o.scale),
        visible: final(o.visible),
        // An open lid stays open, and a wheel goes on turning.
        plays: o.plays.filter((p) => p.move.mode !== 'once').slice(-1).map((p) => ({ ...p, start: p.start + base, end: p.end + base })),
      });
    }
    // Before narration is timed, labels simply show from the start.
    const labelAt = shot.labelAt === undefined ? undefined : (resolve(shot.labelAt, false) ?? undefined);
    const graphicsAt = (shot.graphics ?? []).map((g) => resolve(g.at) ?? 0);
    for (const [id, track] of actors) running.set(id, { track, at: base });
    for (const [id, track] of objects) kept.set(id, { track, at: base });
    underway = timed.map((t) => ({ ...t, start: t.start + base, end: t.end + base }));
    owed = base + Math.max(0, wants);
    const quiet = said.length ? Math.max(0, Math.ceil(said.at(-1)!.e * FPS) - base) : shot.caption.trim() ? Math.round(shot.frames * 0.55) : 0;
    // A slow turn begins when the words end, and rests on what it finds.
    if (shot.camera.type === 'pan') wants = Math.max(wants, (said.length ? quiet : 0) + PAN + 36);
    // The last shot of a sentence waits for its actions; the ones before are cut on words.
    if (horizon > shot.frames) wants = 0;
    return { shot, gone, since: base - opened, actors, objects, timed, labelAt, graphicsAt, quiet, wants };
  });
  return { project, models, props, shots, issues, failed, absent, notes };
}
