import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, countFor } from '../src/ai/director.mjs';
import { generate, requestFor, readPlan } from '../src/ai/providers.mjs';
import { checked } from '../app/export.mjs';

const options = { actor: 'kit', scene: 'sunset', seconds: 5 };
const key = 'only-a-fixture';
const cfg = (provider) => ({ provider, model: 'example-model', key });
const shot = {
  actor: 'kit',
  scene: 'sunset',
  action: 'walk',
  camera: 'wide',
  label: '1%',
  caption: 'Test',
  pace: 'hold',
};
const demo = { title: 'One percent', shots: [shot, { ...shot, pace: 'quick' }, shot] };
const payload = JSON.stringify(demo);
const answers = {
  openai: {
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: payload }] }],
  },
  anthropic: { stop_reason: 'end_turn', content: [{ type: 'text', text: payload }] },
  gemini: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: payload }] } }] },
};
test('local timing controls five and ten second shots', () => {
  for (const seconds of [5, 10]) {
    const ep = compile(demo, { ...options, seconds });
    assert.deepEqual(
      ep.shots.map((s) => s.frames),
      [12 * seconds, 6 * seconds, 12 * seconds],
    );
    assert.deepEqual(checked(ep), ep);
  }
});
test('reject unknown actions, paths and long captions', () => {
  for (const patch of [
    { action: 'fly' },
    { camera: 'drone' },
    { frames: 1700 },
    { label: 'x'.repeat(13) },
    { caption: 'x'.repeat(45) },
  ]) {
    assert.throws(() => compile({ ...demo, shots: [{ ...shot, ...patch }, shot] }, options));
  }
  assert.throws(() => compile({ ...demo, voice: 'audio/other.wav' }, options));
  assert.throws(() => compile({ ...demo, file: 'a.js' }, options));
});
test('reject changes outside the export policy', () => {
  const ep = compile(demo, options);
  assert.throws(() => checked({ ...ep, voice: 'audio/test.wav' }));
  assert.throws(() => checked({ ...ep, shots: [] }));
  assert.throws(() => checked({ ...ep, shots: ep.shots.map((s) => ({ ...s, frames: 1700 })) }));
});
const hosts = {
  openai: 'api.openai.com',
  anthropic: 'api.anthropic.com',
  gemini: 'generativelanguage.googleapis.com',
};
for (const provider of Object.keys(answers))
  test(provider + ' mock request and response', async () => {
    const r = await generate(cfg(provider), 'a story', options, async (url, args) => {
      assert.equal(new URL(url).hostname, hosts[provider]);
      assert.ok(!url.includes(key) && !args.body.includes(key));
      assert.equal(args.redirect, 'error');
      return { ok: true, json: async () => answers[provider] };
    });
    assert.deepEqual(r.episode, compile(demo, options));
  });
