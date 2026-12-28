import test from 'node:test';
import assert from 'node:assert/strict';
import { direct } from '../src/ai/director.mjs';
import { generate, requestFor, readPlan } from '../src/ai/providers.mjs';
import { ask, cleanEnv } from '../src/ai/assistants.mjs';
import { writeFileSync } from 'node:fs';
import { splitScript, pieceText, wording } from '../src/ai/script.mjs';
import { prepareAudio } from '../src/audio/score.mjs';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { repair } from '../src/scene/project.ts';
import { checked } from '../app/export.mjs';

const source = `Scene 1: a busy market.
Narrator: Kit only wanted one apple. It cost $3.50, sadly.
(The seller hands him the apple.)
Kit says: "Thanks! I love it."
Narrator: Then he grew.`;
const script = splitScript(source);
const texts = script.pieces.map((_, i) => pieceText(script, i + 1));
const at = (text) => texts.indexOf(text) + 1;
const act = (patch) => ({ who: '', to: '', object: '', x: 0, z: 0, size: 0, word: '', then: false, ...patch });
const kit = { id: 'Kit', stay: false, x: -2.5, z: 0, facing: 90 };
const seller = { id: 'The Seller', stay: false, x: 1.5, z: 0, facing: -90 };
const base = {
  speaker: '',
  location: 'square',
  lighting: 'natural',
  camera: 'wide',
  focus: [],
  label: '',
  cast: [kit, seller],
  actions: [],
};
const part = { shape: 'sphere', color: '#e23b34', width: 0.4, height: 0.4, depth: 0.4, x: 0, y: 0, z: 0 };
const demo = {
  title: 'The apple',
  characters: [
    { id: 'Kit', model: 'kit', color: 'original' },
    { id: 'The Seller', model: 'milo', color: 'fern' },
  ],
  objects: [{ id: 'apple', holder: 'The Seller', location: 'square', x: 0, z: 0, parts: [part] }],
  scenes: [
    {
      ...base,
      say: [at('Kit only wanted one apple.'), at('It cost $3.50, sadly.')],
      actions: [
        act({ do: 'walk_to', who: 'Kit', to: 'The Seller' }),
        act({ do: 'give', who: 'The Seller', to: 'Kit', object: 'apple', then: true }),
      ],
    },
    { ...base, say: [at('Thanks! I love it.')], speaker: 'Kit', cast: [{ ...kit, stay: true }] },
    {
      ...base,
      say: [at('Then he grew.')],
      cast: [{ ...kit, stay: true }],
      actions: [act({ do: 'grow', who: 'Kit', size: 2, word: 'grew' })],
    },
  ],
  directions: ['Scene 1:', 'a busy market.', '(The seller hands him the apple.)', 'Kit says:'].map(at),
  missing: ['a fruit stall'],
};
demo.directions.push(...texts.flatMap((t, i) => (t === 'Narrator:' ? [i + 1] : [])));
const edited = (i, patch) => ({ ...demo, scenes: demo.scenes.map((s, n) => (n === i ? { ...s, ...patch } : s)) });

const key = 'only-a-fixture';
const cfg = (provider) => ({ provider, model: 'example-model', key });
const answer = (payload) => ({
  openai: {
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text: payload }] }],
  },
  anthropic: { stop_reason: 'end_turn', content: [{ type: 'text', text: payload }] },
  gemini: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: payload }] } }] },
});
const answers = answer(JSON.stringify(demo));

