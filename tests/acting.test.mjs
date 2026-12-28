import test from 'node:test';
import assert from 'node:assert/strict';
import { gaitOf } from '../src/animation/gaits.ts';
import { actionNames, library } from '../src/animation/library.ts';
import { perform, pose } from '../src/animation/Movement.ts';
import { ARM, fromTorso, handOf, HIP, reach, toTorso } from '../src/animation/rig.ts';

const FRAMES = 150;
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const partner = { distance: 1, scale: 1 };
const acts = (action, more = {}) => [
  { action, start: 0, end: FRAMES, partner: library[action].distance ? { distance: library[action].distance, scale: 1 } : partner, ...more },
];
// Everything a viewer can see move, in character space.
const points = (m) => ({
  hands: [m.hand(-1), m.hand(1)],
  feet: [m.leg(-1).foot, m.leg(1).foot].map(([x, y, z]) => [x, y, z + m.gait.z]),
  head: [m.headOffset[0], m.headOffset[1], m.headOffset[2] + m.gait.z],
  held: fromTorso(m.held.at, m.trunk),
});
const flat = (m) => JSON.stringify({ ...m, points: points(m), legs: [m.leg(-1), m.leg(1)], arms: [m.arm(-1), m.arm(1)] });

test('every action is described for the AI and the sound track', () => {
  for (const name of actionNames) {
    const { about, length, key, uses, target, distance } = library[name];
    assert.ok(about.length > 5 && about.length < 90, name);
    assert.ok(length > 0 && key >= 0 && key <= length, name);
    assert.ok(Array.isArray(uses));
    assert.equal(target === 'partner', distance !== undefined, name);
  }
});

test('every action moves smoothly and gives the same frame in any order', () => {
  for (const name of actionNames) {
    const at = (f) => perform(acts(name), f);
    const forward = Array.from({ length: FRAMES }, (_, f) => at(f));
    for (let f = FRAMES - 1; f >= 0; f -= 13) assert.equal(flat(at(f)), flat(forward[f]), name);
    for (let f = 1; f < FRAMES; f++) {
      const [a, b] = [points(forward[f - 1]), points(forward[f])];
      const where = name + ' at frame ' + f;
      assert.ok(!/null|NaN/.test(JSON.stringify(b)), where);
      for (const n of [0, 1]) {
        assert.ok(apart(a.hands[n], b.hands[n]) < (name === 'throw' ? 0.75 : 0.5), where + ' hand ' + apart(a.hands[n], b.hands[n]));
        assert.ok(apart(a.feet[n], b.feet[n]) < 0.36, where + ' foot ' + apart(a.feet[n], b.feet[n]));
      }
      assert.ok(apart(a.head, b.head) < 0.34, where + ' head ' + apart(a.head, b.head));
      assert.ok(apart(a.held, b.held) < (name === 'throw' ? 0.75 : 0.5), where + ' held ' + apart(a.held, b.held));
    }
  }
});

test('a foot on the floor does not slide in any action', () => {
  for (const name of actionNames.filter((n) => n !== 'treadmill'))
    for (let f = 1; f < FRAMES; f++) {
      const [a, b] = [f - 1, f].map((n) => points(perform(acts(name), n)).feet);
      for (const n of [0, 1])
        if (a[n][1] < 1e-3 && b[n][1] < 1e-3)
          assert.ok(Math.hypot(a[n][0] - b[n][0], a[n][2] - b[n][2]) < 0.006, `${name} frame ${f}: ${a[n]} ${b[n]}`);
      assert.ok(b.every((p) => p[1] > -1e-6), name + ' stays above the floor');
    }
});

test('running and sneaking keep their footing over any distance', () => {
  for (const style of ['run', 'sneak', 'walk'])
    for (const length of [0.3, 1, 2.4, 6.3]) {
      const n = 200;
      let landed = 0;
      for (const side of [-1, 1])
        for (let i = 1; i <= n; i++) {
          const [a, b] = [i - 1, i].map((k) => gaitOf(style, k / n, length));
          const [p, q] = [a.foot(side), b.foot(side)];
          if (p.y < 1e-9 && q.y < 1e-9) {
            landed++;
            assert.ok(Math.abs(a.z + p.z - b.z - q.z) < 1e-6, style + ' ' + length);
          }
        }
      assert.ok(landed > n * 0.3);
      const end = gaitOf(style, 1, length);
      assert.ok(Math.abs(end.z) < 1e-9 && Math.abs(end.foot(1).z) < 1e-9 && Math.abs(end.foot(-1).z) < 1e-9);
    }
});

