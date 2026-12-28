import test from 'node:test';
import assert from 'node:assert/strict';
import { headBoxes, project, shoot } from '../src/render/camera.ts';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { checkScene } from '../src/scene/project.ts';
import { sceneCameras } from '../src/scene/schema.ts';
import { cuesFor } from '../src/audio/effects.mjs';
import { locations } from '../src/timeline.ts';
import { fillCuts, hangs, placeCuts, secondsOf, vary } from '../src/ai/manifest/shots.mjs';

const face = [{ shape: 'box', size: [0.4, 0.4, 0.1], color: '#ffffff' }];
const pair = [
  { id: 'a', at: [-1.1, 0, 0], facing: 90 },
  { id: 'b', at: [1.1, 0, 0], facing: -90 },
];
const film = (shots) =>
  checkScene({
    version: 2,
    title: 'T',
    cast: [
      { id: 'a', model: 'dino' },
      { id: 'b', model: 'luna' },
    ],
    objects: [
      { id: 'cup', holder: 'b', parts: face },
      { id: 'note', at: [0, 0, 0.9], parts: face },
    ],
    shots: shots.map((s) => ({ location: 'square', frames: 30, characters: pair, ...s })),
  });
const look = (shot, f = 15) => evaluate(compile(film([shot])), f);
const seen = (snap, p) => project(snap.camera, p);
const headOf = (snap, id) => snap.heads.find((h) => h.id === id);
const within = (p, edge = 0) => p && p.x > edge && p.x < 1 - edge && p.y > edge && p.y < 1 - edge;

test('every camera gives a finite view from above the floor in every place', () => {
  for (const location of locations)
    for (const type of sceneCameras)
      for (const target of [undefined, 'a', ['a', 'b'], ['b', 'cup'], 'note']) {
        const s = compile(film([{ location, camera: { type, ...(target ? { target } : {}) } }]));
        for (const f of [0, 15, 29]) {
          const { camera } = evaluate(s, f);
          const label = [location, type, target].join(' ');
          assert.ok([...camera.position, ...camera.target, camera.fov, camera.extra].every(Number.isFinite), label);
          assert.ok(camera.position[1] > 0, label + ' is under the floor');
          assert.ok(camera.extra >= 0 && camera.fov > 20 && camera.fov < (type === 'fisheye' ? 125 : 80), label);
        }
      }
});

test('faces are filmed from the front, whichever way someone stands', () => {
  for (const type of ['push', 'close', 'reaction'])
    for (const facing of [-90, -45, 0, 45, 90]) {
      const snap = look({ characters: [{ id: 'a', at: [0, 0, 0], facing }], camera: { type, target: 'a' } });
      const [x, , z] = snap.camera.position;
      const off = Math.abs(((Math.atan2(x, z) * 180) / Math.PI - facing + 540) % 360 - 180);
      assert.ok(off < 45, `${type} at ${facing} is ${off} from the front`);
      const head = headOf(snap, 'a');
      // A reaction may crop the hat and hair, never the face.
      const spare = type === 'reaction' ? 0.12 : 0;
      assert.ok(head.left > -spare && head.right < 1 + spare && head.top > -spare, type + ': the face is whole');
      assert.ok(head.bottom < 0.66, type + ': the caption has room');
    }
});

test('tall, small and raised arms all stay in frame', () => {
  for (const type of ['wide', 'push', 'close', 'low', 'high', 'pull', 'orbit'])
    for (const scale of [0.6, 1, 4])
      for (const action of ['wave', 'react', 'dance']) {
        const shot = {
          frames: 60,
          characters: [{ id: 'a', at: [0, 0, 0] }],
          camera: { type, target: 'a' },
          events: [
            { do: 'set', target: 'a', scale, seconds: 0.05 },
            { do: 'act', who: 'a', action },
          ],
        };
        for (const f of [10, 30, 59]) {
          const snap = look(shot, f);
          const head = headOf(snap, 'a');
          assert.ok(head.top > 0.02 && head.left > 0 && head.right < 1, `${type} ${scale} ${action}: head`);
          for (const hand of snap.subjects[0].hands)
            if (hand[1] > 2 * scale) assert.ok(within(seen(snap, hand)), `${type} ${scale} ${action}: raised hand`);
        }
      }
});