test('a script splits into labels, sentences, quotes and directions without losing words', () => {
  assert.deepEqual(texts, [
    'Scene 1:',
    'a busy market.',
    'Narrator:',
    'Kit only wanted one apple.',
    'It cost $3.50, sadly.',
    '(The seller hands him the apple.)',
    'Kit says:',
    'Thanks! I love it.',
    'Narrator:',
    'Then he grew.',
  ]);
  for (const text of [source, 'He said "no" and left. Mr. Smith didn\'t... why?!', 'x'.repeat(900), 'a, '.repeat(300)]) {
    const s = splitScript(text);
    const letters = (v) => v.replace(/[^\p{L}\p{N}]/gu, '');
    assert.equal(letters(s.pieces.map((_, i) => pieceText(s, i + 1)).join('')), letters(text));
    assert.ok(s.pieces.every((p) => p.end - p.start <= 200));
  }
  const s = splitScript('He said "no" and left.');
  assert.equal(wording(s, [1, 2, 3]), 'He said "no" and left.');
  assert.equal(wording(s, [1, 2]), 'He said "no"');
});
test('the script is staged with its exact words, speakers and carried state', () => {
  const { episode, notes } = direct(demo, script);
  assert.deepEqual(checked(episode), episode);
  assert.deepEqual(
    episode.shots.map((s) => [s.speaker, s.caption]),
    [
      [undefined, 'Kit only wanted one apple. It cost $3.50, sadly.'],
      ['kit', 'Thanks! I love it.'],
      [undefined, 'Then he grew.'],
    ],
  );
  assert.deepEqual(notes, ['Not in the library yet: a fruit stall']);
  const compiled = compile(episode);
  const end = evaluate(compiled, episode.shots.reduce((n, s) => n + s.frames, 0) - 1);
  assert.equal(end.actors[0].held[0].id, 'apple');
  assert.equal(end.actors[0].scale, 2);
  assert.ok(compiled.shots.every((s) => s.wants <= s.shot.frames), 'actions have time to finish');
});
test('model mistakes are repaired or reported locally', () => {
  const lost = direct({ ...demo, scenes: demo.scenes.slice(0, 2) }, script);
  assert.ok(lost.notes.some((n) => n.includes('Then he grew.')));
  const shuffled = direct({ ...demo, scenes: [...demo.scenes].reverse() }, script);
  assert.deepEqual(
    shuffled.episode.shots.map((s) => s.caption),
    direct(demo, script).episode.shots.map((s) => s.caption),
  );
  const repeated = direct({ ...demo, scenes: [...demo.scenes, demo.scenes[2]] }, script);
  assert.equal(repeated.episode.shots.length, 3);
  const odd = direct(
    edited(1, {
      say: [...demo.scenes[1].say, 999],
      label: 'a very long label',
      focus: ['nobody'],
      actions: [
        act({ do: 'give', who: 'Kit', to: 'The Seller', object: 'apple' }),
        act({ do: 'wave', who: 'ghost' }),
        act({ do: 'wave', who: 'Kit', word: 'absent' }),
      ],
    }),
    script,
  );
  assert.equal(odd.episode.shots[1].label.length, 12);
  assert.deepEqual(odd.episode.shots[1].events.map((e) => [e.do, e.at]), [['face', 0], ['act', 0]]);
  assert.ok(odd.notes.some((n) => n.startsWith('2 impossible')));
  assert.throws(() => direct({ ...demo, scenes: [] }, script), /no scenes/);
  assert.throws(() => direct({ ...demo, file: 'a.js' }, script));
});
test('an edited line keeps its actions playable', () => {
  const { episode } = direct(demo, script);
  episode.shots[2].caption = 'Something else.';
  const { project, dropped } = repair(episode);
  assert.equal(dropped, 1);
  assert.equal(project.shots[2].events[0].at, 0);
  assert.deepEqual(checked(project), project);
});
test('scenes last as long as their narration and actions', async () => {
  const { episode } = direct(demo, script);
  const say = (seconds) => async (text) => ({
    pcm: new Float32Array(24000 * seconds).fill(0.1),
    words: text.split(' ').map((w, i, all) => ({ w, s: (i * seconds) / all.length, e: ((i + 1) * seconds) / all.length })),
  });
  const project = { ...episode, audio: { narrator: 'af_heart', effects: true } };
  const { episode: long } = await prepareAudio(project, undefined, say(6));
  assert.deepEqual(long.shots.slice(0, 2).map((s) => s.frames), [186, 186]);
  const { episode: again } = await prepareAudio(long, undefined, say(6));
  assert.deepEqual(again.shots.map((s) => s.frames), long.shots.map((s) => s.frames));
  const { episode: short } = await prepareAudio(project, undefined, say(1));
  assert.ok(short.shots[0].frames > 60, 'waits for the walk and hand-over');
  await assert.rejects(prepareAudio(project, undefined, say(60)), /limit is 120s/);
});
const hosts = {
  openai: 'api.openai.com',
  anthropic: 'api.anthropic.com',
  gemini: 'generativelanguage.googleapis.com',
};
for (const provider of Object.keys(answers))
  test(provider + ' mock request and response', async () => {
    const r = await generate(cfg(provider), source, async (url, args) => {
      assert.equal(new URL(url).hostname, hosts[provider]);
      assert.ok(!url.includes(key) && !args.body.includes(key));
      assert.ok(args.body.includes('[4] Kit only wanted one apple.'));
      assert.ok(!/anyOf|oneOf|"null"/.test(args.body), 'schema stays portable');
      assert.equal(args.redirect, 'error');
      return { ok: true, json: async () => answers[provider] };
    });
    assert.deepEqual(r, direct(demo, script));
  });
