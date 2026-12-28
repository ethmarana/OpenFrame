import assert from 'node:assert/strict';
import test from 'node:test';
import { aimKey } from '../src/render/light/aim.ts';
import { headingOf, keyHeading, towardLamps } from '../src/render/light/direction.ts';
import { moodOf, setups } from '../src/render/light/moods.ts';
import { gentle, nearest, practicals, SHINING } from '../src/render/light/practicals.ts';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { lightings, moods, sceneSchema } from '../src/scene/schema.ts';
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

const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('the key stays put in front and always lights the face as the camera turns', () => {
  for (const sun of [-60, -45, 0, 30]) {
    // An ordinary camera, or one orbiting it, never moves the sun.
    for (let camera = -15; camera <= 15; camera += 5)
      if (Math.abs(sun - camera) <= 60) assert.ok(turn(keyHeading(sun, camera), sun) < 1e-9);
    for (let camera = -360; camera < 360; camera += 0.1) {
      const key = keyHeading(sun, camera);
      assert.ok(turn(key, camera) <= 62.001, 'the key is in front at ' + camera);
      assert.ok(turn(key, keyHeading(sun, camera + 0.1)) < 0.5, 'no jump at ' + camera);
    }
  }
});

test('the nearest lamp aims the key, and passing between lamps turns it smoothly', () => {
  const lamps = [-3, 3].map((x) => ({ at: [x, 3.2, 1], color: '#ffffff', power: 8 }));
  const aim = (x) => {
    const [a, , c] = towardLamps(lamps, [x, 2.2, 0], [-5, 5, 5]);
    return headingOf(a, c);
  };
  assert.ok(aim(-2) < 0 && aim(2) > 0);
  for (let x = -5; x < 5; x += 0.01) assert.ok(turn(aim(x), aim(x + 0.01)) < 3, 'no jump at ' + x);
  // With no lamps the mood's own direction stands.
  assert.ok(turn(headingOf(...towardLamps([], [0, 2, 0], [-5, 5, 5]).filter((_, i) => i !== 1)), -45) < 1e-9);
});

test('the key light holds for a whole shot, whatever the camera does', () => {
  const project = sceneSchema.parse({
    version: 2,
    title: 'Orbit',
    characterStyle: 'town',
    cast: [{ id: 'a', model: 'dino' }],
    shots: ['wide', 'orbit'].map((type) => ({
      location: 'square',
      frames: 30,
      characters: [{ id: 'a', at: [0, 0, 0] }],
      camera: { type },
      events: [{ do: 'move', who: 'a', to: [2, 0, 0] }],
    })),
  });
  const scene = compile(project);
  for (const mood of ['sunny', 'lamp'])
    for (const frame of [0, 30]) {
      const aim = aimKey(evaluate(scene, frame), setups[mood], practicals.square);
      assert.ok(Math.abs(aim.length() - 1) < 1e-9);
      // Every frame names the first one, so all of them get this same direction.
      for (const f of [frame, frame + 14, frame + 29]) {
        const { start } = evaluate(scene, f).beat;
        assert.deepEqual(aimKey(evaluate(scene, start), setups[mood], practicals.square).toArray(), aim.toArray());
      }
    }
});

test('a screen or lamp next to a face never burns it out', () => {
  const lamp = { at: [0, 0, 0], color: '#ffffff', power: 9 };
  const on = (d) => gentle(lamp, [[d, 0, 0], [9, 0, 0]]).power / (d * d + 1);
  for (const d of [0.2, 0.5, 1, 2, 4]) assert.ok(on(d) <= 1.1001, `${d}: ${on(d)}`);
  assert.equal(gentle(lamp, [[4, 0, 0]]).power, 9, 'and lights the room as before');
  assert.equal(gentle(lamp, []).power, 9);
});
