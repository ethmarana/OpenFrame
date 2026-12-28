import assert from 'node:assert/strict';
import test from 'node:test';
import { compile } from '../src/scene/compile.ts';
import { defectsOf } from '../src/scene/defects.ts';
import { evaluate, wornAt } from '../src/scene/evaluate.ts';
import { perform } from '../src/animation/Movement.ts';
import { toTorso } from '../src/animation/rig.ts';
import { random } from '../src/places/random.ts';
import { placeIds, placeOf, spotsOf } from '../src/places/registry.ts';
import { hiddenLayers } from '../src/places/stage.ts';
import { stageOf } from '../src/places/registry.ts';
import { sceneSchema } from '../src/scene/schema.ts';
import { join, unfight } from '../src/scene/shape.ts';
import { fitOf } from '../src/scene/wear.ts';

const box = (size, at = [0, 0, 0], more = {}) => ({ shape: 'box', size, color: '#888888', at, ...more });
const make = (objects, shots = [{}], more = {}) =>
  sceneSchema.parse({
    version: 2, title: 'T', cast: [{ id: 'a', model: 'chef' }, { id: 'b', model: 'luna' }], objects,
    shots: shots.map((s) => ({ location: 'living_room', frames: 60, characters: [{ id: 'a', at: [0, 0, 0.5] }], events: [], ...s })), ...more,
  });
const at = (scene, id) => scene.project.objects.find((o) => o.id === id).at;
const both = (project) => [false, true].map((place) => defectsOf(compile(project, [], { place })));

test('things stand on what is below them, at the height of the surface', () => {
  const objects = [
    { id: 'table', at: [2.4, 0, 0.6], parts: [box([1.8, 1, 1.1])] },
    { id: 'jar', at: [2.4, 1.3, 0.6], parts: [box([0.3, 0.4, 0.3])] }, // hovers over the table
    { id: 'crate', at: [-2.2, 0.7, 1.4], parts: [box([0.6, 0.6, 0.6])] }, // hovers over the floor
    { id: 'kite', at: [0, 3, 1], parts: [box([0.4, 0.4, 0.4])] }, // meant to be in the air
  ];
  const [before, after] = both(make(objects));
  assert.ok(before.some((d) => d.kind === 'floating'));
  assert.deepEqual(after, []);
  const scene = compile(make(objects));
  assert.ok(Math.abs(at(scene, 'jar')[1] - at(scene, 'table')[1] - 1) < 0.01);
  assert.ok(at(scene, 'crate')[1] < 0.1);
  assert.equal(at(scene, 'kite')[1], 3);
});

test('two things written at the same spot of a table stand side by side', () => {
  const objects = [
    { id: 'table', at: [2.4, 0, 0.6], parts: [box([1.8, 1, 1.1])] },
    { id: 'pad', at: [2.4, 1, 0.6], parts: [box([0.7, 0.15, 0.5])] },
    { id: 'cup', at: [2.4, 1, 0.6], parts: [box([0.2, 0.3, 0.2])] },
  ];
  const [before, after] = both(make(objects));
  assert.ok(before.some((d) => d.kind === 'intersecting'));
  assert.deepEqual(after, []);
  assert.deepEqual(make(objects).objects[2].at, [2.4, 1, 0.6], 'the saved project is left alone');
});

test('furniture is moved out from under the people, and the same way every time', () => {
  const objects = [{ id: 'table', at: [0, 0, 0.5], parts: [box([1.6, 1, 0.8])] }];
  const [before, after] = both(make(objects));
  assert.ok(before.some((d) => d.kind === 'through'));
  assert.deepEqual(after, []);
  assert.deepEqual(at(compile(make(objects)), 'table'), at(compile(make(objects)), 'table'));
});

test('small things of the place make room for the things of the script', () => {
  const place = make([]).shots[0].location;
  const small = stageOf(compile(make([])).project.shots[0].place).solids.filter((s) => s.loose && s.min[1] > 0.5)[0];
  const spot = [0, 1, 2].map((k) => (k === 1 ? small.min[1] : (small.min[k] + small.max[k]) / 2));
  const scene = compile(make([{ id: 'pad', at: spot, parts: [box([0.4, 0.05, 0.4])] }]));
  assert.ok(scene.project.shots[0].place.cleared.includes(small.loose), place);
  const left = stageOf(scene.project.shots[0].place).solids;
  assert.ok(!left.some((s) => s.loose === small.loose));
});