test('refusals and incomplete responses produce no plan', () => {
  assert.throws(() => readPlan('openai', { status: 'incomplete' }));
  assert.throws(() => readPlan('anthropic', { stop_reason: 'refusal' }));
  assert.throws(() => readPlan('gemini', { candidates: [{ finishReason: 'SAFETY' }] }));
  assert.throws(() => requestFor(cfg('other'), 'test', options));
});
test('a rate limit triggers one call and returns no credentials', async () => {
  let calls = 0;
  const answer = await generate(cfg('openai'), 'test', options, async () => {
    calls++;
    return { ok: false, status: 429 };
  });
  assert.equal(calls, 1);
  assert.match(answer.error, /429/);
  assert.ok(!JSON.stringify(answer).includes(key));
});
import {
  checkProject,
  retime,
  locate,
  duration,
  actions,
  splitFrames,
  actors,
  locations,
} from '../src/timeline.ts';
import { pose } from '../src/animation/Movement.ts';
import film from '../episodes/signal.json' with { type: 'json' };
test('length is exact for every requested runtime including two minutes', () => {
  for (let seconds = 5; seconds <= 120; seconds++) {
    const shots = Array.from({ length: countFor(seconds) }, (_, i) => ({
      ...shot,
      scene: locations[i % locations.length],
      actor: actors[i % actors.length],
      action: actions[i % actions.length],
      pace: ['quick', 'hold', 'normal'][i % 3],
    }));
    const ep = checked(compile({ title: 'test', shots }, { ...options, seconds }));
    assert.equal(duration(ep), seconds * 30);
    assert.equal(ep.shots[0].actor, 'kit');
    assert.equal(ep.shots[0].scene, 'sunset');
    assert.equal(ep.shots[1].actor, actors[1]);
    assert.equal(ep.shots[1].scene, locations[1]);
    assert.equal(locate(ep.shots, seconds * 30 - 1).index, shots.length - 1);
    assert.throws(() => locate(ep.shots, seconds * 30));
  }
});
test('timing clamps to 15 frames per cut, rounds once and only once', () => {
  assert.deepEqual(splitFrames([1, 1, 1], 61), [21, 20, 20]);
  assert.deepEqual(splitFrames([1, 1, 50], 95), [15, 15, 65]);
  assert.throws(() => splitFrames([1, 1], 29));
  assert.throws(() => splitFrames([1, 1], 3601));
  assert.throws(() => splitFrames([1, 0], 600));
  const ep = retime(film, 3600);
  assert.equal(duration(checkProject(ep)), 3600);
  assert.deepEqual(retime(ep, 900), film);
  assert.equal(duration(film), 900);
});
test('long stories cannot smuggle fields or exceed project boundaries', () => {
  for (const patch of [
    { scene: 'ocean' },
    { actor: 'pilot' },
    { color: '#eee' },
    { frames: 14 },
    { frames: 3601 },
  ])
    assert.throws(() => checked({ ...film, shots: [{ ...film.shots[0], ...patch }] }));
  assert.throws(() => checked({ ...film, shots: Array(61).fill({ ...film.shots[0], frames: 15 }) }));
  assert.throws(() => checked({ ...film, key: 'secret' }));
  assert.throws(() => compile(demo, { ...options, seconds: 120 }));
  assert.throws(() => compile(demo, { ...options, seconds: 121 }));
});
test('motions are frame deterministic and jumps land on the floor', () => {
  for (const action of actions)
    for (const frames of [15, 30, 36, 80, 190]) {
      const shots = [{ ...film.shots[0], action, frames }];
      for (let i = 0; i < frames; i++) {
        const a = pose(locate(shots, i));
        assert.ok(Number.isFinite(a.arm(1).spread + a.gait.z + a.altitude + a.bounce));
        assert.ok(a.altitude >= 0);
        assert.deepEqual(pose(locate(shots, i)).arm(-1), a.arm(-1));
      }
      assert.equal(pose(locate(shots, frames - 1)).altitude, 0);
    }
});
test('one simulated API call compiles a 40-shot 120-second film', async () => {
  const story = { title: 'Long story', shots: Array(40).fill(shot) };
  const answer = await generate(
    cfg('openai'),
    'An extended story',
    { ...options, seconds: 120 },
    async (_, opts) => {
      assert.match(JSON.parse(opts.body).instructions, /40 shots/);
      return {
        ok: true,
        json: async () => ({
          status: 'completed',
          output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(story) }] }],
        }),
      };
    },
  );
  assert.equal(duration(checked(answer.episode)), 3600);
});
import long from '../episodes/loop.json' with { type: 'json' };
test('the two-minute sample covers every frame, actor, action, scene and camera', () => {
  const film = checked(long);
  assert.equal(duration(film), 3600);
  const sets = { actor: new Set(), action: new Set(), scene: new Set(), camera: new Set() };
  for (let frame = 0; frame < 3600; frame++) {
    const { index, shot } = locate(film.shots, frame);
    assert.equal(index, Math.floor(frame / 90));
    for (const key of Object.keys(sets)) sets[key].add(shot[key]);
  }
  assert.equal(sets.actor.size, 5);
  assert.equal(sets.scene.size, 5);
  assert.equal(sets.action.size, 9);
  assert.equal(sets.camera.size, 5);
});
