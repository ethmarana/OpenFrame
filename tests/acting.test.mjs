import test from 'node:test';
import assert from 'node:assert/strict';
import { gaitOf } from '../src/animation/gaits.ts';
import { actionNames, library } from '../src/animation/library.ts';
import { perform, pose } from '../src/animation/Movement.ts';
import { ARM, fromTorso, handOf, HIP, reach, toTorso } from '../src/animation/rig.ts';
import { cuesFor } from '../src/audio/effects.mjs';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { checkScene, repair } from '../src/scene/project.ts';
import { sceneSchema } from '../src/scene/schema.ts';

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
      assert.ok(Math.max(m.hand(1)[1], m.hand(-1)[1]) > 1.03, action + ' while going');
    }
});

test('seats have a height, and getting up ends where standing begins', () => {
  for (const seat of [0, 0.35, 0.7]) {
    const m = perform(acts('sit', { seat }), 80);
    assert.ok(Math.abs(HIP + m.hip[1] - seat) < 0.01);
    // On a chair the knees bend and the feet stand on the floor below them.
    const { knee, foot } = m.leg(1);
    if (seat > 0.3) assert.ok(knee && Math.abs(knee[2] - foot[2]) < 0.05 && Math.abs(foot[1]) < 0.05 && foot[2] > m.hip[2] + 0.5, 'feet on the floor');
    else assert.ok(foot[2] > 0.4 && !knee, 'legs point forward');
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

// The same, through the scene runtime.
const cube = [{ shape: 'box', size: [1, 0.6, 1], color: '#ffffff' }];
const draft = (shots, objects = []) => ({
  version: 2,
  title: 'T',
  cast: [{ id: 'a', model: 'kit' }, { id: 'b', model: 'luna' }],
  objects,
  shots: shots.map((s) => ({ location: 'square', frames: 120, characters: [{ id: 'a', at: [-2, 0, 0] }, { id: 'b', at: [2, 0, 0] }], ...s })),
});
const make = (...args) => compile(checkScene(draft(...args)));
const who = (snap, id) => snap.actors.find((a) => a.id === id);
const world = ({ position, facing, scale }, [x, y, z]) => [
  position[0] + scale * (x * Math.cos(facing) + z * Math.sin(facing)),
  position[1] + scale * y,
  position[2] + scale * (z * Math.cos(facing) - x * Math.sin(facing)),
];

test('two characters come together and their hands meet', () => {
  for (const [action, size] of [['handshake', 1], ['high-five', 1], ['handshake', 0.75], ['high-five', 1.2]]) {
    const s = make([{ frames: 200, events: [{ do: 'set', target: 'b', scale: size, seconds: 0.05 }, { do: 'act', who: 'a', action, target: 'b', at: 0.2 }] }]);
    const key = s.shots[0].timed.at(-1).key;
    const snap = evaluate(s, key);
    const [a, b] = [who(snap, 'a'), who(snap, 'b')];
    const gap = apart(world(a, a.m.hand(-1)), world(b, b.m.hand(-1)));
    assert.ok(gap < 0.06, `${action} at size ${size}: hands ${gap} apart`);
  }
  const s = make([{ frames: 200, events: [{ do: 'act', who: 'a', action: 'hug', target: 'b' }] }]);
  const [a, b] = ['a', 'b'].map((id) => who(evaluate(s, 190), id));
  assert.ok(Math.abs(apart(a.position, b.position) - library.hug.distance) < 1e-6);
  for (const side of [-1, 1]) assert.ok(inFront(b, world(a, a.m.hand(side))) < 0, 'arms go round the back');
});
const inFront = ({ position, facing }, p) => (p[0] - position[0]) * Math.sin(facing) + (p[2] - position[2]) * Math.cos(facing);

test('someone walks to a seat, sits on it, stays seated after a cut and gets up to leave', () => {
  const chair = { id: 'chair', at: [0, 0, 0], parts: cube };
  const s = make(
    [
      { events: [{ do: 'act', who: 'a', action: 'sit', target: 'chair' }] },
      { characters: [{ id: 'a' }], events: [{ do: 'act', who: 'a', action: 'read' }] },
      { characters: [{ id: 'a' }], events: [{ do: 'move', who: 'a', to: [2, 0, 1] }] },
    ],
    [chair],
  );
  const seated = who(evaluate(s, 119), 'a');
  const hips = world(seated, [seated.m.hip[0], HIP + seated.m.hip[1], seated.m.hip[2]]);
  assert.ok(apart(hips, [0, 0.6, 0]) < 0.15, 'sits on the middle of the seat, got ' + hips);
  const after = who(evaluate(s, 120), 'a');
  assert.ok(Math.abs(after.m.hip[1] - seated.m.hip[1]) < 0.01);
  assert.ok(who(evaluate(s, 239), 'a').m.hip[1] < -0.3);
  assert.deepEqual(who(evaluate(s, 250), 'a').position, after.position, 'gets up before going');
  const left = who(evaluate(s, 359), 'a');
  assert.ok(apart(left.position, [2, 0, 1]) < 1e-6 && Math.abs(left.m.hip[1]) < 0.02);
});

test('an action runs on through the cuts of one sentence', () => {
  const events = [{ do: 'act', who: 'a', action: 'laugh', at: 0.5 }];
  const whole = make([{ frames: 120, events }]);
  const cut = make([{ frames: 50, caption: 'One two', events }, { frames: 70, caption: 'three.', continues: true, characters: [{ id: 'a' }, { id: 'b' }], camera: { type: 'close', target: 'a' } }]);
  for (const f of [40, 49, 50, 51, 80, 119]) {
    const [p, q] = [whole, cut].map((s) => who(evaluate(s, f), 'a').m);
    assert.ok(apart(p.arm(1).shift, q.arm(1).shift) < 0.05 && Math.abs(p.arm(1).swing - q.arm(1).swing) < 0.05, 'frame ' + f);
  }
});

test('feet stay planted on the way to a place, at any pace', () => {
  for (const pace of ['walk', 'run', 'sneak']) {
    const s = make([{ frames: 160, characters: [{ id: 'a', at: [-2, 0, -1], facing: 63.435 }], events: [{ do: 'move', who: 'a', to: [2, 0, 1], pace }] }]);
    const foot = (f, side) => {
      const a = who(evaluate(s, f), 'a');
      return world(a, a.m.leg(side).foot);
    };
    let planted = 0;
    for (const side of [-1, 1])
      for (let f = 1; f < 160; f++) {
        const [p, q] = [foot(f - 1, side), foot(f, side)];
        if (p[1] < 1e-6 && q[1] < 1e-6) {
          planted++;
          assert.ok(apart(p, q) < 0.002, `${pace} frame ${f} slides ${apart(p, q)}`);
        }
      }
    assert.ok(planted > 40, pace);
  }
});

test('the head is reported where it really is', () => {
  const s = make([{ characters: [{ id: 'a', at: [0, 0, 0] }], events: [{ do: 'act', who: 'a', action: 'lie' }] }]);
  const [subject] = evaluate(s, 119).subjects;
  assert.ok(subject.lift < -1.5 && Math.abs(subject.drift[1]) > 0.5);
});

test('a walk or a run cut in the middle carries on from the same place at the same pace', () => {
  for (const pace of ['walk', 'run', 'sneak']) {
    const events = [{ do: 'move', who: 'a', to: [3, 0, 1], pace, at: 0.2 }];
    const characters = [{ id: 'a', at: [-2, 0, 0] }];
    const whole = make([{ frames: 260, characters, events }]);
    const cut = make([
      { frames: 25, caption: 'One', characters, events },
      { frames: 9, caption: 'two', continues: true, characters: [{ id: 'b' }] }, // looks away for a moment
      { frames: 30, caption: 'three', continues: true, characters: [{ id: 'a' }] },
      { frames: 196, caption: 'four.', continues: true, characters },
    ]);
    for (const f of [10, 24, 34, 50, 63, 64, 90, 259]) {
      const [p, q] = [whole, cut].map((s) => who(evaluate(s, f), 'a'));
      assert.ok(apart(p.position, q.position) < 1e-9, pace + ' at ' + f);
      assert.ok(apart(world(p, p.m.leg(1).foot), world(q, q.m.leg(1).foot)) < 1e-9);
      assert.ok(Math.abs(p.facing - q.facing) < 1e-9);
      assert.equal(p.m.blink, q.m.blink);
    }
    const steps = (s) => cuesFor({ ...s.project, audio: { effects: true, fxLevel: 1 } }, []).filter((c) => c.kind === 'thump').map((c) => c.frame);
    const heard = steps(whole).filter((f) => f < 25 || f >= 34);
    assert.deepEqual(steps(cut).sort((a, b) => a - b), heard.sort((a, b) => a - b));
  }
});

test('an event that waits for a move still finds it finished before the cut', () => {
  const s = make(
    [
      { frames: 60, caption: 'One', events: [{ id: 'go', do: 'move', who: 'a', to: 'b' }, { do: 'give', who: 'a', object: 'cup', to: 'b', at: { after: 'go' } }] },
      { frames: 60, caption: 'two.', continues: true, characters: [{ id: 'a' }, { id: 'b' }] },
    ],
    [{ id: 'cup', prop: 'cup', holder: 'a' }],
  );
  assert.ok(Math.abs(who(evaluate(s, 59), 'a').position[0] - 0.6) < 0.05);
  assert.equal(who(evaluate(s, 60), 'b').held.length, 1);
});

test('library seats say where to sit and which way to face', () => {
  const s = make([{ frames: 200, events: [{ do: 'act', who: 'a', action: 'sit', target: 'bench' }, { do: 'act', who: 'b', action: 'sit', target: 'bench' }] }], [
    { id: 'bench', prop: 'bench', at: [0, 0, 0], facing: 90 },
  ]);
  const [a, b] = ['a', 'b'].map((id) => who(evaluate(s, 199), id));
  for (const p of [a, b]) {
    assert.ok(Math.cos(p.facing - Math.PI / 2) > 1 - 1e-9);
    assert.ok(Math.abs(HIP + p.m.hip[1] - 0.69 / p.scale) < 0.02);
  }
  assert.ok(apart(a.position, b.position) > 1.4, 'side by side');
  assert.equal(evaluate(s, 0).objects[0].facing, Math.PI / 2);
});

test('a thrown object flies from the hand to whoever catches it', () => {
  const s = make([{ events: [{ do: 'act', who: 'a', action: 'throw', target: 'b', at: 0.2 }] }], [{ id: 'ball', prop: 'ball', holder: 'a' }]);
  assert.equal(who(evaluate(s, 24), 'a').held.length, 1);
  const path = [];
  for (let f = 25; !who(evaluate(s, f), 'b').held.length; f++) path.push(evaluate(s, f).objects[0].at);
  assert.ok(path.length >= 8);
  for (let i = 1; i < path.length; i++) assert.ok(apart(path[i], path[i - 1]) < 0.5);
  const thrower = who(evaluate(s, 25), 'a');
  assert.ok(apart(path[0], world(thrower, fromTorso(thrower.m.held.at, thrower.m.trunk))) < 0.05);
  const b = who(evaluate(s, 25 + path.length), 'b');
  assert.ok(apart(path.at(-1), world(b, fromTorso(b.m.held.at, b.m.trunk))) < 0.6);
});

test('imported models stay standing when asked to sit or lie', () => {
  const robot = {
    kind: 'character', id: 'robot', name: 'Robot', description: 'A robot.', size: [1.9, 2.42, 0.6],
    source: { origin: 'user', license: 'my own work' }, model: { type: 'gltf', file: 'robot.glb' },
  };
  for (const action of ['sit', 'lie', 'fall', 'kneel']) {
    const s = compile(checkScene({
      version: 2, title: 'T', library: [robot], cast: [{ id: 'r', model: 'robot' }],
      shots: [{ location: 'square', frames: 120, characters: [{ id: 'r', at: [0, 0, 0] }], events: [{ do: 'act', who: 'r', action }] }],
    }));
    for (const f of [15, 40, 119]) assert.ok(Math.abs(who(evaluate(s, f), 'r').m.headOffset[1]) < 0.05, action);
  }
});

test('contacts are heard on the frame they are seen', () => {
  const heard = (events, frames = 90) => cuesFor({ ...make([{ frames, events }]).project, audio: { effects: true, fxLevel: 1 } }, []);
  assert.deepEqual(heard([{ do: 'act', who: 'a', action: 'clap', seconds: 1 }]).map((c) => c.frame), [12, 21]);
  assert.deepEqual(heard([{ do: 'act', who: 'a', action: 'sneeze', at: 0.5 }]).map((c) => c.frame), [15 + library.sneeze.key]);
  assert.equal(heard([{ do: 'act', who: 'a', action: 'high-five', target: 'b' }], 200).filter((c) => c.kind === 'pop').length, 1);
  // A gesture that is replaced stops sounding.
  assert.equal(heard([{ do: 'act', who: 'a', action: 'stomp' }, { do: 'act', who: 'a', action: 'wave', at: 0.5 }]).filter((c) => c.kind === 'thump').length, 1);
});

const ball = { id: 'ball', prop: 'ball', holder: 'a' };
test('a cut away from the target or partner of an action does not change the pose', () => {
  const both = [{ id: 'a' }, { id: 'b' }];
  for (const [action, target] of [['hug', 'b'], ['point', 'b'], ['look', 'b'], ['handshake', 'b'], ['throw', 'b'], ['push', 'crate']]) {
    const events = [{ do: 'act', who: 'a', action, target }];
    const things = [ball, { id: 'crate', parts: cube, at: [-1, 0, 1.2] }];
    const whole = make([{ frames: 160, events }], things);
    const cut = make([{ frames: 24, events }, { frames: 60, continues: true, characters: [{ id: 'a' }] }, { frames: 76, continues: true, characters: both }], things);
    for (const f of [23, 24, 40, 83, 84, 150]) {
      const [p, q] = [whole, cut].map((s) => who(evaluate(s, f), 'a'));
      assert.ok(apart(p.position, q.position) < 1e-9, `${action} position at ${f}`);
      for (const side of [-1, 1]) assert.ok(apart(p.m.hand(side), q.m.hand(side)) < 1e-9, `${action} hand at ${f}`);
    }
  }
});

test('any mix of actions, moves and cuts can be drawn after repair', () => {
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const many = (n, make) => Array.from({ length: Math.floor(random() * n) }, make);
  const cast = ['a', 'b', 'k'];
  for (let i = 0; i < 150; i++) {
    const event = () => {
      const [w, at, target] = [pick(cast), pick([0, 0, 0.5, 1, { fromEnd: 0.3 }]), pick([...cast, 'ball', 'crate', [1, 0, 1]])];
      return pick([
        { do: 'act', who: w, at, action: pick(actionNames), ...(random() < 0.6 ? { target } : {}) },
        { do: 'act', who: w, at, action: pick(['hug', 'throw', 'point', 'look', 'sit']), target },
        { do: 'move', who: w, at, to: target, pace: pick(['walk', 'run', 'sneak']) },
        { do: pick(['take', 'put']), who: w, at, object: 'ball' },
        { do: 'give', who: w, at, object: 'ball', to: pick(cast) },
        { do: 'set', target: w, at, scale: pick([0.4, 1, 2.5]) },
      ]);
    };
    const mix = {
      version: 2, title: 'T', voice: null, characterStyle: pick(['town', 'classic']),
      cast: [{ id: 'a', model: 'kit' }, { id: 'b', model: 'luna' }, { id: 'k', model: 'poppy' }],
      objects: [ball, { id: 'crate', parts: cube, at: [1, 0, -1], location: 'square' }],
      shots: [0, ...many(4, () => 0)].map(() => ({
        location: random() < 0.85 ? 'square' : 'roof', frames: pick([6, 12, 20, 45]), continues: random() < 0.6, caption: '',
        characters: cast.filter(() => random() < 0.75).map((id) => ({ id })), events: many(5, event),
        camera: { type: 'wide' }, label: '', labelStyle: 'plain', lighting: 'natural',
      })),
    };
    const project = checkScene(repair(sceneSchema.parse(mix)).project);
    const s = compile(project);
    const total = project.shots.reduce((n, shot) => n + shot.frames, 0);
    for (let f = 0; f < total; f++)
      for (const a of evaluate(s, f).actors) assert.ok([...a.position, ...a.m.hand(1), ...a.m.headOffset].every(Number.isFinite), `scene ${i} frame ${f}`);
  }
});

test('a throw always arrives, and nobody passes on what they have not caught', () => {
  const owner = (s) => s.shots.at(-1).objects.get('ball')?.holds.at(-1).holder;
  for (const at of [0, 0.4, 0.7, 1.2, 1.9]) assert.equal(owner(make([{ frames: 60, events: [{ do: 'act', who: 'a', action: 'throw', target: 'b', at }] }, {}], [ball])), 'b', 'thrown at ' + at);
  const s = make([{ events: [{ do: 'act', who: 'a', action: 'throw', target: 'b' }, { do: 'put', who: 'b', object: 'ball', at: 0.8 }] }], [ball]);
  const { holds } = s.shots[0].objects.get('ball');
  assert.deepEqual(holds.map((h) => h.holder), ['a', null, 'b', null]);
  for (let i = 1; i < holds.length; i++) assert.ok(holds[i].start > holds[i - 1].start);
});

test('growing on a seat keeps the character on it', () => {
  const s = make([{ frames: 200, events: [{ do: 'act', who: 'a', action: 'sit', target: 'chair' }, { do: 'set', target: 'a', scale: 2.4, at: 3.5, seconds: 2 }] }], [{ id: 'chair', prop: 'chair', at: [0, 0, 0] }]);
  const hips = (f) => {
    const a = who(evaluate(s, f), 'a');
    return world(a, [0, HIP + a.m.hip[1], a.m.hip[2]]);
  };
  for (let f = 104; f < 200; f++) {
    assert.ok(Math.abs(hips(f)[1] - 0.72) < 0.03, `height ${hips(f)[1]} at ${f}`);
    assert.ok(apart(hips(f), hips(f - 1)) < 0.04, 'at ' + f);
  }
});

test('Classic characters stay on their feet', () => {
  for (const action of ['sit', 'lie', 'sleep', 'fall', 'kneel']) {
    const data = draft([{ characters: [{ id: 'a', at: [0, 0, 0] }], events: [{ do: 'act', who: 'a', action }] }]);
    const s = compile(checkScene({ ...data, characterStyle: 'classic' }));
    for (const f of [15, 40, 119]) assert.ok(Math.abs(who(evaluate(s, f), 'a').m.hip[1]) < 0.05, action);
  }
});

test('what cannot be acted is refused or pointed out in words', () => {
  const act = (event, extra) => () => make([{ events: [{ do: 'act', who: 'a', ...event }, ...(extra ?? [])] }]);
  assert.throws(act({ action: 'sit', target: 'b' }), /cannot sit on b, who is a character/);
  assert.throws(act({ action: 'hug', target: 'b', at: 1 }, [{ do: 'set', target: 'b', scale: 3, seconds: 0.1 }]), /too different in size/);
  for (const action of ['drink', 'eat', 'phone', 'read', 'throw']) {
    assert.equal(library[action].needs, 'object');
    assert.match(act({ action })().notes.join(), new RegExp('nothing in hand to ' + action));
  }
  const cues = cuesFor({ ...act({ action: 'throw', target: 'b' })().project, audio: { effects: true, fxLevel: 1 } }, []);
  assert.equal(cues.length, 0);
});

test('a high-five with a child is held below the face', () => {
  const s = make([{ frames: 200, events: [{ do: 'set', target: 'b', scale: 0.68, seconds: 0.05 }, { do: 'act', who: 'a', action: 'high-five', target: 'b', at: 0.2 }] }]);
  const snap = evaluate(s, s.shots[0].timed.at(-1).key);
  const [a, b] = [who(snap, 'a'), who(snap, 'b')];
  const [p, q] = [world(a, a.m.hand(-1)), world(b, b.m.hand(-1))];
  assert.ok(apart(p, q) < 0.08, 'hands meet, ' + apart(p, q));
  assert.ok(p[1] + 0.235 < 0.68 * 1.95, 'under the chin, at ' + p[1]);
});
test('reaching for someone out of reach holds the arm out and does not fold the body down', () => {
  const lean = (z) => perform(acts('reach', { target: [0, 1.9, z], side: 1 }), 60).torso[0];
  assert.ok(Math.abs(lean(1.3) - lean(3)) < 0.02, lean(1.3) + ' ' + lean(3));
});