test('something put down beside a thing that is already there does not end up in it', () => {
  const objects = [
    { id: 'jar', at: [0.3, 0, 1.6], parts: [box([0.5, 0.5, 0.5])] },
    { id: 'can', holder: 'a', parts: [box([0.3, 0.3, 0.3])] },
  ];
  const scene = compile(make(objects, [{ events: [{ do: 'put', who: 'a', object: 'can', to: [0.3, 0, 1.6] }] }]));
  assert.deepEqual(defectsOf(scene).filter((d) => d.kind === 'intersecting'), []);
});

test('people on the same mark step apart, and gaps in an object close', () => {
  const cast = { characters: [{ id: 'a', at: [-0.4, 0, 0.5] }, { id: 'b', at: [0.4, 0, 0.5] }] };
  const { actors } = evaluate(compile(make([], [cast])), 0);
  assert.ok(Math.abs(actors[0].position[0] - actors[1].position[0]) > 1.85);
  const [, cabin] = join([box([2, 0.5, 1]), box([1, 0.4, 0.8], [0, 0.65, 0])]);
  assert.ok(Math.abs(cabin.at[1] - 0.5) < 0.04);
  const sparks = [box([0.1, 0.1, 0.1]), box([0.1, 0.1, 0.1], [0.3, 0.3, 0]), box([0.1, 0.1, 0.1], [-0.3, 0.5, 0]), box([0.1, 0.1, 0.1], [0, 0.9, 0])];
  assert.deepEqual(join(sparks), sparks);
  // Two pictures in the same plane of a screen would flicker.
  const [, one, two] = unfight([box([2, 1, 0.1]), box([1, 0.5, 0.1], [0, 0.2, 0]), box([0.8, 0.5, 0.1], [0.3, 0.3, 0])]);
  assert.ok(one.at[2] > 0.004 && two.at[2] > one.at[2] + 0.004);
});

test('worn things turn, bend and grow with the body, and come off again', () => {
  const chain = { id: 'chain', parts: [box([0.6, 0.5, 0.05])] };
  const project = make([{ ...chain, wornBy: 'a' }], [
    { events: [{ do: 'act', who: 'a', action: 'wave' }] },
    { characters: [{ id: 'a', facing: 180 }], events: [{ do: 'set', target: 'a', scale: 1.6 }] },
    { events: [{ do: 'take', who: 'a', object: 'chain' }] },
  ]);
  const scene = compile(project);
  assert.deepEqual(scene.issues, []);
  assert.deepEqual(scene.failed, []);
  const first = evaluate(scene, 10).actors[0];
  assert.equal(first.held.length, 0);
  assert.equal(first.m.held && first.worn[0].bone, 'torso');
  const front = wornAt(first, first.worn[0])[2] - first.position[2];
  const turned = evaluate(scene, 90).actors[0];
  assert.ok(front > 0.2 && wornAt(turned, turned.worn[0])[2] - turned.position[2] < -0.2);
  const end = evaluate(scene, 170).actors[0];
  assert.deepEqual([end.worn.length, end.held.length], [0, 1]);
  assert.deepEqual(defectsOf(scene).filter((d) => d.kind === 'worn'), []);
  assert.throws(() => make([{ ...chain, wornBy: 'a', holder: 'a' }]));
  // An event puts it on, and names choose the place.
  const later = compile(make([{ ...chain, holder: 'a' }], [{ events: [{ do: 'wear', who: 'a', object: 'chain' }] }]));
  assert.equal(evaluate(later, 50).actors[0].worn.length, 1);
  assert.equal(fitOf({ id: 'party_hat', parts: chain.parts }).bone, 'head');
});

test('held things rest on the hand and leave the face free', () => {
  for (const action of ['read', 'phone', 'wave', 'point', 'idle'])
    for (const size of [[0.5, 0.7, 0.05], [0.3, 0.55, 0.05], [0.4, 0.4, 0.05]]) {
      const events = action === 'idle' ? [] : [{ do: 'act', who: 'a', action }];
      const scene = compile(make([{ id: 'thing', holder: 'a', parts: [box(size)] }], [{ events }]));
      assert.deepEqual(defectsOf(scene).filter((d) => d.kind === 'face' || d.kind === 'through'), [], action + size);
    }
});

