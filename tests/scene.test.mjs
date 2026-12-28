import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { duration, audioKey, retime } from '../src/timeline.ts';
import { cuesFor } from '../src/audio/effects.mjs';
import { prepareAudio } from '../src/audio/score.mjs';
import { library } from '../src/animation/library.ts';
import { pose } from '../src/animation/Movement.ts';
import { walk } from '../src/animation/walk.ts';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { migrate } from '../src/scene/migrate.ts';
import { checkAny, checkScene, repair, settle } from '../src/scene/project.ts';
import { sceneSchema } from '../src/scene/schema.ts';
import { short, film, long, treadmill } from './fixtures.mjs';

const load = (n) => JSON.parse(readFileSync(new URL(`../episodes/${n}.json`, import.meta.url)));
const flat = (x) => JSON.parse(JSON.stringify(x)); // drop the pose helper functions
const cube = [{ shape: 'box', size: [1, 1, 1], color: '#ffffff' }];
const make = (shots, extra = {}) => ({
  version: 2,
  title: 'T',
  cast: [
    { id: 'a', model: 'kit' },
    { id: 'b', model: 'luna' },
  ],
  objects: [{ id: 'box', holder: 'a', parts: cube }],
  shots: shots.map((s) => ({
    location: 'square',
    frames: 90,
    characters: [
      { id: 'a', at: [-2, 0, 0] },
      { id: 'b', at: [2, 0, 0] },
    ],
    ...s,
  })),
  ...extra,
});
const scene = (...args) => compile(checkScene(make(...args)));
const actor = (snap, id) => snap.actors.find((a) => a.id === id);

test('version 1 projects still load, and match their original poses in the new runtime', () => {
  for (const project of [short, film, long, treadmill]) {
    const ep = checkAny(project);
    assert.equal('version' in ep, false);
    const next = sceneSchema.parse(migrate(ep));
    const compiled = compile(next);
    assert.deepEqual(compiled.issues, []);
    assert.equal(duration(next), duration(ep));
    let start = 0;
    for (const shot of ep.shots) {
      for (const local of [0, 7, shot.frames - 1]) {
        const [a] = evaluate(compiled, start + local).actors;
        assert.equal(a.model, shot.actor ?? ep.actor);
        if (!a.town && (library[shot.action].posture || shot.action === 'stand')) continue; // Classic characters stay standing
        assert.deepEqual(flat(a.m), flat(pose({ shot, local })));
        for (const s of [-1, 1]) assert.deepEqual(a.m.arm(s), pose({ shot, local }).arm(s));
      }
      start += shot.frames;
    }
  }
});

test('frames can be evaluated in any order', () => {
  const project = checkScene(load('handover'));
  const total = duration(project);
  const compiled = compile(project);
  const forward = Array.from({ length: total }, (_, f) => flat(evaluate(compiled, f)));
  for (let f = total - 1; f >= 0; f -= 7)
    assert.deepEqual(flat(evaluate(compile(project), f)), forward[f]);
});

test('actors move at the same time and stop short of each other', () => {
  const s = scene([
    {
      events: [
        { do: 'move', who: 'a', to: 'b', gap: 1.5, seconds: 2 },
        { do: 'act', who: 'a', action: 'wave' },
        { do: 'move', who: 'b', to: [2, 0, -1], seconds: 1 },
      ],
    },
  ]);
  const mid = evaluate(s, 30);
  assert.ok(Math.abs(actor(mid, 'a').position[0] + 0.75) < 1e-9);
  assert.ok(actor(mid, 'a').m.arm(1).spread > 1, 'waves while walking');
  assert.notEqual(actor(evaluate(s, 25), 'a').m.gait.swing, 0);
  assert.deepEqual(actor(mid, 'b').position, [2, 0, -1]);
  assert.ok(Math.abs(actor(evaluate(s, 89), 'a').position[0] - 0.5) < 1e-9);
});

test('planted feet do not slide for any path length', () => {
  for (const length of [0.3, 1, 2.4, 3.7, 9]) {
    const n = Math.max(1, Math.round(length / 0.6)) + 1;
    for (let step = 0; step < n; step++) {
      const side = step % 2 ? 1 : -1;
      const at = (t) => {
        const w = walk((step + t) / n, length);
        return w.z + w.foot(side).z;
      };
      assert.ok(Math.abs(at(0.1) - at(0.9)) < 1e-8);
    }
  }
});

test('ownership, scale and position carry into later shots and back to a location', () => {
  const s = scene([
    {
      events: [
        { id: 'go', do: 'move', who: 'a', to: 'b' },
        { do: 'give', who: 'a', object: 'box', to: 'b', at: { after: 'go' } },
        { do: 'set', target: 'b', scale: 2 },
      ],
      frames: 150,
    },
    { location: 'pines', characters: [{ id: 'b' }], events: [{ do: 'put', who: 'b', object: 'box' }] },
    { characters: [{ id: 'a' }, { id: 'b' }] },
    { location: 'pines', characters: [{ id: 'a' }] },
  ]);
  assert.equal(actor(evaluate(s, 0), 'a').held[0].id, 'box');
  assert.equal(actor(evaluate(s, 149), 'b').held[0].id, 'box');
  assert.equal(actor(evaluate(s, 150), 'b').held[0].id, 'box');
  assert.equal(actor(evaluate(s, 150), 'b').scale, 2);
  const back = evaluate(s, 240);
  assert.ok(Math.abs(actor(back, 'a').position[0] - 0.6) < 1e-9);
  assert.equal(back.objects.length, 0, 'the box stayed in the pines');
  assert.equal(evaluate(s, 330).objects[0].id, 'box');
});

