import { fromTorso, type Vec as Point } from '../animation/rig.ts';
import type { CompiledScene } from './compile.ts';
import { evaluate, wornAt, type Snapshot } from './evaluate.ts';
import { groundOf, within } from './placement.ts';
import { boxesOf, boxOf, covers, laid, overlap, piecesOf, roomOfPieces, type Box, type Piece } from './shape.ts';

// What still looks wrong in a finished project: things in the air, things cut
// through by others, worn things off the body and hidden faces. It only reads the
// drawn frames, so it does not repeat how they were arranged.
export type Defect = {
  shot: number; // from 0
  frame: number; // of the video
  kind: 'floating' | 'intersecting' | 'through' | 'worn' | 'face' | 'crowded';
  ids: string[];
  amount: number; // in scene units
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
    // Something in the air for a moment is being thrown or handed over.
    for (const f of new Set([0, last >> 1, last])) {
      const frame = begin + f;
      const { actors, objects } = evaluate(scene, frame);
      const flying = (id: string) => {
        const holds = scene.shots[line].objects.get(id)!.holds.findLast((h) => h.start <= f);
        return Boolean(holds?.thrown && f < holds.thrown.until);
      };
      const things = objects.filter((o) => !flying(o.id)).map((o) => ({ id: o.id, o, boxes: boxesOf(listOf(o), o), whole: boxOf(roomOfPieces(listOf(o)), o) }));
      things.forEach((t, i) => {
        // Held up by the ground, by a surface or by something else.
        const others = things.filter((x) => x !== t).flatMap((x) => x.boxes);
        const below = [...ground.floor.map((g) => ({ box: g.box, y: g.y })), ...ground.tops, ...ground.small.map((s) => ({ box: s.box, y: s.box.y1 })), ...others.map((box) => ({ box, y: box.y1 }))];
        const feet = t.boxes.filter((b) => b.y0 < t.whole.y0 + 0.05);
        const gap = Math.min(...feet.flatMap((b) => below.filter((s) => s.y <= b.y0 + 0.05 && s.y > b.y0 - 6 && (covers(s.box, b.x, b.z) || overlap({ ...s.box, y0: 0, y1: 1 }, { ...b, y0: 0, y1: 1 }) > 0.02)).map((s) => b.y0 - s.y)), ground.floor.length ? Infinity : Math.max(0, t.whole.y0));
        const hung = ground.walls.some((w) => (t.whole.x - w.at[0]) * w.into[0] + (t.whole.z - w.at[2]) * w.into[2] < 0.2 + Math.max(t.whole.hx, t.whole.hz));
        if (gap > DEEP && !hung && t.whole.y0 < 2.2) add({ shot: line, frame, kind: 'floating', ids: [t.id], amount: Math.min(9, gap) });
        const cut = (box: Box, boxes = t.boxes) => Math.max(0, ...boxes.map((b) => overlap(b, box)));
        const scenery = Math.max(0, ...[...ground.fixed, ...ground.small.filter((s) => !shot.place?.cleared?.includes(s.loose)).map((s) => s.box)].filter((b) => overlap(b, t.whole) > DEEP).map((b) => cut(b)));
        if (scenery > DEEP) add({ shot: line, frame, kind: 'intersecting', ids: [t.id, shot.location], amount: scenery });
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
      bodies.forEach(({ a, spot, boxes }, i) => {
        for (const t of things) {
          if (sitting.get(a.id)?.has(t.id)) continue;
          const deep = Math.max(0, ...boxes.flatMap((b) => t.boxes.map((x) => overlap(b, x))));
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