test('nobody spins at a cut, and turning round takes time', () => {
  const turn = (when) => compile(make([], [{ events: [{ do: 'face', who: 'a', to: [0, 0, -5], at: when }] }]));
  const facing = (scene, f) => Math.abs(evaluate(scene, f).actors[0].facing);
  assert.ok(facing(turn(0), 0) > 3);
  const slow = turn(0.5);
  assert.ok(facing(slow, 15) < 0.01 && facing(slow, 15 + 8) < 2.2 && facing(slow, 15 + 24) > 3);
});

test('whoever sits down where they stand at a cut is already seated', () => {
  const chair = { id: 'chair', at: [0, 0, 0.4], parts: [box([0.9, 0.9, 0.9]), box([0.9, 1, 0.12], [0, 0.9, -0.4])] };
  const scene = compile(make([chair], [{ events: [{ do: 'act', who: 'a', action: 'sit', target: 'chair' }] }]));
  const [first, last] = [0, 50].map((f) => evaluate(scene, f).actors[0].m.hip[1]);
  assert.ok(Math.abs(first - last) < 0.05);
});

test('a room goes on past a hidden wall, and the camera stays under its ceiling', () => {
  const place = compile(make([], [{ location: 'bedroom' }])).project.shots[0].place;
  const staged = stageOf(place);
  const south = staged.walls.find((w) => w.layer === 'south').at;
  const seen = (layer, eye) => !hiddenLayers(staged, [eye]).has(layer);
  const out = [0, 2, south[2] + 3];
  assert.ok(!seen('south', out) && seen('beyond_south', out) && seen('beyond_south_east', out) && !seen('corner_south_east', out));
  assert.ok(!seen('beyond_south_east', [0, 2, 0]));
  const top = staged.walls.find((w) => w.layer === 'top').at[1];
  for (const type of ['wide', 'high', 'pull', 'orbit', 'push']) {
    const scene = compile(make([], [{ location: 'bedroom', camera: { type }, characters: [{ id: 'a', at: [-3, 0, 0] }, { id: 'b', at: [3, 0, 0] }] }]));
    for (const f of [0, 30, 59]) assert.ok(evaluate(scene, f).camera.position[1] < top - 0.4, type);
  }
});

// Anything an AI might write: improvised things at random spots, some of them in
// the air, in each other, in the furniture or on somebody's mark.
export function anyScene(seed) {
  const r = random('mesh' + seed);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const near = (n) => +((r() - 0.5) * 2 * n).toFixed(2);
  const location = pick(placeIds.filter((id) => id !== 'town_above'));
  const objects = [{ id: 'table', at: [near(3), 0, near(1.5)], parts: [box([1.8, 0.1, 1], [0, 1, 0]), ...[[-0.8, -0.4], [0.8, -0.4], [-0.8, 0.4], [0.8, 0.4]].map(([x, z]) => box([0.1, 1, 0.1], [x, 0, z]))] }];
  for (let i = 0; i < 4; i++) {
    const on = r() < 0.5;
    const [x, , z] = objects[0].at;
    const size = [0.2 + r() * 0.5, 0.1 + r() * 0.6, 0.2 + r() * 0.4].map((v) => +v.toFixed(2));
    objects.push({ id: 'thing' + i, at: on ? [x + near(0.7), 1.1 + near(0.15), z + near(0.4)] : [near(3), r() < 0.5 ? 0 : +(r() * 1.5).toFixed(2), near(2)], parts: [box(size)] });
  }
  return make(objects, [{ location, characters: [{ id: 'a', at: [near(1.5), 0, near(0.8)] }, { id: 'b', at: [near(1.5), 0, near(0.8)] }] }]);
}
test('random scenes in every kind of place come out clean', () => {
  let [was, is, hidden] = [0, 0, 0];
  const left = [];
  for (let seed = 0; seed < 60; seed++) {
    // What the camera makes of random clutter is counted apart from how things stand.
    const picture = (d) => ['covered', 'unseen', 'cut'].includes(d.kind);
    const all = both(anyScene(seed));
    hidden += all[1].filter(picture).length;
    const [before, after] = all.map((list) => list.filter((d) => !picture(d)));
    was += before.length;
    is += after.length;
    if (after.length) left.push(seed + ' ' + after.map((d) => [d.kind, ...d.ids, d.amount]).join(' / '));
  }
  assert.ok(was > 100, String(was));
  assert.ok(is <= 0.03 * was, `${is} of ${was} left\n` + left.join('\n'));
  assert.ok(hidden <= 8, `${hidden} faces hidden or cut`);
});