test('anchors resolve to words, completion and the end of the shot', () => {
  const shot = {
    caption: 'Look, a box!',
    events: [
      { id: 'w', do: 'act', who: 'a', action: 'jump', at: { word: 'box' }, seconds: 0.5 },
      { do: 'sound', sound: 'ding', at: { after: 'w', offset: 0.1 } },
      { do: 'effect', effect: 'flash', at: { fromEnd: 0.5 } },
    ],
  };
  const project = checkScene(make([{}, shot], { audio: { effects: true } }));
  const starts = (words) => compile(project, words).shots[1].timed.map((t) => t.start);
  assert.deepEqual(starts([]), [60, 74, 78]);
  const words = ['Look,', 'a', 'box!'].map((w, i) => ({ line: 1, w, s: 3 + i * 0.5, e: 3.4 + i * 0.5 }));
  assert.deepEqual(starts(words), [30, 48, 74]);
  assert.ok(cuesFor(project, words).some((c) => c.kind === 'ding' && c.frame === 90 + 48));
});

test('a shortened shot keeps the result of late events', () => {
  const project = checkScene(make([{ events: [{ do: 'give', who: 'a', object: 'box', to: 'b', at: 2.9 }] }, {}]));
  const s = compile(retime(project, 40));
  assert.deepEqual(s.issues, []);
  assert.equal(actor(evaluate(s, 39), 'b').held[0].id, 'box');
});

test('impossible scenes are rejected with a reason', () => {
  const bad = (events, reason, shot = {}) =>
    assert.throws(() => checkScene(make([{ events, ...shot }])), reason);
  bad([{ do: 'move', who: 'ghost', to: [0, 0, 0] }], /ghost is not on stage/);
  bad([{ do: 'give', who: 'b', object: 'box', to: 'a' }], /b does not hold box/);
  bad([{ do: 'take', who: 'b', object: 'box' }], /held by a/);
  bad([{ do: 'act', who: 'a', action: 'wave', at: { word: 'none' } }], /word not in the caption/);
  bad(
    [
      { id: 'x', do: 'sound', sound: 'pop', at: { after: 'y' } },
      { id: 'y', do: 'sound', sound: 'pop', at: { after: 'x' } },
    ],
    /circular/,
  );
  bad([], /ghost is not in this shot/, { camera: { type: 'wide', target: 'ghost' } });
  bad([{ do: 'eval', code: '1' }], /Invalid/);
  assert.throws(() => checkAny({ ...make([{}]), version: 3 }));
});

test('narration and the audio cache accept version 2', async () => {
  const project = make([{ caption: 'Hello there.', events: [{ do: 'sound', sound: 'pop', at: { word: 1 } }] }], {
    audio: { narrator: 'af_heart', effects: true },
  });
  const r = await prepareAudio(project, undefined, async () => ({
    pcm: new Float32Array(24000).fill(0.1),
    words: [
      { w: 'Hello', s: 0, e: 0.4 },
      { w: 'there.', s: 0.5, e: 0.9 },
    ],
  }));
  assert.equal(r.words.length, 2);
  assert.deepEqual(r.cues.map((c) => [c.kind, c.frame]), [['pop', 17]]);
  const key = audioKey(r.episode);
  const [shot] = r.episode.shots;
  assert.equal(audioKey({ ...r.episode, shots: [{ ...shot, camera: { type: 'close' } }] }), key);
  assert.notEqual(audioKey({ ...r.episode, shots: [{ ...shot, events: [] }] }), key);
});

test('automatic lengths settle once and stay put', () => {
  const walk = { do: 'move', who: 'a', to: [30, 0, 0] };
  for (const events of [[walk], [{ do: 'act', who: 'a', action: 'wave', at: { fromEnd: 0.5 } }]]) {
    const once = settle(sceneSchema.parse(make([{ auto: true, frames: 60, events }])));
    const again = settle(settle(once));
    assert.equal(again.shots[0].frames, once.shots[0].frames);
    assert.ok(once.shots[0].frames <= 180);
  }
});

test('deleting a scene never leaves a project that cannot be saved', () => {
  const project = sceneSchema.parse(
    make([{ location: 'pines', camera: { type: 'insert', target: ['b', 'box'] }, speaker: 'b', characters: [{ id: 'b' }] }]),
  );
  const { project: fixed } = repair(project);
  assert.deepEqual(checkScene(fixed).shots[0].camera, { type: 'insert', target: ['b'] });
});

test('heads follow a jump and an insert finds a held object', () => {
  const jump = scene([{ events: [{ do: 'act', who: 'a', action: 'jump' }] }]);
  const top = (f) => evaluate(jump, f).heads.find((h) => h.id === 'a').top;
  assert.ok(top(17) < top(0) - 0.02);
  const insert = scene([{ camera: { type: 'insert', target: 'box' } }]);
  const [subject] = evaluate(insert, 0).subjects;
  assert.equal(subject.id, 'box');
  assert.equal(subject.object.holder, 'a');
  assert.ok(subject.at[1] > 1 && subject.at[0] < -2);
  const raised = [{ ...cube[0], at: [0, 1.1, 0] }];
  const shelf = scene([{ camera: { type: 'insert', target: 'box' } }], {
    objects: [{ id: 'box', at: [1, 0, 0], parts: raised }],
  });
  assert.deepEqual(evaluate(shelf, 0).subjects[0].at, [1, 1.1, 0]);
});
