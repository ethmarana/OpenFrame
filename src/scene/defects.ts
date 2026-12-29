import { fromTorso, SHOULDER, type Vec as Point } from '../animation/rig.ts';
import type { CompiledScene } from './compile.ts';
import { library as moves } from '../animation/library.ts';
import { evaluate, heldAt, wornAt, type Snapshot } from './evaluate.ts';
import { project } from '../render/camera.ts';
import { stageOf } from '../places/registry.ts';
import { hiddenLayers } from '../places/stage.ts';
import { groundOf, within } from './placement.ts';
import { boxesOf, boxOf, boxOfSolid, covers, laid, outside, overlap, piecesOf, roomOfPieces, type Box, type Piece } from './shape.ts';

// What still looks wrong in a finished project: things in the air, things cut
// through by others, worn things off the body and hidden faces. It only reads the
// drawn frames, so it does not repeat how they were arranged.
export type Defect = {
  shot: number; // from 0
  frame: number; // of the video
  kind: 'floating' | 'intersecting' | 'through' | 'worn' | 'face' | 'crowded' | 'covered' | 'unseen' | 'cut' | 'gaze' | 'use' | 'seat' | 'unstable';
  ids: string[];
  amount: number; // in scene units, as a share, or in degrees for `gaze`
};
const DEEP = 0.06;

type Thing = Snapshot['objects'][number];
const listOf = (o: Pick<Thing, 'parts' | 'item' | 'lay'>): Piece[] => (o.lay ? laid(piecesOf(o.parts, o.item)) : piecesOf(o.parts, o.item));