test('refusals, incomplete and oversized requests produce no plan', async () => {
  assert.throws(() => readPlan('openai', { status: 'incomplete' }));
  assert.throws(() => readPlan('anthropic', { stop_reason: 'refusal' }));
  assert.throws(() => readPlan('gemini', { candidates: [{ finishReason: 'SAFETY' }] }));
  assert.throws(() => requestFor(cfg('other'), 'test'));
  const r = await generate(cfg('openai'), 'x'.repeat(12001), () => assert.fail('must not send'));
  assert.match(r.error, /12,000/);
});
test('a signed-in assistant stages the script without a key', async () => {
  const seen = {};
  const exec = (tool) => async (path, args, input) => {
    seen[tool] = { args, input };
    if (tool === 'claude') return { code: 0, out: JSON.stringify({ structured_output: demo }), err: '' };
    writeFileSync(args[args.indexOf('-o') + 1], JSON.stringify(demo));
    return { code: 0, out: '', err: '' };
  };
  for (const tool of ['claude', 'codex']) {
    const r = await generate({ provider: tool }, source, () => assert.fail('no web request'), (t, q) =>
      ask(t, q, exec(t), async () => '/bin/' + t),
    );
    assert.deepEqual(r, direct(demo, script));
    assert.ok(seen[tool].input.includes('[4] Kit only wanted one apple.'));
    assert.ok(!seen[tool].args.some((a) => a.includes('Kit only wanted')), 'the script stays off the command line');
  }
  assert.equal(seen.claude.args[seen.claude.args.indexOf('--tools') + 1], '');
  assert.equal(seen.codex.args[seen.codex.args.indexOf('--sandbox') + 1], 'read-only');
});
test('assistant problems are explained and stray keys are not passed on', async () => {
  const fail = async (err, path = '/bin/claude') =>
    (await generate({ provider: 'claude' }, source, fetch, (t, q) =>
      ask(t, q, async () => ({ code: 1, out: '', err }), async () => path),
    )).error;
  assert.match(await fail('Not logged in · Please run /login'), /signed out/);
  assert.match(await fail('usage limit reached'), /usage limit/);
  assert.match(await fail('', null), /not installed/);
  assert.deepEqual(cleanEnv({ PATH: 'p', ANTHROPIC_API_KEY: 'x', OPENAI_API_KEY: 'x', CLAUDECODE: '1', CODEX_HOME: 'h' }), {
    PATH: 'p',
    CODEX_HOME: 'h',
  });
});
test('a rate limit triggers one call and returns no credentials', async () => {
  let calls = 0;
  const answer = await generate(cfg('openai'), 'test', async () => {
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
  actors,
  duration,
  actions,
  splitFrames,
  locations,
} from '../src/timeline.ts';
import { pose } from '../src/animation/Movement.ts';
import { film, long } from './fixtures.mjs';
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
test('the two-minute sample covers every frame, actor, action, scene and camera', () => {
  const film = checked(long);
  assert.equal(duration(film), 3600);
  const sets = { actor: new Set(), action: new Set(), scene: new Set(), camera: new Set() };
  for (let frame = 0; frame < 3600; frame++) {
    const { index, shot } = locate(film.shots, frame);
    assert.equal(index, Math.floor(frame / 90));
    for (const key of Object.keys(sets)) sets[key].add(shot[key]);
  }
  assert.equal(sets.actor.size, actors.length);
  assert.equal(sets.scene.size, locations.length);
  assert.equal(sets.action.size, Math.min(actions.length, film.shots.length));
  assert.equal(sets.camera.size, 5);
});
