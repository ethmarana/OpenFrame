import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeIds, placeList, placeOf, placeProblems, practicalsOf, restsOf, setOf, spotsOf, stageOf } from '../src/places/registry.ts';
import { generate, grounds, rooms, styles } from '../src/places/generate.ts';
import { partNames, parts, placedSchema } from '../src/places/parts/index.ts';
import { hiddenLayers, measure, stage } from '../src/places/stage.ts';
import { surfaces } from '../src/places/surfaces.ts';
import { shoot } from '../src/render/camera.ts';
import { layers } from '../src/places/builder.ts';
import { requestSchema, contents } from '../src/places/request.ts';
import { random } from '../src/places/random.ts';
import { compile } from '../src/scene/compile.ts';
import { checkAny } from '../src/scene/project.ts';
import { locations, placeNames } from '../src/timeline.ts';

const staged = (place) => stage(place, place.view && setOf(place.view.set));

test('every built place is usable, with the acting area clear', () => {
  for (const id of placeIds) assert.deepEqual(placeProblems(placeOf(id)), [], id);
  assert.throws(() => placeOf('nowhere'), /Known places/);
});

test('every place is light enough to draw and names spots for people', () => {
  for (const id of placeIds) {
    const { draws, triangles } = measure(staged(placeOf(id)));
    assert.ok(draws <= 150, id + ' draws ' + draws);
    assert.ok(triangles <= 205_000, id + ' has ' + triangles + ' triangles');
    assert.ok(spotsOf(id).length > 0, id);
  }
});

test('a place is identical every time it is built', () => {
  for (const id of ['park', 'bedroom']) {
    const [a, b] = [staged(placeOf(id)), staged(placeOf(id))];
    assert.deepEqual(a.buckets, b.buckets);
    assert.deepEqual(a.prints, b.prints);
  }
});

test('every part draws finite shapes with whole triangles', () => {
  for (const part of partNames) {
    assert.ok(parts[part].about.length > 5, part);
    const place = generate({ kind: 'garden' });
    const s = stage({ ...place, parts: [placedSchema.parse({ part })] });
    assert.ok(s.buckets.length > 0, part);
    for (const b of s.buckets) {
      assert.ok(b.position.every(Number.isFinite) && b.normal.every(Number.isFinite) && b.uv.every(Number.isFinite), part);
      assert.equal(b.index.length % 3, 0);
      assert.ok(b.index.every((i) => i < b.position.length / 3), part);
      assert.ok(layers.includes(b.layer));
    }
  }
});

test('views of one set agree about where things are', () => {
  // The classroom is seen from both ends, half a turn and 2.6 apart.
  const at = (id) => spotsOf(id).find((s) => s.name === 'desk_1');
  const [a, b] = [at('classroom'), at('classroom_board')];
  assert.ok(Math.abs(a.at[0] + b.at[0]) < 1e-6);
  assert.ok(Math.abs(a.at[2] + b.at[2] - 2.6) < 1e-6);
  assert.equal(Math.abs(Math.round(a.facing - b.facing)), 180);
});