test('a hand meets a target within reach, however the body is turned', () => {
  const trunk = { hip: [0.1, 0.8, -0.2], torso: [0.4, 0.08, -0.1] };
  for (const side of [-1, 1])
    for (const to of [[side * 0.3, 1.35, 0.85], [side * 0.5, 2.1, 0.3], [side * 1.1, 1.3, 0.5]]) {
      assert.ok(apart(fromTorso(toTorso(to, trunk), trunk), to) < 1e-9);
      const hand = fromTorso(handOf(reach(toTorso(to, trunk), side), side), trunk);
      assert.ok(apart(hand, to) < 0.02, `${to} got ${hand}`);
    }
  // Out of reach, the arm points the right way and stops short.
  const far = handOf(reach([0.7, 0.75, 9], 1), 1);
  assert.ok(far[2] > ARM && far[2] < 1.4);
  for (const target of [[0.3, 1.5, 0.9], [0.4, 0.95, 0.8], [0.2, 2.1, 0.6]]) {
    const m = perform(acts('reach', { target, side: 1 }), 60);
    assert.ok(apart(m.hand(1), target) < 0.03, `reach ${target} got ${m.hand(1)}`);
  }
});

test('gestures play over a posture or a gait', () => {
  const sitting = { action: 'sit', start: 0, end: FRAMES, seat: 0.6 };
  for (const action of ['type', 'drink', 'read', 'phone', 'eat', 'laugh', 'wave']) {
    const m = perform([sitting, { action, start: 40, end: FRAMES }], 60);
    const alone = perform([sitting], 60);
    assert.ok(Math.abs(m.hip[1] - (0.6 - HIP)) < 0.01, action + ' stays on the seat');
    assert.deepEqual(m.leg(1).foot, alone.leg(1).foot);
    assert.notDeepEqual([m.hand(-1), m.hand(1)], [alone.hand(-1), alone.hand(1)]);
  }
  for (const style of ['walk', 'run'])
    for (const action of ['carry', 'wave', 'talk']) {
      const gait = { ...gaitOf(style, 0.45, 3), z: 0 };
      const m = perform([{ action, start: 0, end: FRAMES }], 40, { gait });
      for (const s of [-1, 1]) assert.ok(Math.abs(m.leg(s).foot[2] - gait.foot(s).z) < 1e-9);
      assert.ok(m.hand(1)[1] > 1.15, action + ' while going');
    }
});

test('seats have a height, and getting up ends where standing begins', () => {
  for (const seat of [0, 0.35, 0.7]) {
    const m = perform(acts('sit', { seat }), 80);
    assert.ok(Math.abs(HIP + m.hip[1] - seat) < 0.01);
    assert.ok(m.leg(1).foot[2] > 0.4, 'legs point forward');
    const lying = perform(acts('lie', { seat }), 80);
    assert.ok(Math.abs(HIP + lying.headOffset[1] + 1.21 - seat - 0.2425) < 0.05, 'the head rests at the same height');
  }
  for (const first of ['sit', 'lie', 'kneel', 'fall']) {
    const list = [{ action: first, start: 0, end: 60 }, { action: 'stand', start: 60, end: 200 }];
    assert.ok(perform(list, 59).hip[1] < -0.4);
    assert.ok(Math.abs(perform(list, 95).hip[1]) < 0.01);
    for (let f = 61; f < 100; f++) assert.ok(apart(perform(list, f).headOffset, perform(list, f - 1).headOffset) < 0.25, first + f);
  }
});

test('one action flows into the next without a jump', () => {
  const names = actionNames.filter((n) => !['walk', 'run', 'sneak', 'treadmill'].includes(n));
  for (const [i, first] of names.entries())
    for (const second of [names[(i + 7) % names.length], names[(i + 16) % names.length], 'sit', 'point']) {
      const list = [{ action: first, start: 0, end: 200, partner }, { action: second, start: 61, end: 200, partner }];
      for (let f = 60; f < 85; f++) {
        const [a, b] = [perform(list, f), perform(list, f + 1)].map(points);
        for (const n of [0, 1]) assert.ok(apart(a.hands[n], b.hands[n]) < (second === 'throw' ? 0.75 : 0.55), `${first} to ${second} at ${f}: ${apart(a.hands[n], b.hands[n])}`);
        assert.ok(apart(a.head, b.head) < 0.34, `${first} to ${second} at ${f}`);
      }
    }
});

test('an action can be picked up in the middle after a cut', () => {
  for (const action of actionNames) {
    const whole = perform([{ action, start: 0, end: 120, partner }], 70, { clock: 70 });
    const cut = perform([{ action, start: -50, end: 70, partner }], 20, { clock: 70 });
    assert.equal(flat(cut), flat(whole), action);
  }
  assert.equal(flat(pose({ shot: { action: 'wave', frames: 60 }, local: 20 })), flat(perform([{ action: 'wave', start: 0, end: 60 }], 20)));
});