export function defectsOf(scene: CompiledScene): Defect[] {
  const found = new Map<string, Defect>();
  const add = (d: Defect) => {
    const key = [d.shot, d.kind, ...d.ids].join('|');
    const old = found.get(key);
    if (!old || old.amount < d.amount) found.set(key, { ...d, amount: +d.amount.toFixed(3) });
  };
  let begin = 0;
  scene.project.shots.forEach((shot, line) => {
    const last = shot.frames - 1;
    const ground = groundOf(shot);
    const sitting = new Map<string, Set<string>>();
    for (const s of scene.shots.slice(0, line + 1))
      if (s.shot.location === shot.location) for (const e of s.shot.events) if (e.do === 'act' && typeof e.target === 'string') sitting.set(e.who, (sitting.get(e.who) ?? new Set()).add(e.target));
    // Whatever changes hands is in reach of both, so it never leaps through the air.
    for (const [id, t] of scene.shots[line].objects)
      for (const { start } of t.holds) {
        if (start < 1 || start > last) continue;
        const [was, now] = [start - 1, start].map((f) => placeIn(evaluate(scene, begin + f), id));
        const gap = was && now ? Math.hypot(...sub(was, now)) : 0;
        const { min, max } = roomOfPieces(piecesOf(scene.project.objects.find((o) => o.id === id)!.parts, scene.props.get(id)));
        if (gap > 0.9 + Math.max(...max.map((v, k) => v - min[k])) / 2) add({ shot: line, frame: begin + start, kind: 'use', ids: [id], amount: Math.min(9, gap) });
      }
    for (const f of new Set([0, last >> 1, last])) {
      const frame = begin + f;
      const { actors, hidden: out, objects, camera, subjects } = evaluate(scene, frame);
      // Something in the air for a moment is being thrown or handed over.
      const flying = (id: string) => {
        // One in a move of its own may hover, too.
        if (objects.some((o) => o.id === id && ('moving' in o || 'rider' in o))) return true;
        const holds = scene.shots[line].objects.get(id)!.holds.findLast((h) => h.start <= f);
        return Boolean((holds?.thrown && f < holds.thrown.until) || (holds?.fell && f < holds.fell.until));
      };
      const things = objects.filter((o) => !flying(o.id)).map((o) => ({ id: o.id, o, boxes: boxesOf(listOf(o), o), whole: boxOf(roomOfPieces(listOf(o)), o) }));
      things.forEach((t, i) => {
        // Held up by the ground, by a surface or by something else.
        const others = things.filter((x) => x !== t).flatMap((x) => x.boxes);
        const below = [...ground.floor.map((g) => ({ box: g.box, y: g.y })), ...ground.tops, ...ground.small.map((s) => ({ box: s.box, y: s.box.y1 })), ...others.map((box) => ({ box, y: box.y1 }))];
        const feet = t.boxes.filter((b) => b.y0 < t.whole.y0 + 0.05);
        const gap = Math.min(...feet.flatMap((b) => below.filter((s) => s.y <= b.y0 + 0.05 && s.y > b.y0 - 6 && (covers(s.box, b.x, b.z) || overlap({ ...s.box, y0: 0, y1: 1 }, { ...b, y0: 0, y1: 1 }) > 0.02)).map((s) => b.y0 - s.y)), ground.floor.length ? Infinity : Math.max(0, t.whole.y0));
        const hung = ground.walls.some((w) => (t.whole.x - w.at[0]) * w.into[0] + (t.whole.z - w.at[2]) * w.into[2] < 0.2 + Math.max(t.whole.hx, t.whole.hz));
        // A lap holds things as well.
        const lap = actors.some((a) => [-1, 1].some((s) => {
          const { top, knee, ankle } = a.m.leg(s);
          const [from, to] = [worldOf(a, top), worldOf(a, knee ?? ankle)];
          const u = Math.max(0, Math.min(1, dot(sub([t.whole.x, from[1], t.whole.z], from), sub(to, from)) / Math.max(1e-6, dot(sub(to, from), sub(to, from)))));
          const on = from.map((v, k) => v + (to[k] - v) * u) as Point;
          return a.m.hip[1] < -0.05 && Math.hypot(on[0] - t.whole.x, on[2] - t.whole.z) < 0.55 * a.scale && Math.abs(t.whole.y0 - on[1] - 0.2 * a.scale) < 0.3 * a.scale;
        }));
        if (gap > DEEP && !hung && !lap && t.whole.y0 < 2.2) add({ shot: line, frame, kind: 'floating', ids: [t.id], amount: Math.min(9, gap) });
        // Resting on an edge only, it would tip over.
        if (gap <= DEEP && !hung && !lap && ground.floor.length) {
          const tip = tipOf(t.boxes, feet, below);
          if (tip > 0.05) add({ shot: line, frame, kind: 'unstable', ids: [t.id], amount: tip });
        }
        // A building stands among the scenery on purpose.
        const building = Math.max(t.whole.hx, t.whole.hz, (t.whole.y1 - t.whole.y0) / 2) > 4;
        const cut = (box: Box, boxes = t.boxes) => Math.max(0, ...boxes.map((b) => overlap(b, box)));
        const scenery = Math.max(0, ...[...ground.fixed, ...ground.small.filter((s) => !shot.place?.cleared?.includes(s.loose)).map((s) => s.box)].filter((b) => overlap(b, t.whole) > DEEP).map((b) => cut(b)));
        if (scenery > DEEP && !building) add({ shot: line, frame, kind: 'intersecting', ids: [t.id, shot.location], amount: scenery });
        for (const x of things.slice(0, i)) {
          if (overlap(x.whole, t.whole) <= DEEP || within({ ...t.o, list: listOf(t.o) }, { ...x.o, list: listOf(x.o) }) || within({ ...x.o, list: listOf(x.o) }, { ...t.o, list: listOf(t.o) })) continue;
          const deep = Math.max(0, ...x.boxes.map((b) => cut(b)));
          if (deep > DEEP) add({ shot: line, frame, kind: 'intersecting', ids: [x.id, t.id], amount: deep });
        }
      });
      const bodies = actors.map((a) => {
        const { hip, torso } = a.m.trunk;
        const spot = { at: a.position, facing: a.facing, scale: a.scale };
        const top = fromTorso([0, 0.96, 0], a.m.trunk);
        const [low, high] = [Math.min(hip[1], top[1]), Math.max(hip[1], top[1])];
        const [z0, z1] = [Math.min(hip[2], top[2]) - 0.22, Math.max(hip[2], top[2]) + 0.22];
        const boxes = Math.abs(torso[0]) > 1 ? [] : [boxOf({ min: [hip[0] - 0.46, low, z0], max: [hip[0] + 0.46, high, z1] }, spot)];
        for (const s of [-1, 1]) {
          const { top: from, ankle } = a.m.leg(s);
          if (Math.abs(torso[0]) < 1) boxes.push(boxOf({ min: [s * 0.24 - 0.2, 0.06, ankle[2] - 0.2], max: [s * 0.24 + 0.2, Math.max(0.3, Math.min(from[1], 0.9) - 0.25), ankle[2] + 0.2] }, spot));
        }
        return { a, spot, boxes };
      });
      // What the camera shows of the people: is a face behind something, does the one
      // who talks appear, and is anybody cut off at the edge by the head?
      const { type } = shot.camera;
      if (!['insert', 'first-person', 'black', 'fly', 'pan'].includes(type)) {
        const onScreen = (p: Point) => project(camera, p);
        const inside = (p: Point) => {
          const at = onScreen(p);
          return at !== null && at.x > 0.01 && at.x < 0.99 && at.y > 0.01 && at.y < 0.99;
        };
        // Scenery as the camera draws it, without the walls it stands behind.
        const place = shot.place && stageOf(shot.place);
        const gone = place && hiddenLayers(place, [camera.position]);
        const drawn = (place?.solids ?? []).filter((s) => s.part !== 'room' && !gone!.has(s.layer) && !(s.loose && shot.place!.cleared?.includes(s.loose))).map(boxOfSolid);
        const scenery = [...drawn, ...things.flatMap((t) => t.boxes)];
        for (const { a } of bodies) {
          const head = (at: Point) => wornAt(a, { bone: 'head', at });
          const [middle, front] = [head([0, 0, 0]), head([0, 0, 0.3])];
          const face = [head([-0.13, 0.02, 0.32]), head([0.13, 0.02, 0.32]), head([0, -0.12, 0.32])];
          const look = sub(front, middle),
            to = sub(camera.position, middle);
          const turned = (Math.acos(dot(look, to) / Math.hypot(...look) / Math.hypot(...to)) * 180) / Math.PI;
          const walls = scenery.filter((b) => apart([b.x, (b.y0 + b.y1) / 2, b.z], camera.position, middle) < Math.hypot(b.hx, b.hz, (b.y1 - b.y0) / 2) + 0.4);
          const blocked = (p: Point) => {
            const ray = sub(p, camera.position);
            const length = Math.hypot(...ray);
            for (let u = 0.15; u < length - 0.06; u += 0.06) {
              const at = camera.position.map((v, k) => v + (ray[k] * u) / length) as Point;
              if (walls.some((b) => at[1] > b.y0 && at[1] < b.y1 && covers(b, at[0], at[2]))) return true;
              for (const other of bodies) {
                if (other.a !== a && other.boxes.some((b) => at[1] > b.y0 && at[1] < b.y1 && covers(b, at[0], at[2]))) return true;
                if (other.a !== a && Math.hypot(...sub(at, wornAt(other.a, { bone: 'head', at: [0, 0, 0] }))) < 0.33 * other.a.scale) return true;
                if (reachOfArm(other.a).some(([from, hand]) => apart(at, from, hand) < 0.21 * other.a.scale)) return true;
              }
            }
            return false;
          };
          const main = subjects[0]?.id === a.id || (type !== 'over-shoulder' && subjects.some((s) => s.id === a.id));
          const speaks = shot.speaker === a.id;
          const seen = inside(middle);
          const hidden = face.filter(blocked).length / face.length;
          if (main && seen && (hidden > 0.3 || turned > 105)) add({ shot: line, frame, kind: 'covered', ids: [a.id], amount: Math.max(hidden, turned > 105 ? turned / 180 : 0) });
          const alone = shot.camera.target !== undefined && ![shot.camera.target].flat().includes(a.id);
          if (speaks && (main || !alone || ['wide', 'pull', 'orbit'].includes(type)) && (!seen || hidden > 0.6 || turned > 100)) add({ shot: line, frame, kind: 'unseen', ids: [a.id], amount: seen ? Math.max(hidden, turned / 180) : 1 });
          // Shoulders or an arm in the picture without the head they belong to.
          const parts = [worldOf(a, fromTorso([0, 0.6, 0], a.m.trunk)), ...reachOfArm(a).flatMap(([from, hand]) => [from, mean(from, hand), hand])];
          const near = onScreen(middle);
          const shown = parts.filter(inside).length;
          if (type !== 'over-shoulder' && !seen && shown >= 2 && (!near || near.depth < 14)) add({ shot: line, frame, kind: 'cut', ids: [a.id], amount: shown / parts.length });
        }
      }
      // Does everyone sit on a seat, and have what they use at their hands?
      const solid = [...ground.fixed, ...ground.small.map((s) => s.box), ...(shot.place ? stageOf(shot.place).solids.map(boxOfSolid) : []), ...things.flatMap((t) => t.boxes)];
      for (const { a, spot } of bodies)
        for (const act of scene.shots[line].actors.get(a.id)!.acts.filter((x) => x.start <= f - 32 && f < x.end)) {
          // A later gesture has taken the hands off it.
          const freed = scene.shots[line].actors.get(a.id)!.acts.some((x) => x.start > act.start && x.start <= f && f < x.end + 12 && moves[x.action].layer === 'upper' && x.action !== act.action && moves[x.action].uses.some((u) => u === 'right arm' || u === 'left arm'));
          if (act === scene.shots[line].actors.get(a.id)!.acts.findLast((x) => x.start <= f && moves[x.action].layer === 'body') && (act.action === 'sit' || act.action === 'rock') && Math.abs(a.m.hip[1]) > 0.01) {
            const hips = outside(a.m.trunk.hip, spot);
            const print = { ...boxOf({ min: [-0.12, 0, -0.12], max: [0.12, 1, 0.12] }, { ...spot, at: [hips[0], 0, hips[2]] }), y0: 0, y1: 1 };
            const gap = act.seat === undefined ? 9 : Math.min(9, ...solid.filter((b) => overlap({ ...b, y0: 0, y1: 1 }, print) > 0.05).map((b) => Math.abs(b.y1 - hips[1])));
            if (gap > 0.12 * Math.max(1, a.scale)) add({ shot: line, frame, kind: 'seat', ids: [a.id], amount: gap });
          }
          const hands = reachOfArm(a).map(([, hand]) => hand);
          const gapTo = (boxes: Box[]) => Math.min(9, ...hands.flatMap((h) => boxes.map((b) => gapOf(b, h))));
          if (!freed && act.action === 'type' && typeof act.target === 'string') {
            const t = things.find((x) => x.id === act.target);
            if (!t) continue;
            const gap = gapTo(t.boxes);
            const eyes = wornAt(a, { bone: 'head', at: [0, 0, 0] });
            const way = shows(t.o) ? Math.atan2(eyes[0] - t.whole.x, eyes[2] - t.whole.z) : t.o.facing;
            const behind = Math.abs(Math.atan2(Math.sin(way - t.o.facing), Math.cos(way - t.o.facing))) > 1.35;
            if (gap > 0.35 * a.scale || behind) add({ shot: line, frame, kind: 'use', ids: [a.id, t.id], amount: behind ? 9 : gap });
          }
          if (!freed && moves[act.action].needs === 'object' && moves[act.action].mode === 'loop') {
            const gap = Math.min(9, ...a.held.map((o) => gapTo(boxesOf(listOf(o), { at: heldAt(a, o), facing: a.facing + a.m.held.turn[1], scale: o.scale }))));
            if (gap > 0.35 * a.scale) add({ shot: line, frame, kind: 'use', ids: [a.id, act.action], amount: gap });
          }
        }
      // Does whoever is on their feet have ground under their soles?
      for (const { a } of bodies) {
        const t = scene.shots[line].actors.get(a.id)!;
        const pose = t.acts.findLast((x) => x.start <= f && moves[x.action].layer === 'body');
        if (a.mount || t.acts.some((x) => x.move && x.start <= f && f < x.end) || !ground.floor.length || t.acts.some((x) => x.start <= f && f < x.end && (moves[x.action].seat || ['jump', 'fall', 'dance', 'kneel', 'treadmill', 'run', 'celebrate', 'stomp', 'laugh', 'hug'].includes(x.action))) || (pose && moves[pose.action].posture)) continue;
        const soles = [-1, 1].map((s) => worldOf(a, a.m.leg(s).foot));
        const under = [...ground.floor.map((g) => ({ box: g.box, y: g.y })), ...solid.map((box) => ({ box, y: box.y1 }))];
        const gap = Math.min(...soles.map(([x, y, z]) => Math.min(9, ...under.filter((s) => covers(s.box, x, z, 0.1)).map((s) => Math.abs(y - s.y)), ...(under.some((s) => covers(s.box, x, z, 0.1)) ? [] : [Math.abs(y)]))));
        if (gap > 0.12) add({ shot: line, frame, kind: 'floating', ids: [a.id], amount: gap });
      }
      // Is everybody looking at something that makes sense right now?
      for (const { a } of bodies) {
        const t = scene.shots[line].actors.get(a.id)!;
        const doing = t.acts.filter((x) => x.start <= f && f < x.end);
        // Asleep, on the move, dancing and the like; and just after a change the eyes are on their way.
        if (doing.some((x) => ['custom', 'sleep', 'lie', 'fall', 'dance', 'wish', 'facepalm', 'bow', 'cry', 'think', 'laugh', 'sneeze', 'look', 'shake'].includes(x.action)) || t.position.segments.some((s) => s.start <= f && f < s.end + 12)) continue;
        const middle = wornAt(a, { bone: 'head', at: [0, 0, 0] });
        const front = wornAt(a, { bone: 'head', at: [0, 0, 1] });
        const flat = Math.atan2(front[0] - middle[0], front[2] - middle[2]) + 0.45 * a.m.gaze[0];
        const others = [...actors, ...out].filter((x) => x !== a && Math.hypot(...sub(x.position, a.position)) < 12);
        const wanted: Point[][] = [];
        // Every point of the thing counts, seen from above: heads tip only a little.
        const thing = (id: string) => things.filter((x) => x.id === id).map((x) => x.boxes.flatMap((b) => [[b.x, b.y1, b.z], ...[-1, 1].flatMap((i) => [-1, 1].map((j) => [b.x + i * b.hx * b.cos + j * b.hz * b.sin, b.y1, b.z - i * b.hx * b.sin + j * b.hz * b.cos]))] as Point[]));
        const headOf = (x: Actor) => [wornAt(x, { bone: 'head', at: [0, 0, 0] })];
        const recent = (from: number) => f - from < 16 && from > 0;
        const told = scene.shots[line].timed.filter(({ event, start }) => event.do === 'face' && event.who === a.id && start <= f).at(-1);
        const used = doing.findLast((x) => x.action === 'type');
        if (told && recent(told.start)) continue;
        if (told && told.event.do === 'face') {
          if (told.event.to === 'camera') continue;
          const { to } = told.event;
          wanted.push(...(typeof to !== 'string' ? [[to as Point]] : others.some((x) => x.id === to) ? others.filter((x) => x.id === to).map(headOf) : thing(to)));
        }
        if (used && typeof used.target === 'string') wanted.push(...thing(used.target));
        if (a.held.length && doing.some((x) => ['read', 'phone', 'knit', 'eat', 'drink'].includes(x.action))) wanted.push([worldOf(a, fromTorso([0, 0.5, 0.62], a.m.trunk))]);
        if (shot.speaker === a.id) wanted.push(...others.map(headOf));
        else if (shot.speaker && !wanted.length) wanted.push(...others.filter((x) => x.id === shot.speaker).map(headOf));
        if (!wanted.length || doing.some((x) => recent(x.start) || (x.action === 'throw' && f < x.start + 60)) || scene.shots[line].timed.some(({ event, start }) => ['take', 'give', 'put', 'wear', 'move'].includes(event.do) && start <= f && f < start + 40)) continue;
        const off = Math.min(...wanted.flat().map((p) => Math.abs(Math.atan2(Math.sin(Math.atan2(p[0] - middle[0], p[2] - middle[2]) - flat), Math.cos(Math.atan2(p[0] - middle[0], p[2] - middle[2]) - flat))))) * (180 / Math.PI);
        if (off > 35) add({ shot: line, frame, kind: 'gaze', ids: [a.id], amount: off });
      }
      bodies.forEach(({ a, spot, boxes }, i) => {
        for (const t of things) {
          if (sitting.get(a.id)?.has(t.id) || a.mount?.on === t.id) continue;
          // Thighs hidden in the wood of a table top are as good as under it.
          const tucked = (b: Box, x: Box) => a.m.hip[1] < -0.05 && b.y1 < x.y1 && b.y0 < x.y0;
          const deep = Math.max(0, ...boxes.flatMap((b) => t.boxes.map((x) => (tucked(b, x) ? 0 : overlap(b, x)))));
          if (deep > DEEP) add({ shot: line, frame, kind: 'through', ids: [t.id, a.id], amount: deep });
        }
        for (const b of bodies.slice(0, i)) {
          const near = Math.max(0, ...boxes.slice(0, 1).flatMap((x) => b.boxes.slice(0, 1).map((y) => overlap(x, y))));
          const partners = scene.shots[line].actors.get(a.id)!.acts.some((x) => ['hug', 'handshake', 'high-five'].includes(x.action));
          if (near > DEEP && !partners) add({ shot: line, frame, kind: 'crowded', ids: [b.a.id, a.id], amount: near });
        }
        // Held things: not inside the hand, the body or in front of the face.
        for (const o of a.held) {
          const pieces = piecesOf(o.parts, o.item);
          const corners = cornersOf(pieces).map((p) => fromHeld(p, o.scale / a.scale, a));
          const inTrunk = Math.max(0, ...corners.map(([x, y, z]) => (y < 0 ? 0 : Math.min(0.48 - Math.abs(x), 0.96 - y, 0.24 - Math.abs(z)))));
          if (inTrunk > DEEP) add({ shot: line, frame, kind: 'through', ids: [o.id, a.id], amount: inTrunk });
          // From straight ahead, how much of the face is behind it.
          const cover = coverOf(corners);
          if (cover > 0.25 && !['drink', 'eat'].some((x) => scene.shots[line].actors.get(a.id)!.acts.some((y) => y.action === x))) add({ shot: line, frame, kind: 'face', ids: [o.id, a.id], amount: cover });
        }
        for (const o of a.worn) {
          const at = wornAt(a, o);
          const room = roomOfPieces(piecesOf(o.parts, o.item));
          const box = boxOf(room, { at, facing: spot.facing, scale: o.scale * a.scale });
          const anchor = wornAt(a, { bone: o.bone, at: o.bone === 'torso' ? [0, 0.9, 0] : [0, 0, 0] });
          const away = Math.hypot(Math.max(0, Math.abs(box.x - anchor[0]) - box.hx), Math.max(0, box.y0 - anchor[1], anchor[1] - box.y1), Math.max(0, Math.abs(box.z - anchor[2]) - box.hz));
          if (away > 0.5 * a.scale) add({ shot: line, frame, kind: 'worn', ids: [o.id, a.id], amount: away });
        }
      });
    }
    begin += shot.frames;
  });
  return [...found.values()].sort((a, b) => a.shot - b.shot || b.amount - a.amount);
}