test('an insert fills the picture with its object and keeps it above the caption', () => {
  for (const target of ['cup', 'note']) {
    const snap = look({ camera: { type: 'insert', target } });
    const [subject] = snap.subjects;
    assert.equal(subject.id, target);
    const [x, y, z] = subject.at;
    const p = seen(snap, [x, y + subject.object.size[1] / 2, z]);
    assert.ok(within(p, 0.2) && p.y < 0.6, target + ' sits at ' + p.y);
    const wide = 0.4 / (2 * p.depth * Math.tan((snap.camera.fov * Math.PI) / 360) * (9 / 16));
    assert.ok(wide > 0.3, target + ' is only ' + wide.toFixed(2) + ' of the width');
  }
});

test('over the shoulder and first person look from one to the other', () => {
  const over = look({ camera: { type: 'over-shoulder', target: ['a', 'b'] } });
  assert.equal(over.subjects[0].id, 'b', 'the far face is in focus');
  const [near, far] = [headOf(over, 'a'), headOf(over, 'b')];
  assert.ok(near.bottom - near.top > 1.4 * (far.bottom - far.top), 'the shoulder is nearer');
  const center = (h) => (h.left + h.right) / 2;
  assert.ok(Math.abs(center(near) - center(far)) > 0.3, 'they do not cover each other');
  assert.ok(far.left > 0 && far.right < 1);
  const eyes = look({ camera: { type: 'first-person', target: ['a', 'b'] } });
  assert.equal(headOf(eyes, 'a'), undefined, 'nobody sees their own head');
  assert.ok(headOf(eyes, 'b').left > 0 && headOf(eyes, 'b').right < 1);
  assert.ok(Math.hypot(eyes.camera.position[0] + 1.1, eyes.camera.position[2]) < 0.9);
});

test('no lens ends up inside a character or object', () => {
  for (const type of sceneCameras)
    for (const gap of [1.4, 2, 3.5]) {
      const characters = [
        { id: 'a', at: [-gap / 2, 0, 0], facing: 90 },
        { id: 'b', at: [gap / 2, 0, 0], facing: -90 },
      ];
      const snap = look({ characters, camera: { type, target: ['a', 'b'] } });
      const [x, y, z] = snap.camera.position;
      for (const c of characters) {
        const [dx, dz] = [Math.abs(x - c.at[0]), Math.abs(z - c.at[2])];
        // First person stands just in front of its own face.
        const room = type === 'first-person' && c.id === 'a' ? 0.4 : 0.6;
        assert.ok(Math.hypot(dx, dz) > room || y > 3.1, `${type} ${gap}: ${dx.toFixed(2)} ${dz.toFixed(2)}`);
      }
    }
});

test('the camera drifts a little and never jumps', () => {
  for (const type of sceneCameras) {
    const s = compile(
      film([{ frames: 60, camera: { type, target: ['a', 'b'] }, events: [{ do: 'move', who: 'a', to: [-2.5, 0, 0] }] }]),
    );
    let before,
      moved = 0;
    for (let f = 0; f < 60; f++) {
      const { position } = evaluate(s, f).camera;
      if (before) {
        const step = Math.hypot(...position.map((v, i) => v - before[i]));
        assert.ok(step < 0.6, `${type} jumps ${step.toFixed(2)} at ${f}`);
        moved += step;
      }
      before = position;
    }
    assert.ok(moved > 0.05, type + ' is frozen');
  }
});

