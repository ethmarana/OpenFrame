import { library as moves, LOW } from '../animation/library.ts';
import { HALF, THIGH } from '../animation/rig.ts';
import { solids as painted } from '../render/camera.ts';
import { stageOf } from '../places/registry.ts';
import { filler } from '../places/builder.ts';
import type { Place } from '../places/schema.ts';
import type { Staged } from '../places/stage.ts';
import { drawnScale, numberAt, pointAt, valueAt, type CompiledScene, type CompiledShot, type Vec } from './compile.ts';
import type { PlacedProject, PlacedShot } from './places.ts';
import type { SceneObject } from './schema.ts';
import { boxesOf, boxOf, boxOfSolid, covers, grown, join, laid, liesFlat, moved, outside, overlap, piecesOf, reachOf, roomOfPieces, unfight, type Box, type Piece } from './shape.ts';

// Puts every loose object on something and out of everything else, once per project.
// The saved file keeps what its author wrote; only the compiled copy changes. An
// object moves as little as possible, and has one position for all its shots.

const SLACK = 0.03; // things this deep in each other still look as if they touch
const ABOVE = 2.2; // hung higher than this, an object is meant to be in the air
const FAR = 25;

// ---- Places ----

type Top = { box: Box; y: number };
type Small = { loose: number; box: Box };
export type Ground = { fixed: Box[]; small: Small[]; tops: Top[]; floor: Top[]; walls: { at: Vec; into: Vec }[] };
const grounds = new WeakMap<object, Ground>();
const none: Ground = { fixed: [], small: [], tops: [], floor: [], walls: [] };
export function groundOf({ place, location }: Pick<PlacedShot, 'place' | 'location'>): Ground {
  const key = place ?? painted[location];
  if (!key) return none;
  let found = grounds.get(key);
  if (found) return found;
  const staged: Staged | undefined = place && stageOf(place);
  found = { fixed: [], small: [], tops: [], floor: [], walls: [] };
  if (!staged) for (const b of painted[location]) found.fixed.push(boxOfSolid(b));
  for (const s of staged?.solids ?? []) {
    const { min, max } = s;
    if (filler(s.layer) || s.part === 'scatter' || min[0] > FAR || max[0] < -FAR || min[2] > FAR || max[2] < -FAR) continue;
    const box = boxOfSolid(s);
    // Leaves spread out from their pot, with air in between.
    if (s.part === 'plant' && max[1] - min[1] > 0.7) [box.hx, box.hz] = [box.hx * 0.6, box.hz * 0.6];
    const wide = 2 * Math.min(box.hx, box.hz);
    if (max[1] <= 0.12) {
      if (wide > 0.8 && max[1] > -0.4) found.floor.push({ box, y: max[1] });
    } else if (s.loose) found.small.push({ loose: s.loose, box });
    else {
      found.fixed.push(box);
      if (wide > 0.3 && max[1] < 4) found.tops.push({ box, y: max[1] });
    }
  }
  found.walls = (staged?.walls ?? []).filter((w) => w.layer !== 'top').map(({ at, into }) => ({ at, into }));
  grounds.set(key, found);
  return found;
}
// A place without some of its small things. The same request gives the same object,
// so nothing is built twice while a project is edited.
const emptied = new WeakMap<Place, Map<string, Place>>();
function without(place: Place, ground: Ground, out: Set<number>): Place {
  const list = [...(place.cleared ?? []), ...out].sort((a, b) => a - b);
  const known = emptied.get(place) ?? new Map<string, Place>();
  emptied.set(place, known);
  let found = known.get(list.join());
  if (!found) {
    found = { ...place, cleared: list };
    known.set(list.join(), found);
    grounds.set(found, { ...ground, small: ground.small.filter((s) => !out.has(s.loose)) });
  }
  return found;
}
const floorAt = ({ floor }: Ground, x: number, z: number) =>
  floor.reduce<number | undefined>((y, t) => (covers(t.box, x, z) && t.y > (y ?? -Infinity) ? t.y : y), undefined) ?? 0;

// The ground under a point, from a kerb down to the road, when it is about as high.
export function groundLevel(shot: Pick<PlacedShot, 'place' | 'location'>, [x, y, z]: Vec) {
  const ground = groundOf(shot);
  if (!ground.floor.length) return y;
  const steps = [...ground.floor, ...ground.tops.filter((t) => t.y < 0.3 && Math.min(t.box.hx, t.box.hz) > 0.4)].filter((t) => covers(t.box, x, z));
  const level = steps.length ? Math.max(...steps.map((t) => t.y)) : 0;
  return Math.abs(level - y) < 0.35 ? level : y;
}

// ---- People ----