test('hands stay off the face in reactions, and readers and knitters keep theirs up', () => {
  for (const action of ['gasp', 'react', 'laugh', 'think', 'celebrate', 'talk', 'clap', 'cry'])
    for (let f = 12; f < 45; f += 3) {
      const m = perform([{ action, start: 0, end: 60 }], f);
      for (const side of [-1, 1]) {
        const [x, y, z] = toTorso(m.hand(side), m.trunk);
        assert.ok(z < 0.2 || Math.abs(x) > 0.45 || y < 0.72, `${action} ${f} ${[x, y, z]}`);
      }
    }
  for (const action of ['read', 'knit', 'phone']) assert.ok(perform([{ action, start: 0, end: 90 }], 40).pitch < 0.22, action);
});

test('someone on a chair turns their head, not their body, so the chair back stays behind them', () => {
  const at = (shot) => {
    const s = compile(make([{ id: 'seat', prop: 'chair', at: [0, 0, 0], facing: 180 }], [
      { frames: 40, characters: [{ id: 'a', at: [0, 0, 0] }, { id: 'b', at: [2.2, 0, 0.4] }], events: [{ at: 0, do: 'act', who: 'a', action: 'sit', target: 'seat' }] },
      { frames: 40, characters: [{ id: 'a' }, { id: 'b' }], events: [{ at: 0, do: 'face', who: 'a', to: 'b' }] },
    ]));
    return evaluate(s, shot * 40 + 30).actors.find((x) => x.id === 'a');
  };
  const [before, after] = [at(0), at(1)];
  assert.ok(Math.abs(Math.cos(after.facing - Math.PI) - 1) < 1e-6);
  assert.ok(Math.abs(after.m.headYaw - before.m.headYaw) > 0.5, 'looks round');
});

test('a desk comes to its typist, and a laptop on it stands on the working side, also in an insert', () => {
  const scene = compile(make([
    { id: 'desk', prop: 'trading-desk', at: [0, 0, -1.6] }, { id: 'seat', prop: 'chair', at: [0, 0, -0.1], facing: 180 }, { id: 'course', prop: 'laptop', at: [0, 1.12, -1.6] },
  ], [
    { location: 'bedroom', frames: 40, characters: [{ id: 'a', at: [0, 0, -0.1], facing: 180 }], events: [{ do: 'act', who: 'a', action: 'sit', target: 'seat' }, { do: 'act', who: 'a', action: 'type', target: 'desk' }] },
    { location: 'bedroom', frames: 40, characters: [{ id: 'a' }], camera: { type: 'insert', target: ['course'] } },
  ]));
  const { actors: [a], objects } = evaluate(scene, 35);
  const keys = objects.find((o) => o.id === 'desk').at;
  for (const side of [-1, 1]) {
    const [, y, z] = a.m.hand(side).map((v, i) => (i === 2 ? a.position[2] - v * a.scale : a.position[1] + v * a.scale));
    assert.ok(Math.abs(z - (keys[2] + 0.42)) < 0.3 && y < keys[1] + 1.6, `hand ${side} at ${y} ${z}`);
  }
  assert.ok(evaluate(scene, 60).objects.some((o) => o.id === 'desk'), 'the desk stays under the laptop');
  assert.deepEqual(defectsOf(scene).filter((d) => d.kind === 'floating'), []);
});