const line = 'On Monday, I bought a cup of lemonade from my crush.'.split(' ');
test('planned cuts land on their word without leaving a small word hanging', () => {
  const cuts = placeCuts(line, [
    { on: '', camera: 'wide', focus: [] },
    { on: 'cup', camera: 'insert', focus: ['cup'] },
    { on: 'crush', camera: 'close', focus: ['b'] },
  ]);
  assert.deepEqual(cuts.map((c) => line[c.from]), ['On', 'a', 'from']);
  for (const c of cuts.slice(1)) assert.ok(!hangs(line[c.from - 1]));
  // A cut that would strand the first word of a sentence moves to its start.
  const two = 'Careful. It makes you honest.'.split(' ');
  assert.deepEqual(placeCuts(two, [{ on: '' }, { on: 'makes' }]).map((c) => c.from), [0, 1]);
  // Unknown and repeated words still give an ordered cut.
  const odd = placeCuts(line, [{ on: '' }, { on: 'banana' }, { on: 'crush' }]);
  assert.ok(odd.every((c, i) => !i || c.from > odd[i - 1].from));
});

test('a lazy plan is still cut to a fast rhythm with changing shots', () => {
  const words = [...line, ...'I laughed. Then I took one sip, and my mouth opened by itself.'.split(' ')];
  const cuts = fillCuts(words, placeCuts(words, [{ on: '', camera: 'wide', focus: [] }]), [], ['cup']);
  const shots = vary(cuts, { words, people: ['a', 'b'], things: ['cup'] });
  const lengths = shots.map((s, i) => secondsOf(words.slice(s.from, shots[i + 1]?.from)));
  assert.ok(Math.max(...lengths) < 1.8 && Math.min(...lengths) > 0.5, lengths.map((n) => n.toFixed(1)).join(' '));
  assert.ok(new Set(shots.map((s) => s.camera)).size >= 4);
  const key = (s) => s.camera + s.focus;
  assert.ok(shots.every((s, i) => !i || key(s) !== key(shots[i - 1])));
  const cup = shots.findIndex((s, i) => words.slice(s.from, shots[i + 1]?.from).includes('cup'));
  assert.deepEqual([shots[cup].camera, shots[cup].focus], ['insert', ['cup']]);
});

test('an action that spans cuts looks and sounds exactly like one that does not', () => {
  const cube = [{ shape: 'box', size: [0.4, 0.4, 0.4], color: '#ffffff' }];
  const events = [
    { id: 'walk', do: 'move', who: 'a', to: [2, 0, 0], seconds: 2 },
    { do: 'act', who: 'a', action: 'wave', at: 1.2, seconds: 1 },
    { do: 'act', who: 'a', action: 'jump', at: { after: 'walk' } },
    { do: 'give', who: 'a', object: 'box', to: 'b', at: 2.2 },
    { do: 'set', target: 'b', scale: 2, at: 2.5 },
  ];
  const cutInto = (lengths) =>
    checkScene({
      version: 2,
      title: 'T',
      audio: { narrator: 'off', effects: true },
      cast: [
        { id: 'a', model: 'kit' },
        { id: 'b', model: 'luna' },
      ],
      objects: [{ id: 'box', holder: 'a', parts: cube }],
      shots: lengths.map((frames, i) => ({
        location: 'square',
        frames,
        ...(i
          ? { continues: true, characters: [{ id: 'a' }, { id: 'b' }] }
          : { characters: [{ id: 'a', at: [-2, 0, 0] }, { id: 'b', at: [3, 0, 0] }], events }),
      })),
    });
  const [whole, parts] = [cutInto([120]), cutInto([20, 17, 30, 8, 45])];
  const [one, many] = [compile(whole), compile(parts)];
  const drawn = ({ actors, objects }) =>
    JSON.stringify([actors.map((a) => [a, a.m.arm(1), a.m.arm(-1)]), objects]);
  for (let f = 0; f < 120; f++) assert.equal(drawn(evaluate(many, f)), drawn(evaluate(one, f)), 'frame ' + f);
  const heard = (p) =>
    cuesFor(p, []).map((c) => [c.frame, c.kind, c.gain].join(' ')).sort();
  assert.deepEqual(heard(parts), heard(whole));
  // Without `continues` a cut still starts afresh.
  const apart = checkScene({ ...parts, shots: parts.shots.map(({ continues, ...s }) => s) });
  assert.notEqual(drawn(evaluate(compile(apart), 40)), drawn(evaluate(one, 40)));
});