type Body = { who: string; boxes: Box[] };
// The room someone takes up while standing, walking or sitting at one frame.
export function bodyOf(shot: Pick<CompiledShot, 'actors'>, who: string, f: number): Box[] {
  const t = shot.actors.get(who)!;
  const at = pointAt(t.position, f),
    facing = numberAt(t.facing, f),
    scale = drawnScale(t, f);
  const spot = { at, facing, scale };
  const down = t.acts.findLast((a) => moves[a.action].layer === 'body' && a.start <= f);
  const posture = down && moves[down.action].posture;
  if (posture === 'lie') return [];
  if (posture === 'sit' && (down!.seat ?? 0) / scale > LOW) {
    const seat = down!.seat! / scale;
    return [
      boxOf({ min: [-0.75, seat, -THIGH - 0.28], max: [0.75, seat + 1.4, -THIGH + 0.28] }, spot),
      boxOf({ min: [-0.48, 0.05, -0.2], max: [0.48, Math.min(0.8, seat + 0.1), 0.25] }, spot),
    ];
  }
  return [boxOf({ min: [-0.75, 0.05, -0.3], max: [0.75, 2.4, 0.3] }, spot)];
}
function bodiesOf(shot: CompiledShot): Body[] {
  const out: Body[] = [];
  for (const [who, t] of shot.actors) {
    const seen = new Set<string>();
    const boxes: Box[] = [];
    const still = !t.position.segments.length && !t.facing.segments.length && !t.acts.length;
    for (let f = 0; f < shot.shot.frames; f += still ? Infinity : 5)
      for (const b of bodyOf(shot, who, f)) {
        const key = [b.x, b.z, b.sin, b.y0, b.hx].map((v) => v.toFixed(1)).join();
        if (!seen.has(key)) boxes.push(b);
        seen.add(key);
      }
    out.push({ who, boxes });
  }
  return out;
}

const scaled = (v: Vec, k: number) => v.map((x) => x * k) as Vec;
// People given marks inside each other step apart, each by half.
export function spread(draft: CompiledScene): PlacedProject {
  let changed = false;
  const known = new Set<string>();
  const shots = draft.shots.map(({ shot, actors }) => {
    // Whoever comes in without a mark is put in line, and may be moved like the others.
    const fresh = new Set(shot.characters.filter((c) => !c.at && !c.seat && !known.has(shot.location + ':' + c.id)).map((c) => c.id));
    for (const c of shot.characters) known.add(shot.location + ':' + c.id);
    const given = shot.characters.filter((c) => (c.at || fresh.has(c.id)) && !c.seat && actors.has(c.id));
    if (!given.length || actors.size < 2) return shot;
    const people = [...actors].map(([id, t]) => {
      const c = shot.characters.find((x) => x.id === id);
      const scale = drawnScale(t, 0);
      const sits = c?.seat || shot.events.some((e) => e.do === 'act' && e.who === id && (moves[e.action].seat || moves[e.action].target === 'partner'));
      return { id, free: given.some((g) => g.id === id) && !sits, busy: t.acts.some((a) => moves[a.action].object), at: [...pointAt(t.position, 0)] as Vec, facing: t.facing.initial, scale, down: t.acts.some((a) => moves[a.action].layer === 'body' && (a.start <= 0 || moves[a.action].posture)), settled: t.acts.some((a) => a.start < 0 && a.seat !== undefined && (a.action === 'sit' || a.action === 'rock')) };
    });
    // Knees, elbows and what is in the lap of someone on a chair take up room as well.
    const body = (p: (typeof people)[number]) => boxOf(p.settled ? { min: [-1.1, 0, -1.2], max: [1.1, 2, 0.6] } : { min: [-0.95, 0, -0.32], max: [0.95, 2, p.busy ? 0.6 : 0.36] }, p);
    const { fixed } = groundOf(shot);
    const blocked = (b: Box) => fixed.some((x) => overlap(x, b) > 0.05);
    for (let round = 0; round < 12; round++) {
      let any = false;
      for (let i = 0; i < people.length; i++)
        for (let j = 0; j < i; j++) {
          const [a, b] = [people[i], people[j]];
          if ((!a.free && !b.free) || (a.down && !a.settled) || (b.down && !b.settled) || overlap(body(a), body(b)) < 0.02) continue;
          // Side by side people stay in line, and others keep one behind the other.
          const flip = b.at[0] > a.at[0] || (b.at[0] === a.at[0] && b.id > a.id) ? -1 : 1;
          const deep = b.at[2] > a.at[2] ? -1 : 1;
          const beside = Math.abs(a.at[0] - b.at[0]) > Math.abs(a.at[2] - b.at[2]);
          const away = (v: Vec) => {
            for (let d = 0.05; d < 2.4; d += 0.05) if (overlap(moved(body(a), scaled(v, d)), body(b)) < 0.01) return scaled(v, d);
          };
          const by = away(beside ? [flip, 0, 0] : [0, 0, deep]);
          if (!by) continue;
          // Whoever would be pushed into a hedge or a wall stays, and the other goes.
          const stuck = (p: typeof a, k: number) => k !== 0 && (!p.free || blocked(moved(body(p), scaled(by, k))));
          const share = [0.5, 0, 1].find((k) => !stuck(a, k) && !stuck(b, k - 1)) ?? (a.free && b.free ? 0.5 : a.free ? 1 : 0);
          a.at = a.at.map((v, k) => v + by[k] * share) as Vec;
          b.at = b.at.map((v, k) => v - by[k] * (1 - share)) as Vec;
          any = changed = true;
        }
      if (!any) break;
    }
    // Someone who joins one other person half turns to them, and half to the audience.
    const turn = (c: (typeof shot.characters)[number]) => {
      const [me, other] = [people.find((p) => p.id === c.id)!, people.find((p) => p.id !== c.id)!];
      if (!fresh.has(c.id) || c.facing !== undefined || people.length !== 2 || !other.settled) return {};
      changed = true;
      const way = Math.atan2(other.at[0] - me.at[0], other.at[2] - me.at[2]);
      return { facing: Math.round((Math.max(-0.75, Math.min(0.75, 0.6 * way)) * 180) / Math.PI) };
    };
    const to = new Map(people.filter((p) => p.free).map((p) => [p.id, p.at.map((v) => +v.toFixed(3)) as Vec]));
    return { ...shot, characters: shot.characters.map((c) => ((c.at || fresh.has(c.id)) && to.has(c.id) ? { ...c, at: to.get(c.id)!, ...turn(c) } : c)) };
  });
  return changed ? { ...draft.project, shots } : draft.project;
}