test('seats and surfaces come with heights, and lamps with a color and power', () => {
  const seat = spotsOf('park_bench').find((s) => s.name === 'bench_left');
  assert.equal(seat.pose, 'sit');
  assert.ok(seat.at[1] > 0.7 && seat.at[1] < 1);
  assert.ok(restsOf('kitchen').find((r) => r.name === 'kitchen_table').at[1] > 1);
  for (const lamp of practicalsOf('bedroom')) assert.ok(lamp.power > 0 && /^#/.test(lamp.color) && lamp.at.length === 3);
});

test('mistakes are reported in words', () => {
  assert.match(placeProblems({ id: 'x' })[0], /name/);
  const bed = { id: 'x', name: 'X', about: 'x', indoor: true, mood: 'lamp', parts: [{ part: 'bed', id: 'bed' }] };
  assert.match(placeProblems(bed)[0], /bed stands in the acting area/);
  assert.match(placeProblems({ ...bed, view: { set: 'nowhere' } })[0], /unknown set/);
  assert.equal(placedSchema.safeParse({ part: 'bed', code: 'alert(1)' }).success, false);
});

test('the generator repeats itself exactly and always gives a usable place', () => {
  for (const kind of [...rooms, ...grounds])
    for (const [i, style] of styles.entries()) {
      const request = { kind, style, size: ['small', 'medium', 'large'][i % 3], seed: i };
      const place = generate(request);
      assert.deepEqual(place, generate(request));
      assert.deepEqual(placeProblems(place), [], kind + ' ' + style);
      const { draws, triangles } = measure(stage(place));
      assert.ok(draws <= 150 && triangles <= 205_000, kind + ' ' + style + ' ' + draws + ' ' + triangles);
    }
  assert.notDeepEqual(generate({ kind: 'bedroom', seed: 1 }).parts, generate({ kind: 'bedroom', seed: 2 }).parts);
  const asked = generate({ kind: 'office', contents: ['sofa'], without: ['bin'] });
  assert.ok(asked.parts.some((p) => p.part === 'sofa') && !asked.parts.some((p) => p.part === 'bin'));
  assert.throws(() => generate({ kind: 'spaceship' }));
});

test('the list for the AI is short', () => {
  assert.equal(placeList().length, placeIds.length);
  assert.ok(JSON.stringify(placeList()).length < 9000);
});

test('every built place is a location with a name', () => {
  for (const id of placeIds) assert.ok(locations.includes(id) && placeNames[id], id);
});

test('any valid request can be drawn', () => {
  const r = random('requests');
  for (let i = 0; i < 40; i++) {
    const list = (n) => Array.from({ length: r.int(0, n) }, () => r.pick(contents));
    const request = { kind: r.pick([...rooms, ...grounds]), size: r.pick(['small', 'medium', 'large']), style: r.pick(styles), contents: list(16), without: list(4), name: 'NAME', seed: i };
    requestSchema.parse(request);
    assert.deepEqual(placeProblems(generate(request)), [], JSON.stringify(request));
  }
});

const scene = (shots, more = {}) => ({
  version: 2, title: 'Places', cast: [{ id: 'dino', model: 'dino' }], ...more,
  shots: shots.map((s) => ({ frames: 60, ...s })),
});
test('a shot can use a place made for the project and stand people at its spots', () => {
  const project = checkAny(scene(
    [{ location: 'lab', characters: [{ id: 'dino', at: 'left' }] }, { location: 'park_bench', characters: [{ id: 'dino', at: 'bench_left' }] }, { location: 'park_bench', characters: [{ id: 'dino', at: 'bench_left', facing: 90 }] }],
    { places: [{ id: 'lab', request: { kind: 'office', seed: 4 } }] },
  ));
  // The file keeps the names; positions are found when it plays.
  assert.equal(project.shots[1].characters[0].at, 'bench_left');
  const { shots, issues } = compile(project);
  assert.deepEqual(issues, []);
  assert.equal(shots[0].shot.place.name, 'Office');
  const seat = spotsOf('park_bench').find((s) => s.name === 'bench_left');
  // Seated: feet on the floor in front, hips at the height of the bench.
  const [x, y, z] = shots[1].actors.get('dino').position.initial;
  assert.ok(y === 0 && Math.abs(x - seat.at[0]) < 0.01 && z > seat.at[2] + 0.5);
  const [act] = shots[1].actors.get('dino').acts;
  assert.ok(act.action === 'sit' && act.start < -100 && act.seat === seat.at[1]);
  assert.ok(Math.abs(shots[1].actors.get('dino').facing.initial - (seat.facing * Math.PI) / 180) < 1e-9);
  assert.ok(Math.abs(shots[2].actors.get('dino').facing.initial - Math.PI / 2) < 1e-9);
});

test('unknown places and spots are explained, and never stop a scene from compiling', () => {
  const problem = (shots, more) => () => checkAny(scene(shots, more));
  assert.throws(problem([{ location: 'moonbase' }]), /Shot 1: there is no place called "moonbase"/);
  assert.throws(problem([{ location: 'park', characters: [{ id: 'dino', at: 'moon' }] }]), /cannot stand at "moon"\. Spots here: .*by_trunk/);
  assert.throws(problem([{ location: 'harbor', characters: [{ id: 'dino', at: 'left' }] }]), /no named spots/);
  assert.throws(problem([{ location: 'park' }], { places: [{ id: 'park', request: { kind: 'garden' } }] }), /Two places are called "park"/);
  const place = { id: 'x', name: 'X', about: 'x', indoor: true, mood: 'lamp', view: { set: 'nowhere' } };
  assert.throws(problem([{ location: 'x' }], { places: [{ id: 'x', place }] }), /cannot be built/);
  const { shots } = compile({ ...checkAny(scene([{ location: 'park' }])), shots: [{ ...checkAny(scene([{ location: 'park' }])).shots[0], location: 'gone', characters: [{ id: 'dino', at: 'moon' }] }] });
  assert.deepEqual(shots[0].actors.get('dino').position.initial, [0, 0, 0]);
});

// Where a line from the camera to a body first meets a surface, from 0 to 1.
function meets(b, o, t) {
  const { position: P, index: I } = b;
  const [dx, dy, dz] = [t[0] - o[0], t[1] - o[1], t[2] - o[2]];
  for (let i = 0; i < I.length; i += 3) {
    const [a, e, g] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
    const ex = P[e] - P[a], ey = P[e + 1] - P[a + 1], ez = P[e + 2] - P[a + 2];
    const gx = P[g] - P[a], gy = P[g + 1] - P[a + 1], gz = P[g + 2] - P[a + 2];
    const px = dy * gz - dz * gy, py = dz * gx - dx * gz, pz = dx * gy - dy * gx;
    const det = ex * px + ey * py + ez * pz;
    if (Math.abs(det) < 1e-9) continue;
    const sx = o[0] - P[a], sy = o[1] - P[a + 1], sz = o[2] - P[a + 2];
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex;
    const v = (dx * qx + dy * qy + dz * qz) / det,
      w = (gx * qx + gy * qy + gz * qz) / det;
    if (v >= 0 && u + v <= 1 && w > 0.01 && w < 0.97) return true;
  }
  return false;
}
const someone = (x, scale = 1) => ({
  id: 'a' + x, at: [x, 0, 0], scale, town: true, running: false, lift: 0, facing: 0, tall: 3,
  hands: [-1, 1].map((d) => [x + 0.72 * d * scale, scale, 0]),
});
// Where the camera goes during a shot of one second.
const pathOf = (type, people, staged) => {
  const shot = { type, targets: [], frames: 31, stage: () => ({ people, objects: [] }), scenery: () => staged.solids, ceiling: () => staged.walls.find((w) => w.layer === 'top')?.at[1] ?? Infinity, round: true };
  return [0, 7, 15, 23, 30].map((f) => shoot(shot, f).position);
};
const casts = { one: [someone(0)], two: [someone(-1.15), someone(1.15)], apart: [someone(-2), someone(2)], child: [someone(0, 0.68)] };
function blockedShots(place, groups) {
  const found = [];
  for (const [name, people] of Object.entries(groups)) {
    const staged = stageOf(place, Math.max(...people.map((p) => p.scale)));
    for (const camera of ['wide', 'push', 'close', 'orbit', 'pull']) {
      const eyes = pathOf(camera, people, staged);
      const hidden = hiddenLayers(staged, eyes);
      const drawn = staged.buckets.filter((b) => !hidden.has(b.layer) && !['decal', 'glass'].includes(surfaces[b.surface].kind));
      for (const eye of eyes)
        for (const p of people)
          for (const y of [1, 2.2])
            for (const b of drawn) if (meets(b, eye, [p.at[0], y * p.scale, p.scale * 0.5])) found.push(camera + '/' + name + ' ' + b.layer + '/' + b.surface);
    }
  }
  return [...new Set(found)];
}
test('nothing comes between the ordinary cameras and one, two or small characters', () => {
  for (const id of placeIds) if (id !== 'town_above') assert.deepEqual(blockedShots(placeOf(id), casts), [], id);
  for (const kind of rooms) assert.deepEqual(blockedShots(generate({ kind }), { one: casts.one, two: casts.two, child: casts.child }), [], kind);
});

test('walls and the furniture by them stay put for a whole shot', () => {
  const staged = stageOf(placeOf('bedroom'));
  // A close shot drifts toward the plant and cabinet by the south wall.
  const eyes = [[-0.4, 2.1, 5], [-0.2, 2.1, 5], [0, 2.1, 4.9]];
  assert.ok(hiddenLayers(staged, eyes).has('by_south'));
  assert.ok(!hiddenLayers(staged, eyes).has('north'));
  assert.ok(!hiddenLayers(staged, [[0, 2, -4]]).has('by_south'), 'seen from the bed they are there');
});

test('rooms rise for a giant', () => {
  const top = (tallest) => stageOf(placeOf('school_corridor'), tallest).walls.find((w) => w.layer === 'top').at[1];
  assert.equal(top(1), 5.3);
  assert.ok(top(2) > 6.2 && top(3) > 9.3);
});

test('the order of contents does not change a generated place', () => {
  const make = (contents) => generate({ kind: 'office', contents });
  assert.deepEqual(make(['sofa', 'plant', 'tv']), make(['tv', 'sofa', 'plant']));
});

test('place data over the triangle budget is refused', () => {
  const parts = [{ part: 'tree', at: [0, 0, -30], repeat: { count: 60, step: [3, 0, 0] } }, { part: 'tree', at: [0, 0, -40], repeat: { count: 60, step: [3, 0, 0] } }];
  const place = { id: 'x', name: 'X', about: 'x', indoor: true, mood: 'sunny', parts };
  assert.match(placeProblems(place)[0], /too detailed/);
  assert.throws(() => checkAny(scene([{ location: 'x' }], { places: [{ id: 'x', place }] })), /too detailed/);
});
