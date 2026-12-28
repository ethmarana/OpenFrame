import { library as moves } from '../animation/library.ts';
import { drawnScale, holdAt, numberAt, pointAt, segmentAt, type Act, type ActorTrack, type ObjectTrack, type Vec } from './compile.ts';

// What someone attends to from a frame on: a person, a thing or a point. Without `on`
// they look where they are going, or ahead. `held` means a thing in their own hands.
export type Focus = { start: number; on?: string | Vec; held?: boolean };

export type Attending = {
  id: string;
  actors: Map<string, ActorTrack>;
  objects: Map<string, ObjectTrack>;
  speaker?: string;
  from: number; // where the sentence began, before this shot
  frames: number;
};

const WATCHED = new Set(['read', 'phone', 'knit', 'eat', 'drink']); // looks at what is in the hand
const TOGETHER = new Set(['hug', 'handshake', 'high-five']);
const EARSHOT = 14;

const awake = (t: ActorTrack, f: number) => !t.acts.some((a) => a.start <= f && f < a.end && (a.action === 'sleep' || a.action === 'lie'));
const during = (a: Act, f: number) => a.start <= f && f < a.end;
const apart = (a: ActorTrack, b: ActorTrack, f: number) => {
  const [p, q] = [pointAt(a.position, f), pointAt(b.position, f)];
  return Math.hypot(p[0] - q[0], p[2] - q[2]);
};

// The one thing that has someone's attention at a frame, most important first.
function focusAt({ id, actors, objects, speaker }: Attending, f: number): Omit<Focus, 'start'> {
  const me = actors.get(id)!;
  const mine = (o: ObjectTrack) => {
    const h = holdAt(o, f);
    return h.holder === id && !h.worn;
  };
  // The newest gesture is what they are busy with.
  const busy = me.acts.findLast((a) => during(a, f) && moves[a.action].layer !== 'body' && a.action !== 'reach');
  // Asked for by the script. It lasts until they turn to something else themselves.
  const asked = me.heeds.findLast((h) => h.start <= f);
  if (asked?.target !== undefined && !(busy && busy.start > asked.start && (WATCHED.has(busy.action) || busy.action === 'type'))) return { on: asked.target };
  // Something passing from hand to hand, picked up, put down or thrown.
  for (const [name, o] of objects) {
    const i = o.holds.findLastIndex((h) => h.start <= f + 9);
    const [last, before] = [o.holds[i], o.holds[i - 1]];
    if (!last || !before) continue;
    if (last.thrown?.by === id && f >= last.start && f < last.thrown.until + 8) return { on: name };
    if (Math.abs(f - last.start) > 9 || last.holder === before.holder || last.thrown) continue;
    if (last.holder && before.holder && (last.holder === id || before.holder === id) && actors.has(last.holder) && actors.has(before.holder))
      return f < last.start ? { on: name } : { on: last.holder === id ? before.holder : last.holder };
    if (last.holder === id || before.holder === id) return { on: name };
  }
  const partner = me.acts.findLast((a) => during(a, f) && TOGETHER.has(a.action));
  if (typeof partner?.target === 'string') return { on: partner.target };
  // Whoever talks looks at the one they talk to, also up from their work.
  const others = [...actors].filter(([other, t]) => other !== id && apart(me, t, f) < EARSHOT).sort((a, b) => apart(me, a[1], f) - apart(me, b[1], f));
  if (speaker === id && others.length) return { on: others[0][0] };
  if (busy?.action === 'type' && busy.target !== undefined) return { on: busy.look ?? busy.target };
  if (busy && WATCHED.has(busy.action)) for (const [name, o] of objects) if (mine(o)) return { on: name, held: true };
  if (busy?.target !== undefined && f < busy.start + moves[busy.action].length + 10) return { on: busy.target };
  const walking = me.position.segments.some((s) => s.start <= f && f < s.end);
  if (speaker && !walking && others.some(([other]) => other === speaker)) return { on: speaker };
  return {};
}

export function attention(who: Attending): Focus[] {
  const me = who.actors.get(who.id)!;
  // Attention can only change where something starts or ends.
  const marks = new Set([who.from]);
  const add = (...fs: number[]) => fs.forEach((f) => f > who.from && f < who.frames && marks.add(Math.ceil(f)));
  for (const a of me.acts) add(a.start, a.end, a.start + moves[a.action].length + 10);
  for (const h of me.heeds) add(h.start);
  for (const [, t] of who.actors) for (const s of t.position.segments) add(s.start, s.end);
  for (const [, o] of who.objects) for (const h of o.holds) add(h.start - 9, h.start, h.start + 10, (h.thrown?.until ?? 0) + 8);
  const out: Focus[] = [];
  for (const f of [...marks].sort((a, b) => a - b)) {
    const now = awake(me, f) ? focusAt(who, f) : {};
    const last = out.at(-1);
    if (!last || String(last.on) !== String(now.on) || last.held !== now.held) out.push({ start: f, ...now });
  }
  return out;
}

// Where a standing body turns when the head alone would not get there: far enough
// that the neck does the rest in comfort.
const NECK = 1.05,
  EASY = 0.6;
export function bodyTurns(who: Attending, focus: Focus[], place: (on: string | Vec, f: number) => Vec | undefined) {
  const me = who.actors.get(who.id)!;
  const out: { start: number; angle: number }[] = [];
  // Also when they arrive somewhere, with the same thing still on their mind.
  const arrivals = me.position.segments.filter((s) => s.end < who.frames).map((s) => ({ ...focus.findLast((x) => x.start <= s.end), start: s.end }) as Focus);
  for (const { start, on, held } of [...focus, ...arrivals].sort((a, b) => a.start - b.start)) {
    // What turned before the cut has turned already.
    if (start < 0 || on === undefined || held || me.position.segments.some((s) => s.start <= start && s.end > start)) continue;
    if (me.acts.some((a) => during(a, start) && (a.seat !== undefined || moves[a.action].posture || a.action === 'type'))) continue;
    const at = place(on, start);
    if (!at) continue;
    const [x, , z] = pointAt(me.position, start);
    if (Math.hypot(at[0] - x, at[2] - z) < 0.3 * drawnScale(me, start)) continue;
    const turning = segmentAt(me.facing, start);
    const facing = turning && turning.end > start ? turning.to : numberAt(me.facing, start);
    const off = Math.atan2(Math.sin(Math.atan2(at[0] - x, at[2] - z) - facing), Math.cos(Math.atan2(at[0] - x, at[2] - z) - facing));
    // Of the two ways to stand half turned, the one that shows more to the audience.
    const way = facing + off;
    const open = Math.atan2(Math.sin(way), Math.cos(way));
    if (Math.abs(off) > NECK) out.push({ start, angle: typeof on === 'string' && who.actors.has(on) ? way - Math.sign(open) * Math.min(EASY, Math.abs(open)) : way - Math.sign(off) * EASY });
  }
  return out;
}