// ---- Objects ----

const KEYS = 0.68; // from the waist to the keyboard someone types on
type Thing = { id: string; list: Piece[]; at: Vec; facing: number; scale: number; tops: { room: Piece; y: number }[]; glows: boolean };
function thingOf(o: SceneObject, scene: Pick<CompiledScene, 'props'>, at: Vec, scale = 1): Thing {
  const item = scene.props.get(o.id);
  let list = piecesOf(o.parts, item);
  const flat = liesFlat(item);
  if (flat) list = laid(list);
  const whole = { ...roomOfPieces(list), round: false };
  // The surface of a table is its named top. Anything else is as high as its parts.
  const top = flat ? undefined : item?.attach.top?.[1];
  return {
    id: o.id, list, at, facing: ((o.facing ?? 0) * Math.PI) / 180, scale,
    tops: top !== undefined ? [{ room: whole, y: top }] : list.filter((p) => Math.min(p.max[0] - p.min[0], p.max[2] - p.min[2]) > 0.12).map((room) => ({ room, y: room.max[1] })),
    glows: Boolean(o.parts?.length && o.parts.filter((p) => p.finish === 'glow').length > o.parts.length / 2),
  };
}
const topsOf = (t: Thing): Top[] => t.tops.map(({ room, y }) => ({ box: boxOf(room, t), y: t.at[1] + y * t.scale }));
export const boxesOfThing = (t: Pick<Thing, 'list' | 'at' | 'facing' | 'scale'>) => boxesOf(t.list, t);

