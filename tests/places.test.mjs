import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeIds, placeList, placeOf, placeProblems, practicalsOf, restsOf, setOf, spotsOf } from '../src/places/registry.ts';
import { generate, grounds, rooms, styles } from '../src/places/generate.ts';
import { partNames, parts, placedSchema } from '../src/places/parts/index.ts';
import { measure, stage } from '../src/places/stage.ts';
import { layers } from '../src/places/builder.ts';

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