test('cameras follow a head that sitting, bending or lying down carries away', () => {
  const body = (lift, drift) => ({
    people: [{ id: 'a', at: [0, 0, 0], scale: 1, town: true, running: false, facing: 0.4, tall: 3, hands: [[-0.7, 0.4, 0], [0.7, 0.4, 0]], lift, drift }],
    objects: [],
  });
  for (const [name, lift, drift] of [['sitting', -0.5, [0, -0.1]], ['lying', -1.75, [-0.4, -1.3]], ['jumping', 0.7, undefined]])
    for (const type of ['wide', 'push', 'close', 'reaction', 'high']) {
      const stage = () => body(lift, drift);
      const camera = shoot({ type, targets: ['a'], frames: 30, stage }, 15);
      const [head] = headBoxes(camera, stage().people);
      const [x0, z0] = drift ?? [0, 0];
      const [x, y] = [(head.left + head.right) / 2, (head.top + head.bottom) / 2];
      assert.ok(x > 0.15 && x < 0.85 && y > 0.1 && y < 0.66, `${name} ${type}: ${x.toFixed(2)} ${y.toFixed(2)}`);
      if (name === 'lying' && type === 'close') {
        assert.ok(camera.position[1] > 2.5, 'looks down at the face');
        const from = Math.atan2(camera.position[0] - x0, camera.position[2] - z0);
        assert.ok(Math.abs(from - 0.4) > 0.8, 'from the side, not over the shoes');
      }
    }
});

test('scenery never stands between the camera and its subject', () => {
  const person = (id, x, scale = 1) => ({
    id, at: [x, 0, 0], scale, town: true, running: false, facing: 0, tall: 3, lift: 0,
    hands: [[x - 0.72 * scale, 0.9 * scale, 0], [x + 0.72 * scale, 0.9 * scale, 0]],
  });
  const box = (x, z, w, h, d) => ({ min: [x - w / 2, 0, z - d / 2], max: [x + w / 2, h, z + d / 2] });
  const cases = [
    ['a lamp post in front of one of two', [person('a', -2), person('b', 2)], [box(1.75, 4, 0.3, 6, 0.3)], ['wide', 'push', 'close']],
    ['a counter in front', [person('a', 0)], [box(0, 2.2, 4, 1.4, 1)], ['push', 'close', 'reaction']],
    ['a tree in front of a giant', [person('a', 0, 3)], [box(-1, 6, 4, 9, 4)], ['wide', 'pull', 'low', 'close']],
    ['a hedge all round', [person('a', 0)], [box(0, 5, 14, 5, 0.5), box(6, 0, 0.5, 5, 12), box(-6, 0, 0.5, 5, 12)], ['wide', 'high', 'pull', 'low']],
  ];
  const crosses = ({ min, max }, from, to) => {
    for (let i = 0; i <= 400; i++) {
      const p = from.map((v, k) => v + ((to[k] - v) * i) / 400);
      if (p.every((v, k) => v > min[k] && v < max[k])) return true;
    }
    return false;
  };
  for (const [name, people, scenery, types] of cases)
    for (const type of types) {
      let asked = 0;
      const targets = type === 'close' || type === 'reaction' ? [people.at(-1).id] : people.map((p) => p.id);
      const stage = () => ({ people, objects: [] });
      const shot = { type, targets, frames: 40, stage, scenery: () => (asked++, scenery) };
      for (const f of [0, 20, 39]) {
        const { position, subjects } = shoot(shot, f);
        for (const s of subjects)
          for (const b of scenery)
            assert.ok(!crosses(b, position, [s.at[0], 2.25 * s.scale, s.at[2]]), `${name}, ${type}: ${s.id} is hidden at ${f}`);
      }
      assert.equal(asked, 1, 'decided once per shot');
    }
});

