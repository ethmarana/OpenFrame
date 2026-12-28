import assert from 'node:assert/strict';
import test from 'node:test';
import { moodOf, setups } from '../src/render/light/moods.ts';
import { nearest, SHINING } from '../src/render/light/practicals.ts';
import { lightings, moods } from '../src/scene/schema.ts';
import { locations } from '../src/timeline.ts';

test('every mood in the schema has a light setup', () => {
  assert.deepEqual(Object.keys(setups).sort(), [...moods].sort());
  for (const [name, s] of Object.entries(setups)) {
    assert.ok(s.key.power > s.fill.power, name + ' has a dominant key light');
    assert.ok(s.key.from[1] > 0 && s.key.from[2] > 0, name + ' lights the front from above');
    assert.ok(s.rim.from[2] < 0 && s.rim.power > 0, name + ' has a rim light from behind');
    assert.ok(s.fog.far > s.fog.near, name + ' has depth');
  }
});

test('an explicit mood wins and every other shot gets a sensible one', () => {
  assert.equal(moodOf({ mood: 'void', location: 'square', lighting: 'warm' }), 'void');
  for (const location of locations)
    for (const lighting of lightings) assert.ok(setups[moodOf({ location, lighting })]);
  const plain = (location) => moodOf({ location, lighting: 'natural' });
  assert.equal(plain('square'), 'sunny');
  assert.equal(plain('sunset'), 'golden');
  assert.equal(plain('roof'), 'moonlight');
});

test('practical lights fade out instead of popping', () => {
  const lamps = Array.from({ length: 9 }, (_, i) => ({ at: [i * 3, 3, 0], color: '#ffffff', power: 10 }));
  const total = (x) => {
    const lit = nearest(lamps, [x, 2, 0]);
    assert.equal(lit.length, SHINING);
    return (i) => lit.find((p) => p.at[0] === i * 3)?.power ?? 0;
  };
  for (let x = 0; x < 24; x += 0.02) {
    const [a, b] = [total(x), total(x + 0.02)];
    for (let i = 0; i < lamps.length; i++) assert.ok(Math.abs(a(i) - b(i)) < 0.5, 'jump at ' + x);
  }
  assert.deepEqual(nearest([], [0, 0, 0]), []);
  assert.equal(nearest(lamps.slice(0, 2), [0, 0, 0])[0].power, 10);
});