test('the checks notice a covered face, a speaker out of sight and somebody cut off by the edge', () => {
  const kinds = (objects, shot) => new Set(defectsOf(compile(make(objects, [{ caption: 'hello there', speaker: 'a', ...shot }]), [], { place: false })).map((d) => d.kind));
  const pillars = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, at: [0.95 * Math.sin(i * 0.5236), 0, 0.5 + 0.95 * Math.cos(i * 0.5236)], parts: [box([0.6, 3.4, 0.6])] }));
  assert.ok(kinds(pillars, {}).has('covered'));
  const apart = { characters: [{ id: 'a', at: [-7, 0, 0.5] }, { id: 'b', at: [2, 0, 0.5] }], camera: { type: 'wide', target: ['b'] } };
  assert.ok(kinds([], apart).has('unseen'));
  const row = { location: 'square', characters: [{ id: 'a', at: [0, 0, 0.5] }, { id: 'b', at: [1.35, 0, 0.5] }], events: [{ do: 'act', who: 'b', action: 'wave' }], camera: { type: 'push', target: ['a'] } };
  assert.ok(kinds([], row).has('cut'));
  // Someone with nothing to do there steps out of the picture altogether.
  let out = 0;
  for (const x of [1.6, 1.9, 2.2, 2.5]) {
    const idle = compile(make([], [{ caption: 'hello there', speaker: 'a', ...row, location: 'park', characters: [{ id: 'a', at: [0, 0, 0.5] }, { id: 'b', at: [x, 0, 0.5] }], events: [] }]));
    assert.deepEqual(defectsOf(idle).filter((d) => d.kind === 'cut'), []);
    out += evaluate(idle, 20).hidden.length;
  }
  assert.ok(out > 0);
  // And stay quiet about a plain picture of one person.
  assert.equal(kinds([], {}).size, 0);
});
test('a wide keeps whoever talks in the picture, and a face is not filmed through a lid', () => {
  const talk = compile(make([], [{ caption: 'hello there', speaker: 'b', characters: [{ id: 'a', at: [-1.2, 0, 0.5] }, { id: 'b', at: [1.2, 0, 0.5] }], camera: { type: 'wide', target: ['a'] } }]));
  assert.deepEqual(defectsOf(talk).filter((d) => ['unseen', 'covered', 'cut'].includes(d.kind)), []);
  const desk = compile(make([], [{ location: 'classroom', caption: 'is it?', speaker: 'a', characters: [{ id: 'a', at: 'desk_3' }], camera: { type: 'close', target: ['a'] } }]));
  assert.deepEqual(defectsOf(desk).filter((d) => ['unseen', 'covered'].includes(d.kind)), []);
});

test('a letter is filmed from its reader\'s eyes, and close-ups see a face across a table', () => {
  const scene = compile(make([{ id: 'letter', prop: 'note', holder: 'a' }], [
    { characters: [{ id: 'a', at: [0, 0, 0.5] }], events: [{ do: 'act', who: 'a', action: 'read' }], camera: { type: 'insert', target: ['letter'] } },
    { caption: 'well', speaker: 'b', characters: [{ id: 'a', at: [-0.9, 0, 0.5], facing: 90 }, { id: 'b', at: [1.1, 0, 0.5], facing: -90 }], camera: { type: 'close', target: ['b'] } },
  ]));
  const [letter, close] = [evaluate(scene, 30), evaluate(scene, 90)];
  const [a] = letter.actors;
  assert.ok(letter.camera.position[2] < a.position[2] + 0.9 && letter.camera.position[1] > 1.6, String(letter.camera.position));
  const b = close.actors.find((x) => x.id === 'b');
  const way = Math.atan2(close.camera.position[0] - b.position[0], close.camera.position[2] - b.position[2]);
  assert.ok(Math.abs(Math.atan2(Math.sin(way - b.facing), Math.cos(way - b.facing))) < 1.2, String(way));
  assert.deepEqual(defectsOf(scene).filter((d) => ['unseen', 'covered', 'cut'].includes(d.kind)), []);
});