test('a hand-over stays in the picture from one hand to the other', () => {
  for (const gap of [1.8, 2.6]) {
    const characters = [
      { id: 'a', at: [-gap / 2, 0, 0], facing: 90 },
      { id: 'b', at: [gap / 2, 0, 0], facing: -90 },
    ];
    const s = compile(film([{ frames: 40, characters, camera: { type: 'insert', target: 'cup' }, events: [{ do: 'give', who: 'b', object: 'cup', to: 'a', at: 0.2 }] }]));
    for (let f = 0; f < 40; f += 3) {
      const { camera, subjects: [cup] } = evaluate(s, f);
      const p = project(camera, [cup.at[0], cup.at[1] + 0.2, cup.at[2]]);
      assert.ok(within(p, 0.08), `${gap} at ${f}: ${p.x.toFixed(2)} ${p.y.toFixed(2)}`);
    }
  }
});

test('the fisheye rushes up to a face, bends the picture and sees the whole place', () => {
  const shot = { characters: [{ id: 'a', at: [0, 0, 0], facing: 0 }], frames: 45, camera: { type: 'fisheye', target: 'a' } };
  const [near, far] = [look(shot, 44), look(shot, 0)].map((snap) => ({ snap, head: headOf(snap, 'a') }));
  const tall = ({ head }) => head.bottom - head.top;
  assert.ok(tall(near) > 1.35 * tall(far), 'it moves in');
  for (const { head, snap } of [near, far]) {
    const [x, y] = [(head.left + head.right) / 2, (head.top + head.bottom) / 2];
    assert.ok(x > 0.3 && x < 0.7 && y > 0.2 && y < 0.7, 'the face is near the middle');
    // Straight through the middle nothing moves; the edges are pulled in.
    const { target, position, bend, fov } = snap.camera;
    const middle = project(snap.camera, target);
    assert.ok(Math.abs(middle.x - 0.5) < 1e-6 && Math.abs(middle.y - 0.5) < 1e-6);
    const beside = target.map((v, i) => v + [1.5, 0, 0][i]);
    assert.ok(Math.abs(project({ position, target, fov, bend }, beside).x - 0.5) > Math.abs(project({ position, target, fov }, beside).x - 0.5));
  }
  for (const facing of [-120, -45, 30, 90]) {
    const { camera } = look({ ...shot, characters: [{ id: 'a', at: [0, 0, 0], facing }, { id: 'b', at: [2.2 * Math.sin((facing * Math.PI) / 180), 0, 2.2 * Math.cos((facing * Math.PI) / 180)] }] }, 44);
    const off = Math.abs(((Math.atan2(camera.position[0], camera.position[2]) * 180) / Math.PI - facing + 540) % 360 - 180);
    assert.ok(off < 36, `the face from the front, ${off} degrees off`);
  }
  // A raised fist never fills the picture.
  const wave = look({ ...shot, events: [{ do: 'act', action: 'gasp', who: 'a' }] }, 44);
  const eye = wave.camera.position;
  for (const h of wave.subjects[0].hands) assert.ok(Math.hypot(...h.map((v, i) => v - eye[i])) > 0.8, 'the lens is clear of the hands');
  const town = look({ characters: pair, camera: { type: 'fisheye' } });
  assert.ok(town.camera.position[1] > 6, 'from above');
  for (const p of [[-1.1, 1, 0], [1.1, 1, 0], [-6, 0, -4], [6, 0, -4]]) assert.ok(within(seen(town, p)), String(p));
  assert.equal(look({ camera: { type: 'wide' } }).camera.bend, undefined);
});

test('a camera the script asks for survives a short line', () => {
  const words = 'Until Dino got an A plus.'.split(' ');
  const cut = (camera, on = '') => ({ camera, focus: ['dino'], on });
  for (const plan of [[cut('wide'), cut('insert', 'got'), cut('fisheye', 'A')], [cut('wide'), cut('insert', 'got'), cut('fisheye', 'plus')], [cut('wide'), cut('insert', 'Dino'), cut('fisheye', 'A')], [cut('wide'), cut('fisheye', 'got'), cut('insert', 'plus')]])
    assert.ok(placeCuts(words, plan).some((c) => c.camera === 'fisheye'), plan.map((c) => c.on).join(' '));
  const town = 'Nothing ever happened in this quiet little town until one day.'.split(' ');
  assert.equal(fillCuts(town, [{ camera: 'fisheye', focus: [], from: 0 }]).length, 1);
});