type Actor = Snapshot['actors'][number];
// How far the centre of mass is outside what a thing stands on; 0 when it is stable.
function tipOf(boxes: Box[], feet: Box[], below: { box: Box; y: number }[]) {
  const on: [number, number][] = [];
  // Where a place says nothing about its ground, that is level with zero.
  const plain = { box: { x: 0, z: 0, hx: 1e3, hz: 1e3, sin: 0, cos: 1, y0: -1, y1: 0 }, y: 0 };
  for (const b of feet)
    for (const s of [...below, plain]) {
      if (Math.abs(s.y - b.y0) > 0.07 || overlap({ ...s.box, y0: 0, y1: 1 }, { ...b, y0: 0, y1: 1 }) <= 0) continue;
      for (const i of [-1, -0.5, 0, 0.5, 1])
        for (const j of [-1, -0.5, 0, 0.5, 1]) {
          const [u, v] = [i * b.hx, j * b.hz];
          const p: [number, number] = [b.x + u * b.cos + v * b.sin, b.z - u * b.sin + v * b.cos];
          if (covers(s.box, p[0], p[1]) && (s !== plain || !below.some((x) => x.y > -1 && x.y < 0.12 && covers(x.box, p[0], p[1])))) on.push(p);
        }
    }
  if (!on.length) return 0; // `floating` tells about it
  const mass = boxes.map((b) => b.hx * b.hz * Math.max(0.01, b.y1 - b.y0));
  const all = mass.reduce((n, m) => n + m, 0);
  const [x, z] = [boxes.reduce((n, b, i) => n + b.x * mass[i], 0) / all, boxes.reduce((n, b, i) => n + b.z * mass[i], 0) / all];
  // Outside the hull when some direction has everything it stands on to one side.
  let out = 0;
  for (let a = 0; a < 2 * Math.PI; a += Math.PI / 12) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    out = Math.max(out, x * c + z * s - Math.max(...on.map(([p, q]) => p * c + q * s)));
  }
  return out;
}
// Whether it has a screen that can be watched from the front only.
const shows = (o: Pick<Thing, 'parts' | 'item'>) => (o.parts ?? (o.item?.model.type === 'parts' ? o.item.model.parts : [])).some((x) => x.screen);
// Both arms, each from shoulder to hand.
const reachOfArm = (a: Actor) => [-1, 1].map((s) => [worldOf(a, fromTorso([s * SHOULDER[0], SHOULDER[1], 0], a.m.trunk)), worldOf(a, a.m.hand(s))]);
// How far a point is from a box; 0 inside it.
const gapOf = (b: Box, [x, y, z]: Point) => {
  const [dx, dz] = [x - b.x, z - b.z];
  return Math.hypot(Math.max(0, Math.abs(dx * b.cos - dz * b.sin) - b.hx), Math.max(0, b.y0 - y, y - b.y1), Math.max(0, Math.abs(dx * b.sin + dz * b.cos) - b.hz));
};
// Where something is, in a hand or not.
const placeIn = ({ actors, hidden, objects }: Snapshot, id: string): Point | undefined => {
  for (const a of [...actors, ...hidden]) for (const o of a.held) if (o.id === id) return heldAt(a, o);
  return objects.find((o) => o.id === id)?.at;
};
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mean = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const worldOf = (a: Actor, p: Point): Point => outside(p, { at: a.position, facing: a.facing, scale: a.scale });
// From a point to the line between two others.
function apart(p: Point, a: Point, b: Point) {
  const way = sub(b, a);
  const u = Math.max(0, Math.min(1, dot(sub(p, a), way) / (dot(way, way) || 1)));
  return Math.hypot(...sub(p, a.map((v, k) => v + way[k] * u) as Point));
}
const cornersOf = (list: readonly Piece[]) => {
  const { min, max } = roomOfPieces(list);
  const out: Point[] = [];
  for (const x of [0, 0.5, 1]) for (const y of [0, 0.25, 0.5, 0.75, 1]) for (const z of [0, 1]) out.push([min[0] + (max[0] - min[0]) * x, min[1] + (max[1] - min[1]) * y, min[2] + (max[2] - min[2]) * z]);
  return out;
};
// A point of a held object, in torso space.
function fromHeld([x, y, z]: Point, scale: number, a: Actor): Point {
  const o = a.held[0];
  const g = o.item?.attach.grip ?? [0, 0, 0];
  const [pitch, yaw] = a.m.held.turn;
  const v = [(x - g[0]) * scale, (y - g[1]) * scale, (z - g[2]) * scale];
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const [px, pz] = [v[0] * c + v[2] * s, v[2] * c - v[0] * s];
  const [d, e] = [Math.cos(pitch), Math.sin(pitch)];
  return [px + a.m.held.at[0], v[1] * d - pz * e + a.m.held.at[1], v[1] * e + pz * d + a.m.held.at[2]];
}
function coverOf(corners: Point[]) {
  const ahead = corners.filter((p) => p[2] > 0.2);
  if (!ahead.length) return 0;
  const [x0, x1] = [Math.min(...ahead.map((p) => p[0])), Math.max(...ahead.map((p) => p[0]))];
  const y1 = Math.max(...ahead.map((p) => p[1])),
    y0 = Math.min(...ahead.map((p) => p[1]));
  // The face: half a unit wide, from the chin to the brows.
  const wide = Math.max(0, Math.min(0.26, x1) - Math.max(-0.26, x0)) / 0.52;
  const tall = Math.max(0, Math.min(1.38, y1) - Math.max(0.98, y0)) / 0.4;
  return wide * tall;
}