// The angle from where a face and its eyes point to a point in the world.
const look = (x, p) => {
  const [c, n] = [[0, 0, 0], [0, 0, 1]].map((at) => wornAt(x, { bone: 'head', at }));
  const off = Math.atan2(p[0] - c[0], p[2] - c[2]) - Math.atan2(n[0] - c[0], n[2] - c[2]) - 0.45 * x.m.gaze[0];
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 57.3;
};
test('everyone looks at what they are busy with, at whom they talk to and at whoever talks', () => {
  const people = [{ id: 'a', at: [-1.6, 0, 0.5] }, { id: 'b', at: [1.6, 0, 0.5] }];
  const talk = compile(make([], [{ caption: 'hello there', speaker: 'b', characters: people }, { caption: 'and now I walk', characters: people }]));
  const at = (scene, f) => Object.fromEntries(evaluate(scene, f).actors.map((x) => [x.id, x]));
  const { a, b } = at(talk, 30);
  assert.ok(look(a, b.position) < 25 && look(b, a.position) < 25, `${look(a, b.position)} ${look(b, a.position)}`);
  // Someone reading reads, until they have something to say.
  const letter = [{ id: 'letter', prop: 'note', holder: 'a' }];
  const read = { events: [{ do: 'act', who: 'a', action: 'read' }], characters: people };
  const quiet = at(compile(make(letter, [{ ...read, caption: 'so quiet' }])), 40).a;
  const loud = at(compile(make(letter, [{ ...read, caption: 'listen to this', speaker: 'a' }])), 40).a;
  assert.ok(quiet.m.pitch > loud.m.pitch + 0.02 || look(quiet, b.position) > 40);
  assert.ok(look(loud, b.position) < 30, String(look(loud, b.position)));
  // Asked to face the camera, they do, whoever talks.
  const lens = at(compile(make([], [{ caption: 'hello there', speaker: 'b', characters: people, events: [{ do: 'face', who: 'a', to: 'camera' }] }])), 40).a;
  assert.ok(look(lens, [-1.6, 0, 20]) < 15);
  // No neck turns further than sixty degrees, even to someone right behind.
  const behind = compile(make([], [{ caption: 'hello there', speaker: 'b', characters: [{ id: 'a', at: [0, 0, 0.5], facing: 0 }, { id: 'b', at: [0.3, 0, -2] }], events: [{ do: 'act', who: 'a', action: 'sit' }] }]));
  for (let f = 0; f < 60; f += 5) for (const x of evaluate(behind, f).actors) assert.ok(Math.abs(x.m.headYaw) < 1.2, `${x.id} ${x.m.headYaw} at ${f}`);
});
test('the gaze check sees somebody who looks away from whoever talks', () => {
  const scene = compile(make([], [{ caption: 'hello there', speaker: 'b', characters: [{ id: 'a', at: [-1.6, 0, 0.5] }, { id: 'b', at: [1.6, 0, 0.5] }] }]));
  const wrong = () => defectsOf(scene).filter((d) => d.kind === 'gaze').map((d) => d.ids[0]);
  assert.deepEqual(wrong(), []);
  const { a } = Object.fromEntries(scene.shots[0].actors);
  a.focus = [{ start: 0, on: [-30, 1.5, 0.5] }];
  a.facing.initial = -Math.PI / 2;
  a.facing.segments = [];
  assert.deepEqual(wrong(), ['a']);
});

test('whoever uses something is placed to use it: in reach, before its screen, hands on the keys', () => {
  const type = { do: 'act', who: 'a', action: 'type', target: 'laptop' };
  const wrong = (scene) => defectsOf(scene).filter((d) => ['use', 'seat', 'floating', 'through'].includes(d.kind));
  // Left on the far side of the room, with its back to them.
  const far = { id: 'laptop', prop: 'laptop', at: [3.4, 0, -1.2], facing: 180 };
  const seat = { id: 'chair', prop: 'chair', at: [0, 0, 0.5] };
  const table = { id: 'table', prop: 'table', at: [0, 0, 1.6] };
  const sat = [{ do: 'act', who: 'a', action: 'sit', target: 'chair' }, type];
  const project = make([far, seat, table], [{ location: 'park', frames: 90, events: sat }]);
  assert.ok(wrong(compile(project, [], { place: false })).some((d) => d.kind === 'use'));
  const scene = compile(project);
  assert.deepEqual(wrong(scene), []);
  assert.ok(at(scene, 'laptop')[1] > 1, 'on the table');
  // Without a table it is on their lap, and standing they go to it.
  const lap = compile(make([far, seat], [{ location: 'park', frames: 90, events: sat }]));
  assert.deepEqual(wrong(lap), []);
  assert.ok(Math.hypot(at(lap, 'laptop')[0] - at(lap, 'chair')[0], at(lap, 'laptop')[2] - at(lap, 'chair')[2]) < 1);
  const desk = [{ id: 'table', prop: 'table', at: [4, 0, -1] }, { id: 'laptop', prop: 'laptop', at: [4, 1.12, -1] }];
  assert.deepEqual(wrong(compile(make(desk, [{ location: 'park', frames: 90, events: [type] }]))), []);
});
test('hands stay below the chin at a high desk', () => {
  const s = compile(make([{ id: 'laptop', prop: 'laptop', at: [-5.1, 1.36, -4.4] }], [{ location: 'bedroom', frames: 90, characters: [{ id: 'a', at: 'desk_chair' }], events: [{ do: 'act', who: 'a', action: 'type', target: 'laptop' }] }]));
  const { m } = evaluate(s, 60).actors[0];
  for (const side of [-1, 1]) assert.ok(toTorso(m.hand(side), m.trunk)[1] < 0.7);
  assert.deepEqual(defectsOf(s).filter((d) => ['use', 'seat'].includes(d.kind)), []);
});
test('nothing leaps from hand to hand: people go up to what they take and to whom they give', () => {
  const apple = { id: 'apple', prop: 'apple', at: [3.2, 0, 1.4] };
  const people = [{ id: 'a', at: [-2.6, 0, 0.5] }, { id: 'b', at: [2.6, 0, 0.5] }];
  const s = compile(make([apple], [{ location: 'park', frames: 260, characters: people, events: [{ do: 'take', who: 'b', object: 'apple', id: 't' }, { do: 'give', who: 'b', object: 'apple', to: 'a', at: { after: 't' } }] }]));
  assert.deepEqual(defectsOf(s).filter((d) => d.kind === 'use'), []);
  assert.equal(evaluate(s, 255).actors.find((x) => x.id === 'a').held[0]?.id, 'apple');
  // The check finds a leap when there is one.
  const holds = s.shots[0].objects.get('apple').holds;
  holds.splice(0, holds.length, { start: -Infinity, holder: null, at: [8, 0, 1.4] }, { start: 20, holder: 'a', at: [8, 0, 1.4] });
  assert.ok(defectsOf(s).some((d) => d.kind === 'use'));
});
test('the seat check finds a sitter without a seat, above it and sunk into it', () => {
  const chair = { id: 'chair', prop: 'chair', at: [0, 0, 0.5] };
  const sit = (target) => compile(make([chair], [{ location: 'park', events: [{ do: 'act', who: 'a', action: 'sit', ...(target ? { target } : {}) }] }]));
  const wrong = (scene) => defectsOf(scene).some((d) => d.kind === 'seat');
  assert.ok(!wrong(sit('chair')));
  assert.ok(wrong(sit()));
  for (const by of [-0.3, 0.3]) {
    const scene = sit('chair');
    for (const act of scene.shots[0].actors.get('a').acts) act.seat += by;
    assert.ok(wrong(scene), String(by));
  }
});