type Around = { ground: Ground; others: Thing[]; bodies: Box[]; small?: boolean };
// The nearest good position for one object, and the surface it ends up on.
function rest(t: Thing, { ground, others, bodies, small }: Around): { at: Vec; on?: string } {
  const room = roomOfPieces(t.list);
  const whole = boxOf(room, t);
  const [x, , z] = [whole.x, 0, whole.z];
  const level = whole.y0; // of its underside, as it was given
  const [wide, tall, deep] = room.max.map((v, k) => (v - room.min[k]) * t.scale);
  const obstacles = [...ground.fixed, ...(small ? ground.small.map((s) => s.box) : []), ...others.flatMap(boxesOfThing), ...bodies];
  const inRoom = ground.walls.length > 0;
  const outside = (b: Box) => ground.walls.some((w) => (b.x - w.at[0]) * w.into[0] + (b.z - w.at[2]) * w.into[2] < 0.12 + reachOf(b, w.into[0], w.into[2]) - 0.02);

  // The best of a list of moves: the first without anything in the way.
  const parts = boxesOfThing(t);
  const search = (offsets: Iterable<Vec>, reach: number): Vec | null => {
    const near = grown(whole, reach);
    const close = obstacles.filter((b) => overlap({ ...b, y0: 0, y1: 1 }, { ...near, y0: 0, y1: 1 }) > 0);
    let best: Vec | null = null,
      least = Infinity;
    for (const by of offsets) {
      const all = moved(whole, by);
      let cost = inRoom && outside(all) ? 5 : 0;
      for (const b of close) {
        if (cost >= least) break;
        if (overlap(b, all) <= SLACK) continue;
        for (const p of parts) cost += Math.max(0, overlap(b, moved(p, by)) - SLACK);
      }
      if (cost < least - 1e-6) [best, least] = [by, cost];
      if (cost === 0) break;
    }
    return best;
  };
  function* rings(reach: number, lift: (x: number, z: number) => number | null): Generator<Vec> {
    const first = lift(0, 0);
    if (first !== null) yield [0, first, 0];
    for (let r = 0.06; r <= reach; r += r < 1 ? 0.06 : 0.15)
      for (let i = 0; i < 24; i++) {
        // Straight sideways, back and forward come first.
        const a = ((i % 4) * Math.PI) / 2 + (Math.floor(i / 4) * Math.PI) / 12;
        const [dx, dz] = [r * Math.cos(a), r * Math.sin(a)];
        const dy = lift(dx, dz);
        if (dy !== null) yield [dx, dy, dz];
      }
  }
  const go = (by: Vec | null, on?: string) => ({ at: t.at.map((v, k) => +(v + (by?.[k] ?? 0)).toFixed(3)) as Vec, on });

  // Surfaces under it, nearest in height first.
  const surfaces = [
    ...others.flatMap((o) => topsOf(o).map((top) => ({ ...top, on: o.id as string | undefined }))),
    ...ground.tops.map((top) => ({ ...top, on: undefined })),
  ].filter(({ box, y }) => y > 0.1 && 2 * box.hx > 0.4 * Math.min(wide, deep) && 2 * box.hz > 0.4 * Math.min(wide, deep) && Math.max(box.hx, box.hz) * 2 > 0.4 * Math.max(wide, deep));
  const near = (margin: number, most: number) =>
    surfaces
      .filter((s) => covers(s.box, x, z, margin) && Math.abs(s.y - level) <= most)
      .sort((a, b) => Math.abs(a.y - level) - Math.abs(b.y - level) || Number(b.on !== undefined) - Number(a.on !== undefined))[0];
  // Something small left at the height of the floor, in the middle of a table, was
  // meant to be on it.
  const little = Math.max(wide, deep) < 1.2 && tall < 1.2;
  const lost = level <= 0.15 && little ? surfaces.filter((s) => s.on && s.y > 0.4 && s.y < 1.8 && covers(s.box, x, z, -0.15) && Math.min(s.box.hx, s.box.hz) * 2 > 1.6 * Math.min(wide, deep)).sort((a, b) => b.y - a.y)[0] : undefined;
  let under = lost ?? (level > 0.15 ? (near(0.1, 0.5) ?? near(1.1, 0.35)) : undefined);

  if (!under && level > 0.15) {
    if (level >= ABOVE || t.glows) return go(search(rings(1.5, () => 0), 1.5));
    // Flat against a wall: hung there.
    const thin = Math.min(wide, deep) < 0.35 * Math.max(wide, tall);
    const wall = thin
      ? ground.walls
          .map((w) => ({ w, gap: (x - w.at[0]) * w.into[0] + (z - w.at[2]) * w.into[2] - 0.12 - reachOf(whole, w.into[0], w.into[2]) }))
          .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0]
      : undefined;
    if (wall && Math.abs(wall.gap) < 1.2) {
      const [ix, , iz] = wall.w.into;
      function* along(): Generator<Vec> {
        for (let r = 0; r < 3; r += 0.1)
          for (const [s, up] of r ? [[r, 0], [-r, 0], [0, r], [0, -r], [r, r / 2], [-r, r / 2]] : [[0, 0]]) if (level + up > 0.4) yield [-ix * (wall!.gap - 0.01) + iz * s, up, -iz * (wall!.gap - 0.01) - ix * s];
      }
      return go(search(along(), 4));
    }
    // Nothing holds it, so it comes down to whatever is below.
    under = surfaces.filter((s) => s.y < level + 0.05 && covers(s.box, x, z)).sort((a, b) => b.y - a.y)[0];
  }
  if (under) {
    const { box, y } = under;
    const [ax, az] = [box.cos, -box.sin]; // its long directions on the plan
    const [bx, bz] = [box.sin, box.cos];
    const room = (half: number, need: number) => (need < half + 0.05 ? half + 0.05 - need : 0.4 * half);
    const [mostA, mostB] = [room(box.hx, reachOf(whole, ax, az)), room(box.hz, reachOf(whole, bx, bz))];
    const [a, b] = [(x - box.x) * ax + (z - box.z) * az, (x - box.x) * bx + (z - box.z) * bz];
    const [da, db] = [Math.min(mostA, Math.max(-mostA, a)) - a, Math.min(mostB, Math.max(-mostB, b)) - b];
    const start: Vec = [da * ax + db * bx, y - level, da * az + db * bz];
    function* over(): Generator<Vec> {
      yield start;
      for (const [dx, , dz] of rings(2 * Math.max(box.hx, box.hz), () => 0)) {
        const p = [a + da + dx * ax + dz * az, b + db + dx * bx + dz * bz];
        if (Math.abs(p[0]) <= mostA + 1e-6 && Math.abs(p[1]) <= mostB + 1e-6) yield [start[0] + dx, start[1], start[2] + dz];
      }
    }
    return go(search(over(), 2 * Math.max(box.hx, box.hz) + 1.2), under.on);
  }
  const floor = floorAt(ground, x, z);
  // All of it stands on the same level, not half on a kerb.
  const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => [0.94 * (i * whole.hx * whole.cos + j * whole.hz * whole.sin), 0.94 * (j * whole.hz * whole.cos - i * whole.hx * whole.sin)]));
  const levels = new Set(ground.floor.map((t) => t.y)).size > 1;
  const stand = (even: boolean) =>
    search(rings(5, (dx, dz) => {
      const y = dx || dz ? floorAt(ground, x + dx, z + dz) : floor;
      if (Math.abs(y - floor) > 0.3) return null;
      return even && levels && corners.some(([cx, cz]) => Math.abs(floorAt(ground, x + dx + cx, z + dz + cz) - y) > 0.06) ? null : y - level;
    }), 5);
  return go(stand(true) ?? stand(false));
}

// How high above someone's floor the table is that they sit at, if they do.
export function deskAt(scene: Pick<CompiledScene, 'props'>, shot: PlacedShot, objects: { object: SceneObject; at: Vec; scale: number }[], spot: { at: Vec; facing: number; scale: number }, seat: number) {
  const tops = [...groundOf(shot).tops, ...objects.filter((o) => !o.object.parts || o.object.parts.length > 1).flatMap((o) => topsOf(thingOf(o.object, scene, o.at, o.scale)))];
  const [sin, cos] = [Math.sin(spot.facing), Math.cos(spot.facing)];
  const over = (x: number, z: number) => [spot.at[0] + spot.scale * (x * cos + z * sin), spot.at[2] + spot.scale * (z * cos - x * sin)] as const;
  const heights = tops.filter(({ box, y }) => {
    const h = (y - spot.at[1]) / spot.scale;
    return h > seat + 0.12 && h < 1.75 && Math.min(box.hx, box.hz) > 0.3 * spot.scale && [-0.5, 0.5].every((x) => covers(box, ...over(x, 0.1), 0.05));
  });
  return heights.length ? (Math.min(...heights.map((t) => t.y)) - spot.at[1]) / spot.scale : undefined;
}