test('every named seat in every place holds its sitter, who can type and read there', () => {
  const wrong = [];
  for (const location of placeIds.filter((id) => id !== 'town_above')) {
    const spots = spotsOf(placeOf(location)).filter((s) => s.pose === 'sit');
    for (const { name } of spots.slice(0, 5)) {
      const scene = compile(make([{ id: 'laptop', prop: 'laptop', at: [0, 0, 2] }, { id: 'letter', prop: 'note', holder: 'a' }], [
        { location, characters: [{ id: 'a', at: name }], events: [{ do: 'act', who: 'a', action: 'read' }] },
        { location, characters: [{ id: 'a', at: name }], events: [{ do: 'set', target: 'letter', visible: false }, { do: 'act', who: 'a', action: 'type', target: 'laptop' }] },
      ]));
      wrong.push(...defectsOf(scene).filter((d) => ['seat', 'use', 'gaze'].includes(d.kind)).map((d) => [location, name, d.kind, d.amount, d.shot].join(' ')));
    }
  }
  assert.deepEqual(wrong, []);
});

test('things rest with their middle over what holds them, and fall when it is taken away', () => {
  const table = { id: 'table', parts: [box([1.4, 1, 1])], at: [0, 0, -1.4] };
  const over = { id: 'crate', parts: [box([0.8, 0.5, 0.5])], at: [1, 1, -1.4] }; // hangs over the side
  const project = make([table, over], [{ location: 'park' }]);
  const kinds = (scene) => defectsOf(scene).map((d) => d.kind);
  assert.ok(kinds(compile(project, [], { place: false })).includes('unstable'));
  assert.deepEqual(kinds(compile(project)), []);
  // Take the box from under the cup, and the cup drops and stays down in the next shot.
  const s = compile(make([{ id: 'box', parts: [box([0.7, 0.6, 0.7])], at: [0.9, 0, 1.1] }, { id: 'cup', prop: 'paper-cup', at: [0.9, 0.6, 1.1] }], [
    { location: 'park', frames: 90, events: [{ do: 'take', who: 'a', object: 'box' }] },
    { location: 'park', characters: [{ id: 'a' }] },
  ]));
  const cup = (f) => evaluate(s, f).objects.find((o) => o.id === 'cup').at[1];
  assert.ok(Math.abs(cup(0) - 0.6) < 0.05, String(cup(0)));
  const drop = Array.from({ length: 90 }, (_, f) => cup(f));
  assert.ok(drop.some((y) => y > 0.1 && y < 0.5), 'seen falling');
  assert.ok(cup(89) < 0.05 && cup(120) < 0.05);
  assert.deepEqual(kinds(s), []);
});
test('the floating check covers people as well', () => {
  const s = compile(make([], [{ location: 'park' }]));
  assert.deepEqual(defectsOf(s), []);
  s.shots[0].actors.get('a').position.initial[1] = 0.5;
  assert.ok(defectsOf(s).some((d) => d.kind === 'floating' && d.ids[0] === 'a'));
});

// People who do things with things and with each other, anywhere.
export function anyStory(seed) {
  const r = random('sense' + seed);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const near = (n) => +((r() - 0.5) * 2 * n).toFixed(2);
  const location = pick(placeIds.filter((id) => id !== 'town_above'));
  const [x, z] = [near(2), near(1)];
  const objects = [
    { id: 'table', prop: 'table', at: [x, 0, z] },
    { id: 'chair', prop: 'chair', at: [x, 0, z + 1.2], facing: 180 },
    { id: 'laptop', prop: 'laptop', at: [near(4), pick([0, 1.12]), near(2)] },
    { id: 'apple', prop: 'apple', at: [x + near(0.5), 1.12, z] },
    { id: 'letter', prop: 'note', holder: 'b' },
  ];
  const deeds = {
    type: [{ do: 'act', who: 'a', action: 'sit', target: 'chair' }, { do: 'act', who: 'a', action: 'type', target: 'laptop' }],
    stand: [{ do: 'act', who: 'a', action: 'type', target: 'laptop' }],
    read: [{ do: 'act', who: 'b', action: 'read' }],
    take: [{ do: 'take', who: 'a', object: 'apple', id: 't' }, { do: 'act', who: 'a', action: 'eat', at: { after: 't' } }],
    give: [{ do: 'give', who: 'b', object: 'letter', to: 'a' }],
    throw: [{ do: 'act', who: 'b', action: 'throw', target: [near(3), 0, near(2)] }],
    walk: [{ do: 'move', who: 'a', to: [near(4), 0, near(2)] }, { do: 'move', who: 'b', to: 'a', at: 0.5 }],
  };
  const deed = pick(Object.keys(deeds));
  return { deed, location, project: make(objects, [
    { location, frames: 170, caption: 'look at this', speaker: pick(['a', 'b']), characters: [{ id: 'a', at: [near(2), 0, near(1.5)] }, { id: 'b', at: [near(2), 0, near(1.5)] }], events: deeds[deed] },
    { location, frames: 60, caption: 'and then', speaker: pick(['a', 'b']), characters: [{ id: 'a' }, { id: 'b' }], camera: { type: 'close', target: ['a'] } },
  ]) };
}
test('people at work, at tables, giving, throwing and walking behave in random scenes everywhere', () => {
  const count = {};
  const left = [];
  for (let seed = 0; seed < 40; seed++) {
    const { deed, location, project } = anyStory(seed);
    for (const d of defectsOf(compile(project))) {
      count[d.kind] = (count[d.kind] ?? 0) + 1;
      if (!['covered', 'unseen', 'cut'].includes(d.kind)) left.push([seed, deed, location, d.kind, ...d.ids, d.amount].join(' '));
    }
  }
  const sum = (...kinds) => kinds.reduce((n, k) => n + (count[k] ?? 0), 0);
  // Before attention, use and support were rules, these were 100, 25 and more.
  assert.equal(sum('gaze', 'seat', 'unstable', 'floating', 'intersecting', 'worn'), 0, left.join('\n'));
  assert.ok(sum('use', 'through', 'crowded') <= 12, left.join('\n'));
  assert.ok(sum('covered', 'unseen', 'cut') <= 40, JSON.stringify(count));
});
test('a throw lets go of what can be seen, and it stays where it lands', () => {
  const things = [{ id: 'apple', prop: 'apple', holder: 'a' }, { id: 'ball', prop: 'ball', holder: 'a' }];
  const s = compile(make(things, [
    { location: 'park', frames: 90, events: [{ do: 'set', target: 'apple', visible: false }, { do: 'act', who: 'a', action: 'throw', target: [2, 0, 2.5] }] },
    { location: 'park', characters: [{ id: 'a' }] },
  ]));
  const [end, later] = [89, 130].map((f) => evaluate(s, f).objects.find((o) => o.id === 'ball').at);
  assert.ok(Math.hypot(end[0] - 2, end[2] - 2.5) < 0.6, String(end));
  assert.deepEqual(end, later);
  assert.deepEqual(evaluate(s, 89).actors[0].held, []);
  assert.deepEqual(defectsOf(s), []);
});