// ---- The whole project ----

export type Land = (o: SceneObject, at: Vec, shot: PlacedShot, others: { object: SceneObject; at: Vec; scale: number }[], bodies: Box[]) => Vec;
export type Placement = { project: PlacedProject; land: Land };
export function settle(draft: CompiledScene): Placement {
  const { project } = draft;
  // Close gaps in improvised objects, and turn a keyboard towards whoever types on it.
  let objects = project.objects.map((o) => {
    if (o.parts) {
      const parts = unfight(join(o.parts));
      if (parts !== o.parts) o = { ...o, parts };
    }
    if (o.facing !== undefined || !o.at || !draft.props.get(o.id)) return o;
    for (const { shot, timed } of draft.shots)
      for (const { event, start } of timed)
        if (event.do === 'act' && event.action === 'type' && event.target === o.id) {
          const t = draft.shots.find((s) => s.shot === shot)!.actors.get(event.who);
          if (t) return { ...o, facing: Math.round((numberAt(t.facing, start + 12) * 180) / Math.PI + 180) % 360 };
        } else if (event.do === 'act' && moves[event.action].seat && event.target === o.id) {
          // A chair nobody turned faces the way its sitter was told to.
          const facing = shot.characters.find((c) => c.id === event.who)?.facing;
          if (facing !== undefined) return { ...o, facing };
        }
    return o;
  });
  // A desk comes up to whoever sits at it, until the keyboard is under their hands.
  const typists = new Set<string>();
  const typing = new Map<string, { facing: number }>();
  for (const s of draft.shots)
    for (const { event, start } of s.timed)
      if (event.do === 'act' && event.action === 'type' && typeof event.target === 'string' && s.actors.has(event.who) && !typing.has(event.target)) typing.set(event.target, { facing: numberAt(s.actors.get(event.who)!.facing, start + 12) });
  const handsOf = (s: CompiledShot, who: string, start: number) => {
    const t = s.actors.get(who)!;
    const seat = t.acts.findLast((a) => a.seat !== undefined && moves[a.action].layer === 'body');
    const by = seat && t.position.segments.length ? Math.max(start, seat.start) : start;
    const [at, facing, scale] = [pointAt(t.position, by), numberAt(t.facing, by), drawnScale(t, start)];
    // Whoever walks to their seat uses it from there.
    const ahead = (seat ? KEYS - THIGH : KEYS + 0.09) * scale;
    return { seated: Boolean(seat), x: at[0] + ahead * Math.sin(facing), z: at[2] + ahead * Math.cos(facing) };
  };
  objects = objects.map((o) => {
    const top = draft.props.get(o.id)?.attach.top;
    if (!o.at || o.at[1] > 0.15 || !top || draft.props.get(o.id)!.size[1] < 0.9) return o;
    for (const s of draft.shots)
      for (const { event, start } of s.timed)
        if (event.do === 'act' && event.action === 'type' && event.target === o.id && s.actors.has(event.who)) {
          const hands = handsOf(s, event.who, start);
          const keys = outside(top, { at: o.at, facing: ((o.facing ?? 0) * Math.PI) / 180, scale: 1 });
          if (!hands.seated || Math.hypot(hands.x - keys[0], hands.z - keys[2]) > 1.8) continue;
          typists.add(event.who + '>' + o.id);
          return { ...o, at: [o.at[0] + hands.x - keys[0], o.at[1], o.at[2] + hands.z - keys[2]] as Vec };
        }
    return o;
  });
  // Something small to type on comes to whoever types on it, when they have a table in
  // front of them or sit down: on the table, or else in their lap. Its screen faces them.
  const laps = new Set<string>();
  objects = objects.map((o) => {
    if (!o.at || !typing.has(o.id) || (draft.props.get(o.id)?.size[1] ?? 0) >= 0.9) return o;
    const s = draft.shots.find((x) => x.objects.has(o.id) && x.timed.some(({ event: e }) => e.do === 'act' && e.action === 'type' && e.target === o.id && x.actors.has(e.who)));
    const use = s?.timed.find(({ event: e }) => e.do === 'act' && e.action === 'type' && e.target === o.id && s.actors.has(e.who));
    if (!s || !use || use.event.do !== 'act') return o;
    const t = s.actors.get(use.event.who)!;
    const hands = handsOf(s, use.event.who, use.start);
    const thing = thingOf(o, draft, o.at);
    const settled = t.acts.findLast((a) => a.seat !== undefined);
    const by = settled && t.position.segments.length ? Math.max(use.start, settled.start) : use.start;
    const [floor, scale, facing] = [pointAt(t.position, by)[1], drawnScale(t, use.start), numberAt(t.facing, by)];
    const off = Math.atan2(Math.sin(thing.facing - facing - Math.PI), Math.cos(thing.facing - facing - Math.PI));
    const turned = Math.abs(off) > 0.9 ? { facing: Math.round((facing * 180) / Math.PI + 180) % 360 } : {};
    const down = t.acts.find((a) => moves[a.action].posture === 'sit');
    if (low(thing) > 0.4 && Math.hypot(hands.x - o.at[0], hands.z - o.at[2]) < 1.6) return { ...o, ...turned };
    const seat = down ? (down.seat ?? 0) : 0.4;
    const near = project.objects.filter((x) => x.at && x.id !== o.id && s.objects.has(x.id) && !typing.has(x.id));
    const top = [...groundOf(s.shot).tops, ...near.flatMap((x) => topsOf(thingOf(x, draft, x.at!)))]
      .filter(({ box, y }) => y - floor > seat + 0.12 && y - floor < (down && !down.seat ? 0.95 : 1.75) * scale && Math.min(box.hx, box.hz) > 0.3 && covers(box, hands.x, hands.z, 0.1))
      .sort((a, b) => a.y - b.y)[0];
    const under = roomOfPieces(thing.list).min[1];
    if (top) return { ...o, ...turned, at: [hands.x, top.y - under, hands.z] as Vec };
    if (!down) {
      // From the floor it goes onto the nearest table.
      let at = o.at;
      const stands = [...groundOf(s.shot).tops, ...near.flatMap((x) => topsOf(thingOf(x, draft, x.at!)))].some(({ box, y }) => Math.abs(y - low(thing)) < 0.35 && covers(box, o.at![0], o.at![2], 0.1));
      if (!stands) {
        const far = ({ box }: Top) => Math.hypot(box.x - o.at![0], box.z - o.at![2]);
        const table = near.flatMap((x) => topsOf(thingOf(x, draft, x.at!))).filter(({ box, y }) => y > 0.6 && y < 1.6 && Math.min(box.hx, box.hz) > 0.4).sort((a, b) => far(a) - far(b))[0];
        if (!table) return { ...o, ...turned };
        at = [table.box.x, table.y - under, table.box.z];
      }
      // They will go to it, and stand straight in front of what it is on.
      const way = (Math.round((facing * 2) / Math.PI) * Math.PI) / 2;
      typing.set(o.id, { facing: way });
      return { ...o, at, facing: Math.round((way * 180) / Math.PI + 540) % 360 };
    }
    laps.add(o.id);
    const [x, y, z] = pointAt(t.position, by);
    const lap = (down.seat === undefined ? 0.5 : 0.5 - THIGH) * scale;
    return { ...o, facing: Math.round((facing * 180) / Math.PI + 180) % 360, at: [x + lap * Math.sin(facing), y + (down.seat ?? 0) + 2 * HALF * 0.8 * scale - under, z + lap * Math.cos(facing)] as Vec };
  });
  const scene = { ...draft, project: { ...project, objects } };
  // Whoever sits on a chair needs room for their knees, and the chair stands back for it.
  const sitters = new Map<string, number>();
  for (const s of draft.shots)
    for (const { event: e } of s.timed)
      if (e.do === 'act' && moves[e.action].posture === 'sit' && typeof e.target === 'string' && s.actors.has(e.who)) sitters.set(e.target, Math.max(sitters.get(e.target) ?? 0, drawnScale(s.actors.get(e.who)!, 0)));

  // Which shots each object is seen lying about in, and who is close to it there.
  const seen = new Map<string, Set<number>>();
  const friends = new Set<string>(typists);
  draft.shots.forEach((s, line) => {
    for (const [id, t] of s.objects) {
      const loose = t.holds.some((h) => h.holder === null && h.start < s.shot.frames);
      if (loose && (t.visible.initial || t.visible.segments.some((x) => x.to)) && valueAt(t.visible, Math.min(6, s.shot.frames - 1))) seen.set(id, (seen.get(id) ?? new Set()).add(line));
    }
    // Who sits on a chair or walks up to something is meant to be there.
    for (const e of s.shot.events)
      if (((e.do === 'act' && moves[e.action].seat) || e.do === 'move') && typeof (e.do === 'move' ? e.to : e.target) === 'string') friends.add(e.who + '>' + (e.do === 'move' ? e.to : e.target));
  });
  const bodies = new Map<number, Body[]>();
  const bodiesAt = (line: number) => bodies.get(line) ?? (bodies.set(line, bodiesOf(draft.shots[line])), bodies.get(line)!);
  const homes = new Map<string, PlacedShot>();
  for (const { shot } of draft.shots) if (!homes.has(shot.location)) homes.set(shot.location, shot);

  const cleared = new Map<string, Place>();
  const final = new Map<string, Vec>();
  for (const [location, shot] of homes) {
    const ground = groundOf(shot);
    const here = objects.filter((o) => o.at && (o.location ?? project.shots[0].location) === location).map((o) => thingOf(o, scene, o.at!));
    const linesOf = (id: string) => [...(seen.get(id) ?? [])].filter((line) => draft.shots[line].shot.location === location);
    // What stands on something else goes with it, so lower things come first.
    const order = [...here].sort((a, b) => Number(low(a) > 0.15) - Number(low(b) > 0.15) || (low(a) > 0.15 ? Math.round(5 * low(a)) - Math.round(5 * low(b)) : 0) || Number(typing.has(b.id)) - Number(typing.has(a.id)) || volumeOf(b) - volumeOf(a));
    const done: { thing: Thing; from: Vec }[] = [];
    for (const t of order) {
      const lines = new Set(linesOf(t.id));
      const together = done.filter((d) => linesOf(d.thing.id).some((line) => lines.has(line)));
      // Follow whatever it was written to stand on.
      const middle = boxOf(roomOfPieces(t.list), t);
      const parent = low(t) > 0.15 ? together.find(({ thing, from }) => topsOf({ ...thing, at: from }).some((s) => Math.abs(s.y - low(t)) < 0.35 && covers(s.box, middle.x, middle.z, 0.1))) : undefined;
      // A chair stays at its table as well.
      const lead = parent ?? (sitters.has(t.id) ? together.find(({ thing, from }) => scene.props.get(thing.id)?.attach.top && !scene.props.get(thing.id)?.attach.seat && covers(boxOf(roomOfPieces(thing.list), { ...thing, at: from }), t.at[0] + Math.sin(t.facing), t.at[2] + Math.cos(t.facing), 0.2)) : undefined);
      const start: Thing = lead ? { ...t, at: t.at.map((v, k) => v + lead.thing.at[k] - lead.from[k]) as Vec } : { ...t };
      // Something for a desk that is full there goes to its working side, by the keyboard.
      const work = parent && scene.props.get(parent.thing.id)?.attach.top;
      if (work && Math.hypot(work[0], work[2]) > 0.1 && boxesOfThing(start).some((b) => boxesOfThing(parent.thing).some((x) => overlap(b, x) > SLACK))) {
        const [x, , z] = outside(work, parent.thing);
        const foot = { ...boxOf(roomOfPieces(t.list), { ...t, at: [x, 0, z] }), y0: 0, y1: 1 };
        const under = boxesOfThing(parent.thing).filter((b) => b.y1 < parent.thing.at[1] + work[1] + 0.12 && overlap({ ...b, y0: 0, y1: 1 }, foot) > 0.02);
        const at: Vec = [x, Math.max(...under.map((b) => b.y1), 0) - roomOfPieces(t.list).min[1] * t.scale, z];
        done.push({ thing: { ...t, at }, from: t.at });
        final.set(t.id, at);
        continue;
      }
      // Given the same spot and no room of its own, it is a part of the other, such as
      // the light on a screen.
      const whole = done.find((d) => within(t, { ...d.thing, at: d.from }));
      if (whole) {
        done.push({ thing: { ...t, at: whole.thing.at }, from: t.at });
        final.set(t.id, whole.thing.at);
        continue;
      }
      const people = [...lines].flatMap((line) => bodiesAt(line).filter((b) => !friends.has(b.who + '>' + t.id)).flatMap((b) => b.boxes));
      if (laps.has(t.id)) {
        done.push({ thing: { ...t }, from: t.at });
        final.set(t.id, t.at);
        continue;
      }
      const user = typing.get(t.id);
      if (user && low(t) > 0.5) {
        // Within reach: by the edge of the table on the side of whoever types on it.
        const back = [-Math.sin(user.facing), -Math.cos(user.facing)];
        const own = boxOf(roomOfPieces(start.list), start);
        const top = [...ground.tops, ...together.flatMap((d) => topsOf(d.thing))].find((s) => Math.abs(s.y - low(start)) < 0.35 && covers(s.box, own.x, own.z));
        if (top) {
          const slack = (top.box.x - own.x) * back[0] + (top.box.z - own.z) * back[1] + reachOf(top.box, back[0], back[1]) - reachOf(own, back[0], back[1]) - 0.05;
          const by: Vec = [back[0] * slack, 0, back[1] * slack];
          // Never so far that it would hang over the edge.
          const free = !together.some((d) => boxesOfThing(d.thing).some((b) => b.y1 > own.y0 + 0.05 && overlap(b, moved(own, by)) > SLACK));
          if (slack > 0.03 && slack < 1.2 && free) start.at = start.at.map((v, k) => v + by[k]) as Vec;
        }
      }
      const size = sitters.get(t.id);
      const pad = scene.props.get(t.id)?.attach.seat;
      if (size && pad) {
        const back = [-Math.sin(t.facing), -Math.cos(t.facing)];
        const knees = (d: number) => {
          const [x, y, z] = outside(pad, start);
          const spot = { at: [x + back[0] * d, 0, z + back[1] * d] as Vec, facing: t.facing, scale: size };
          return [boxOf({ min: [-0.48, 0.05, 0], max: [0.48, y / size + 0.3, THIGH + 0.36] }, spot), boxOf({ min: [-0.46, y / size, -0.24], max: [0.46, y / size + 0.96, 0.24] }, spot)];
        };
        const near = [...ground.fixed, ...together.flatMap((d) => boxesOfThing(d.thing))];
        for (let d = 0; d < 0.8; d += 0.05)
          if (!knees(d).some((b) => near.some((x) => overlap(b, x) > SLACK))) {
            start.at = [start.at[0] + back[0] * d, start.at[1], start.at[2] + back[1] * d];
            break;
          }
      }
      const { at } = rest(start, { ground, others: together.map((d) => d.thing), bodies: people });
      done.push({ thing: { ...t, at }, from: t.at });
      final.set(t.id, at);
    }
    // Small things the place put there make room for the ones the script asks for.
    if (shot.place) {
      const mine = done.filter((d) => linesOf(d.thing.id).length).flatMap((d) => boxesOfThing(d.thing).map((b) => grown(b, 0.1)));
      const out = new Set(ground.small.filter((s) => mine.some((b) => overlap(b, s.box) > 0)).map((s) => s.loose));
      if (out.size) cleared.set(location, without(shot.place, ground, out));
    }
  }
  objects = objects.map((o) => (final.has(o.id) ? { ...o, at: final.get(o.id)! } : o));
  // Someone who types standing stands where their hands reach the keys.
  const stepUp = (s: PlacedShot, line: number): PlacedShot => {
    const marks = new Map<string, { at: Vec; facing?: number }>();
    for (const { event, start } of draft.shots[line].timed) {
      if (event.do !== 'act' || event.action !== 'type' || typeof event.target !== 'string' || !final.has(event.target) || low({ ...thingOf(objects.find((o) => o.id === event.target)!, scene, final.get(event.target)!) }) < 0.5) continue;
      const mine = s.characters.find((c) => c.id === event.who);
      const track = draft.shots[line].actors.get(event.who);
      if (!mine?.at || mine.seat || !track || track.acts.some((a) => a.seat !== undefined) || track.position.segments.length) continue;
      const hands = handsOf(draft.shots[line], event.who, start);
      const keys = final.get(event.target)!;
      const by = [keys[0] - hands.x, keys[2] - hands.z];
      const at: Vec = [mine.at[0] + by[0], mine.at[1], mine.at[2] + by[1]];
      const thing = objects.find((o) => o.id === event.target)!;
      const scale = drawnScale(track, start);
      const ground = groundOf(s);
      const things = objects.filter((o) => o !== thing && final.has(o.id) && (o.location ?? project.shots[0].location) === s.location).flatMap((o) => boxesOfThing(thingOf(o, scene, final.get(o.id)!)));
      const blocked = (spot: Vec, way: number) => {
        const room = boxOf({ min: [-0.5, 0.15, -0.3], max: [0.5, 2.3, 0.33] }, { at: spot, facing: way, scale });
        const walled = ground.walls.some((w) => (spot[0] - w.at[0]) * w.into[0] + (spot[2] - w.at[2]) * w.into[2] < 0.3);
        const crowd = [...draft.shots[line].actors].some(([id, t]) => id !== event.who && Math.hypot(pointAt(t.position, start)[0] - spot[0], pointAt(t.position, start)[2] - spot[2]) < 1.15);
        return walled || crowd || ground.fixed.some((b) => overlap(b, room) > 0.1) || things.some((b) => overlap(b, room) > SLACK);
      };
      if (Math.hypot(by[0], by[1]) < 1.6 && !blocked(at, numberAt(track.facing, start))) {
        marks.set(event.who, { at });
        continue;
      }
      // Too far to reach: they start out at it, on a side with room to stand.
      const facing = (Math.round((typing.get(event.target)!.facing * 2) / Math.PI) * Math.PI) / 2;
      const reach = Math.hypot(hands.x - mine.at[0], hands.z - mine.at[2]);
      for (const [turn, back] of [0, Math.PI / 2, -Math.PI / 2, Math.PI].flatMap((a) => [[a, 0.12], [a, 0.24], [a, 0]])) {
        const way = facing + turn;
        const spot: Vec = [keys[0] - (reach + back) * Math.sin(way), mine.at[1], keys[2] - (reach + back) * Math.cos(way)];
        if (blocked(spot, way)) continue;
        const angle = Math.round((way * 180) / Math.PI);
        marks.set(event.who, { at: spot, facing: angle });
        objects = objects.map((o) => (o === thing ? { ...o, facing: (angle + 540) % 360 } : o));
        break;
      }
    }
    return marks.size ? { ...s, characters: s.characters.map((c) => (marks.has(c.id) ? { ...c, ...marks.get(c.id)! } : c)) } : s;
  };
  const shots = project.shots.map((s, line) => stepUp(cleared.has(s.location) ? { ...s, place: cleared.get(s.location)! } : s, line));
  const land: Land = (o, at, shot, others, people) =>
    rest(thingOf(o, scene, at), { ground: groundOf(shot), others: others.map((x) => thingOf(x.object, scene, x.at, x.scale)), bodies: people, small: true }).at;
  return { project: { ...project, objects, shots }, land };
}
const low = (t: Thing) => t.at[1] + roomOfPieces(t.list).min[1] * t.scale;
type Placed = Pick<Thing, 'list' | 'at' | 'facing' | 'scale'>;
export function within(a: Placed, b: Placed) {
  if (Math.hypot(...a.at.map((v, k) => v - b.at[k])) > 0.02) return false;
  const [p, q] = [boxOf(roomOfPieces(a.list), a), boxOf(roomOfPieces(b.list), b)];
  return p.y0 > q.y0 - 0.1 && p.y1 < q.y1 + 0.1 && Math.hypot(p.x - q.x, p.z - q.z) + Math.max(p.hx, p.hz) < Math.max(q.hx, q.hz) + 0.1;
}
const volumeOf = (t: Thing) => roomOfPieces(t.list).max.reduce((n, v, k) => n * (v - roomOfPieces(t.list).min[k]), 1);
