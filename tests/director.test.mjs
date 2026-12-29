import test from 'node:test';
import assert from 'node:assert/strict';
import { direct, director, everything, readScript } from '../src/ai/director.mjs';
import { area as actionArea, fromActing } from '../src/ai/manifest/actions.mjs';
import { fromLibrary } from '../src/ai/manifest/models.mjs';
import { area as placeArea, withLandmarks } from '../src/ai/manifest/places.mjs';
import { builtIn, findItem, openLibrary } from '../src/library/registry.ts';
import { generate, requestFor, readPlan } from '../src/ai/providers.mjs';
import { ask, cleanEnv } from '../src/ai/assistants.mjs';
import { writeFileSync } from 'node:fs';
import { MAX_SHOTS } from '../src/timeline.ts';
import { estimate } from '../src/ai/manifest/shots.mjs';
import { splitScript, pieceText, wording } from '../src/ai/script.mjs';
import { prepareAudio, utterances } from '../src/audio/score.mjs';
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
const act = (patch) => ({ who: '', to: '', with: '', at: [], on: '', ...patch });
const kit = { id: 'Kit', spot: '', at: [-2.5, 0, 90] };
const seller = { id: 'The Seller', spot: '', at: [1.5, 0, -90] };
const cut = (on, camera, ...focus) => ({ on, camera, focus });
const base = {
  speaker: '',
  place: 'square',
  mood: 'sunny',
  cast: [kit, seller],
  shots: [cut('', 'wide')],
  actions: [],
  keywords: [],
  graphics: [],
};
const part = { shape: 'sphere', color: '#e23b34', size: [0.4, 0.4, 0.4], at: [0, 0, 0] };
const custom = { prop: 'custom', text: '', screen: 'none', worn: false };
const demo = {
  title: 'The apple',
  characters: [
    { id: 'Kit', model: 'kit', color: 'original' },
    { id: 'The Seller', model: 'milo', color: 'fern' },
  ],
  objects: [{ id: 'apple', ...custom, where: 'The Seller', place: 'square', at: [], parts: [part] }],
  scenes: [
    {
      ...base,
      say: [at('Kit only wanted one apple.'), at('It cost $3.50, sadly.')],
      actions: [
        act({ do: 'walk_to', who: 'Kit', to: 'The Seller' }),
        act({ do: 'give', who: 'The Seller', to: 'Kit', with: 'apple', on: '+' }),
      ],
    },
    { ...base, say: [at('Thanks! I love it.')], speaker: 'Kit', cast: [{ ...kit, spot: 'stay', at: [] }] },
    {
      ...base,
      say: [at('Then he grew.')],
      cast: [{ ...kit, spot: 'stay', at: [] }],
      actions: [act({ do: 'grow', who: 'Kit', at: [2], on: 'grew' })],
    },
  ],
  directions: ['Scene 1:', 'a busy market.', '(The seller hands him the apple.)', 'Kit says:'].map(at),
  missing: ['a fruit stall'],
  // Asked for only while something can build new places.
  ...(everything.newPlaces ? { newPlaces: [] } : {}),
};
demo.directions.push(...texts.flatMap((t, i) => (t === 'Narrator:' ? [i + 1] : [])));
// The spoken lines, whatever number of shots each is cut into.
const sentences = ({ shots }) =>
  shots.reduce((all, s) => {
    if (s.continues) all.at(-1)[1] = (all.at(-1)[1] + ' ' + s.caption).trim();
    else if (s.caption) all.push([s.speaker, s.caption]);
    return all;
  }, []);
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
  assert.deepEqual(sentences(episode), [
      [undefined, 'Kit only wanted one apple. It cost $3.50, sadly.'],
      ['kit', 'Thanks! I love it.'],
      [undefined, 'Then he grew.'],
  ]);
  assert.deepEqual(notes, ['Not in the library yet: a fruit stall']);
  const compiled = compile(episode, estimate(episode));
  const end = evaluate(compiled, episode.shots.reduce((n, s) => n + s.frames, 0) - 1);
  assert.equal(end.actors[0].held[0].id, 'apple');
  assert.equal(end.actors[0].scale, 2);
  assert.ok(compiled.shots.every((s) => s.wants <= s.shot.frames), 'actions have time to finish');
  assert.ok(episode.shots.every((s) => s.mood === 'sunny'));
});
test('model mistakes are repaired or reported locally', () => {
  // The script marks this line as narration, so it is spoken although the plan forgot it.
  const lost = direct({ ...demo, scenes: demo.scenes.slice(0, 2) }, script);
  assert.deepEqual(sentences(lost.episode), sentences(direct(demo, script).episode));
  const shuffled = direct({ ...demo, scenes: [...demo.scenes].reverse() }, script);
  assert.deepEqual(sentences(shuffled.episode), sentences(direct(demo, script).episode));
  const repeated = direct({ ...demo, scenes: [...demo.scenes, demo.scenes[2]] }, script);
  assert.equal(sentences(repeated.episode).length, 3);
  const odd = direct(
    edited(1, {
      say: [...demo.scenes[1].say, 999],
      graphics: [{ kind: 'label', text: 'a very long label', detail: '', on: '' }],
      shots: [cut('', 'insert', 'nobody')],
      actions: [
        act({ do: 'give', who: 'Kit', to: 'The Seller', with: 'apple' }),
        act({ do: 'wave', who: 'ghost' }),
        act({ do: 'wave', who: 'Kit', on: 'absent' }),
      ],
    }),
    script,
  );
  const spoken = odd.episode.shots.find((s) => s.speaker === 'kit');
  assert.equal(spoken.label.length, 12);
  assert.deepEqual(spoken.events.map((e) => [e.do, e.at]), [['act', 0]]);
  assert.ok(odd.notes.some((n) => n.startsWith('2 impossible')));
  assert.throws(() => direct({ ...demo, scenes: [] }, script), /no scenes/);
  assert.throws(() => direct({ ...demo, file: 'a.js' }, script));
});
test('an edited line keeps its actions playable', () => {
  const { episode } = direct(demo, script);
  const last = episode.shots.findIndex((s) => s.caption.includes('grew'));
  episode.shots[last].caption = 'Something else.';
  const { project, dropped } = repair(episode);
  assert.equal(dropped, 1);
  assert.equal(project.shots[last].events[0].at, 0);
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
  // One recording per sentence, however many shots it is cut into.
  const lasts = ({ shots }) =>
    shots.reduce((all, s) => {
      if (s.continues) all.push(all.pop() + s.frames);
      else all.push(s.frames);
      return all;
    }, []);
  assert.deepEqual(lasts(long).slice(0, 2), [186, 186]);
  const { episode: again } = await prepareAudio(long, undefined, say(6));
  assert.deepEqual(again.shots.map((s) => s.frames), long.shots.map((s) => s.frames));
  const { episode: short } = await prepareAudio(project, undefined, say(1));
  assert.ok(lasts(short)[0] > 60, 'waits for the walk and hand-over');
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
  assert.throws(() => checked({ ...film, shots: Array(MAX_SHOTS + 1).fill({ ...film.shots[0], frames: 15 }) }));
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
  assert.equal(sets.action.size, 10);
  assert.equal(sets.camera.size, 5);
});
test('other lists plug in without changing the director', () => {
  const paper = { shape: 'box', size: [0.5, 0.4, 0.02], color: '#ffffff', at: [0, 0, 0] };
  const { plan, instructions, direct } = director({
    newPlaces: null,
    models: [{ id: 'dino', about: 'the lead' }, { id: 'kit', about: 'a friend' }],
    props: [{ id: 'note', about: 'a paper note', parts: [paper] }],
    places: [{ id: 'park_bench', about: 'a town', spots: [{ id: 'bench_left', pose: 'sit' }] }],
    expressions: [{ id: 'surprised' }],
  });
  assert.match(instructions(), /note \(a paper note\)/);
  assert.match(instructions(), /park_bench \(a town; spots bench_left\*\)/);
  assert.ok(!instructions().includes('luna'));
  const { newPlaces, ...plain } = demo; // not asked for while nothing can build one
  const item = { id: 'letter', prop: 'note', text: 'Hi', where: 'shelf', place: 'park_bench', worn: false, at: [], parts: [] };
  const raw = {
    ...plain,
    characters: [{ id: 'Kit', model: 'kit', color: 'original' }],
    objects: [item, { ...item, id: 'shelf', prop: 'custom', text: '', where: '', at: [1, -2], parts: [{ ...part, size: [3, 1, 1], shape: 'box' }] }],
    scenes: [{ ...base, say: [at('Then he grew.')], place: 'park_bench', cast: [{ id: 'Kit', spot: 'bench_left', at: [] }], actions: [act({ do: 'look_surprised', who: 'Kit' })] }],
  };
  assert.equal(plan.parse(raw).objects.length, 2);
  const { episode } = direct(raw, script);
  assert.deepEqual(episode.shots[0].characters[0], { id: 'kit', at: 'bench_left' });
  assert.deepEqual(episode.objects.find((o) => o.id === 'letter').at, [1, 1, -2], 'stands on the shelf');
  assert.deepEqual(['prop', 'text'].map((k) => episode.objects.find((o) => o.id === 'letter')[k]), ['note', 'Hi']);
  assert.throws(() => plan.parse({ ...raw, characters: [{ id: 'x', model: 'luna', color: 'original' }] }));
});
test('a sentence is cut on its words, recorded once, and shows one thing at a time', () => {
  const cup = { ...demo.objects[0], id: 'huge cup', where: 'Kit', parts: [{ ...part, size: [2, 3, 2] }] };
  const raw = {
    ...demo,
    objects: [demo.objects[0], cup],
    scenes: [
      {
        ...demo.scenes[0],
        shots: [cut('', 'wide'), cut('wanted', 'push', 'Kit'), cut('apple', 'insert', 'apple'), cut('sadly', 'reaction', 'Kit')],
        keywords: [{ word: 'apple', tone: 'object' }],
        graphics: ['Ow', 'Oh'].map((text) => ({ kind: 'sound-word', text, detail: '', on: 'cost' })),
      },
      ...demo.scenes.slice(1),
      { ...base, say: [], graphics: [{ kind: 'end-card', text: 'Buy it?', detail: 'Yes|No', on: '' }] },
    ],
  };
  const { episode } = direct(raw, script);
  const first = episode.shots.slice(0, episode.shots.findIndex((s, i) => i && !s.continues));
  assert.ok(first.length >= 3);
  assert.ok(first.slice(0, -1).every((s) => s.caption), 'an empty caption would break the sentence');
  assert.equal(utterances(episode)[0].length, first.filter((s) => s.caption).length);
  const apple = first.find((s) => s.camera.type === 'insert');
  assert.ok(apple.caption.includes('apple') && apple.camera.target.includes('apple'));
  assert.deepEqual(apple.keywords, [{ word: 'apple', tone: 'object' }]);
  assert.ok(episode.shots.every((s) => (s.graphics ?? []).length <= 1), 'graphics never crowd');
  const card = episode.shots.at(-1);
  assert.deepEqual([card.caption, card.graphics[0].kind], ['', 'end-card']);
  const size = episode.objects.find((o) => o.id === 'huge-cup').parts[0].size;
  assert.ok(Math.max(...size) <= 0.8, 'fits a hand: ' + size);
  // Receiving the apple puts the cup down first.
  const compiled = compile(episode, estimate(episode));
  let start = 0;
  episode.shots.forEach((s) => {
    for (const a of evaluate(compiled, start + s.frames - 1).actors) assert.ok(a.held.length < 2);
    start += s.frames;
  });
});
test('too many cuts are thinned out instead of refused', () => {
  const long = splitScript(Array.from({ length: 30 }, (_, i) => `Number ${i} was a rather long and winding little sentence.`).join('\n'));
  const scenes = long.pieces.map((_, i) => ({ ...base, say: [i + 1] }));
  const { episode, notes } = direct({ ...demo, scenes, directions: [], missing: [] }, long);
  assert.ok(episode.shots.length <= MAX_SHOTS && episode.shots.length > 50);
  assert.deepEqual(notes, []);
  assert.equal(sentences(episode).map((s) => s[1]).join(' '), long.text.replace(/\n/g, ' '));
});
test('saved models and an acting library are offered as data', () => {
  const library = openLibrary([{ ...builtIn.find((i) => i.id === 'ruby'), id: 'zara', name: 'Zara' }]);
  const acting = {
    walk: { about: 'walks' },
    nod: { about: 'nods yes' },
    sit: { about: 'sits down', seat: true },
    hug: { about: 'hugs someone', target: 'partner' },
  };
  const offer = { ...fromLibrary(library), gestures: fromActing(acting), paces: ['run'] };
  const { plan, instructions, direct } = director(offer);
  assert.match(instructions(), /zara \(Teenage girl/);
  assert.match(instructions(), /nod \(nods yes\), sit\* \(sits down\), hug\*\* \(hugs someone\)/);
  assert.ok(!plan.shape.scenes.element.shape.actions.element.shape.do.options.includes('walk'));
  const raw = { ...demo, characters: [{ id: 'Kit', model: 'zara', color: 'original' }, demo.characters[1]] };
  const { episode } = direct(raw, script);
  assert.deepEqual(episode.library.map((i) => i.id), ['zara'], 'the project carries what it needs');
  assert.equal(direct(demo, script).episode.library, undefined);
  // Aimed gestures and paces become event fields the scene format will accept later.
  const events = (list) =>
    actionArea.events({ place: 'square', actions: list.map(act) }, {
      offer: { ...everything, ...offer }, names: { get: (id) => ({ Kit: 'kit', Bea: 'bea' })[id] }, person: (id) => ({ Kit: 'kit', Bea: 'bea' })[id],
      words: ['One'], starts: [0], objects: [],
    });
  const { shots, lost } = events([{ do: 'hug', who: 'Kit', to: 'Bea' }, { do: 'run_to', who: 'Kit', to: 'Bea' }, { do: 'nod', who: 'Kit', to: 'Bea' }, { do: 'nod', who: 'ghost' }]);
  assert.deepEqual(shots[0].map(({ id, at, ...e }) => e), [
    { do: 'act', who: 'kit', action: 'hug', target: 'bea' },
    { do: 'move', who: 'kit', to: 'bea', pace: 'run' },
    { do: 'act', who: 'kit', action: 'nod' },
  ]);
  assert.equal(lost, 1);
});
test('built places bring spots and surfaces, seats seat people, and new places can be requested', () => {
  const prompt = director().instructions();
  assert.match(prompt, /cafe \([^)]*spots customer_left [^)]*seat_1\.\.8\*; surfaces counter table_1\.\.4\)/);
  assert.match(prompt, /kind bedroom, living_room/);
  const request = { id: 'Old Library!', kind: 'library', size: 'large', style: 'cozy', contents: ['clock', 'clock'] };
  const raw = {
    ...demo,
    newPlaces: [request, { ...request, id: 'unused' }],
    objects: [{ ...demo.objects[0], where: 'counter', place: 'cafe' }],
    scenes: [
      { ...base, place: 'cafe', say: [1, 2, 3, 4, 5].map((n) => at(texts[n - 1])).filter((n) => [4, 5].includes(n)), cast: [{ id: 'Kit', spot: 'seat_1', at: [] }] },
      { ...base, place: 'Old Library!', say: [at('Thanks! I love it.')], speaker: 'Kit', cast: [{ id: 'Kit', spot: '', at: [0, 0, 0] }] },
      { ...base, place: 'nowhere', say: [at('Then he grew.')], cast: [{ id: 'Kit', spot: '', at: [0, 0, 0] }] },
    ],
  };
  const { episode, notes } = direct(raw, script);
  assert.deepEqual(checked(episode), episode);
  assert.deepEqual(episode.places.map((p) => [p.id, p.request.kind, p.request.contents]), [['old_library', 'library', ['clock']]]);
  assert.ok(episode.shots.some((s) => s.location === 'old_library'));
  assert.ok(notes.some((n) => n.includes('nowhere')));
  assert.ok(episode.objects[0].at[1] > 1, 'the apple stands on the counter');
  const [kit] = evaluate(compile(episode), 0).actors;
  assert.ok(kit.m.hip[1] < -0.05 && kit.position[1] === 0, 'seated with feet on the floor');
});
test('a gesture that needs something in the hand gets it', () => {
  const raw = { ...demo, objects: [], scenes: [{ ...base, say: [at('Then he grew.')], cast: [kit, seller], actions: [act({ do: 'wave', who: 'Kit' })] }] };
  const { episode } = direct(raw, script);
  const given = actionArea.supply(episode, everything, { wave: 'cup' });
  assert.equal(given.objects[0].prop, 'cup');
  const compiled = compile(checked(given), estimate(given));
  assert.deepEqual(evaluate(compiled, 20).actors[0].held.map((o) => o.id), [given.objects[0].id]);
  assert.ok(Math.abs(evaluate(compiled, 20).actors[0].facing - Math.PI / 2) < 1e-6, 'without turning around');
  assert.equal(actionArea.supply(given, everything, { wave: 'cup' }), given, 'and only once');
});

const prose = splitScript('One is here. Two is here. Three is here. Four is here.');
const plainPlan = (scenes, more = {}) => ({ ...demo, objects: [], characters: demo.characters.slice(0, 1), scenes, directions: [], missing: [], ...more });
const spokenIn = (episode) => episode.shots.map((s) => s.caption).filter(Boolean).join(' ');
test('nothing the user wrote disappears without a word', () => {
  // Plain prose filed as a direction is reported.
  const filed = direct(plainPlan([{ ...base, cast: [kit], say: [1, 2] }], { directions: [3, 4] }), prose);
  assert.deepEqual(filed.notes, ['Not spoken: “Three is here.”', 'Not spoken: “Four is here.”']);
  // In a marked script, narration and speech are always spoken by the right voice.
  const text = `Scene 1: A quiet street.
Narrator: He waited (for hours). Then it rained.
A cat walks by.
Kit whispers: "Come back." He sighs.
KIT: I miss her.
[Fade out]
Narrator: The end.`;
  const marked = splitScript(text);
  const { episode, notes } = direct(
    plainPlan([{ ...base, cast: [kit], say: [marked.pieces.findIndex((_, i) => pieceText(marked, i + 1) === 'He waited') + 1] }], {
      directions: marked.pieces.map((_, i) => i + 1),
    }),
    marked,
  );
  assert.deepEqual(sentences(episode), [
    [undefined, 'He waited Then it rained.'],
    ['kit', 'Come back. I miss her.'],
    [undefined, 'The end.'],
  ]);
  assert.deepEqual(notes, ['Not spoken, taken as directions: “A cat walks by.” “He sighs.”']);
});
test('lines are spoken in the order of the script, whatever the plan says', () => {
  const crossed = [
    { ...base, cast: [kit], say: [1, 3], shots: [cut('', 'wide'), cut('Three', 'close', 'Kit')], actions: [act({ do: 'wave', who: 'Kit', on: 'Three' })] },
    { ...base, cast: [kit], say: [4, 2] },
  ];
  const { episode, notes } = direct(plainPlan(crossed), prose);
  assert.equal(spokenIn(episode), 'One is here. Two is here. Three is here. Four is here.');
  assert.deepEqual(notes, []);
  const waving = episode.shots.find((s) => s.events.some((e) => e.action === 'wave'));
  assert.ok(waving.caption.includes('Three'), 'its action moved with the line');
});
test('hopeless scripts are refused before the AI is asked', async () => {
  const ask = (text) => generate({ provider: 'claude' }, text, fetch, () => assert.fail('must not ask'));
  const long = 'I walked down the old road and saw a man with a red hat. '.repeat(60);
  assert.match((await ask(long)).error, /takes about \d+ seconds to read.*120 seconds.*Cut about \d+ words/);
  assert.match((await ask('彼は言った。猫がいる！とても長い文章です。'.repeat(14))).error, /English/);
  assert.match((await ask('猫'.repeat(300))).error, /English/);
  assert.match((await ask('x'.repeat(300))).error, /no spaces/);
  assert.match((await ask('   ')).error, /Write the script/);
  // Directions do not count toward the length.
  const directed = 'He walks on and on down the road.\n'.repeat(60) + 'Narrator: Hello.';
  assert.equal(readScript(directed).error, undefined);
});
test('a runaway plan is staged quickly', () => {
  const shots = Array.from({ length: 600 }, () => cut('is', 'wide'));
  const actions = Array.from({ length: 5000 }, () => act({ do: 'jump', who: 'Kit', on: 'is' }));
  const start = performance.now();
  direct(plainPlan([{ ...base, cast: [kit], say: [1, 2, 3, 4], shots, actions }]), prose);
  assert.ok(performance.now() - start < 3000);
});
test('scenes without words are short, unless there is something to read', () => {
  const page = { id: 'page', ...custom, prop: 'note', text: 'Meet me at the old bridge at noon', where: '', place: 'square', at: [0, 0, 0], parts: [] };
  const silent = (shots) => ({ ...base, cast: [kit], say: [], shots });
  const { episode } = direct({ ...demo, objects: [...demo.objects, page], scenes: [...demo.scenes, silent([cut('', 'close', 'Kit')]), silent([cut('', 'insert', 'page')])] }, script);
  const [quiet, reading] = episode.shots.slice(-2).map((s) => s.frames);
  assert.ok(quiet <= 45, 'a quiet look lasts ' + quiet);
  assert.ok(reading >= 70, 'a note stays up for ' + reading);
});
test('someone on a video call is on the screen, not in the room as well', () => {
  const call = { id: 'call', ...custom, prop: 'laptop', screen: 'class', text: 'Kit | The Seller (muted)', where: '', place: 'square', at: [0, 0, 0], parts: [] };
  const last = (shots) =>
    direct({ ...demo, objects: [...demo.objects, call], scenes: [...demo.scenes.slice(0, -1), { ...demo.scenes.at(-1), speaker: 'Kit', cast: [kit, seller], actions: [], shots }] }, script).episode.shots.at(-1);
  const online = last([cut('', 'insert', 'call'), cut('', 'close', 'The Seller')]);
  assert.deepEqual(online.characters.map((c) => c.id), ['the-seller']);
  assert.equal(online.speaker, undefined);
});
test('whoever talks is seen, and a pan is not followed by the same screen again', () => {
  const page = { id: 'page', ...custom, prop: 'monitor', screen: 'title', text: 'Big news', where: '', place: 'square', at: [2, 0, 0], parts: [] };
  const talk = { ...demo.scenes.at(-1), speaker: 'Kit', cast: [kit, seller], actions: [], shots: [cut('', 'wide', 'The Seller')] };
  const pan = { ...base, cast: [kit], say: [], shots: [cut('', 'pan', 'Kit', 'page')] };
  const { episode } = direct({ ...demo, objects: [...demo.objects, page], scenes: [...demo.scenes.slice(0, -1), talk, pan, { ...pan, shots: [cut('', 'insert', 'page')] }] }, script);
  assert.equal(episode.shots.filter((s) => s.camera.type === 'insert' && [s.camera.target].flat()[0] === 'page').length, 0);
  const said = episode.shots.filter((s) => s.speaker === 'kit');
  assert.ok(said.some((s) => [s.camera.target].flat().includes('kit')));
});
test('everything that comes with a place is in the library', () => {
  for (const place of ['sunspire_market', 'laurel_drive', 'coin_laundry', 'harbor_platform', 'nova_arcade']) {
    const { objects } = withLandmarks({ cast: [], objects: [], shots: [{ location: place, camera: { type: 'medium' } }] });
    assert.ok(objects.length);
    for (const o of objects) assert.ok(findItem(builtIn, o.prop, 'prop'), o.prop);
  }
});
test('a machine the plan brings is the one standing in its place', () => {
  const crane = { id: 'crane', prop: 'prize_crane', location: 'nova_arcade', at: [1, 0, -1.8] };
  const { objects } = withLandmarks({ cast: [], objects: [crane], shots: [{ location: 'nova_arcade', camera: { type: 'medium' } }] });
  assert.deepEqual(objects.filter((o) => o.prop === 'prize_crane').map((o) => [o.id, o.at]), [['crane', [0, 0, -3.66]]]);
});
test('the castle and the mansion stand in their places, and are not offered as props', () => {
  const { episode } = direct({ ...demo, scenes: demo.scenes.map((s) => ({ ...s, place: 'sunspire_market' })), objects: [] }, script);
  assert.deepEqual(episode.objects.filter((o) => o.prop === 'sunspire_keep').map((o) => o.location), ['sunspire_market']);
  assert.equal(withLandmarks({ cast: [], objects: [], shots: [{ location: 'cafe' }] }).objects.length, 0);
  const wide = { location: 'laurel_drive', camera: { type: 'wide' } };
  assert.deepEqual(withLandmarks({ cast: [], objects: [], shots: [wide, wide] }).shots.map((s) => s.camera.target), [['mansion'], undefined]);
  assert.ok(!everything.props.some((p) => ['sunspire_keep', 'laurel_estate', 'crawl_scout', 'iced_octagon', 'face_sophie'].includes(p.id)));
  assert.ok(everything.models.some((m) => m.id === 'sol_knight') && everything.places.some((p) => p.id === 'manor_dining'));
});
test('people at a table get chairs, their laptop is in reach, and nothing is in hand too early', () => {
  const at = (id, x) => ({ id, spot: '', at: [x, 0, x < 0 ? 90 : -90] });
  const thing = (id, prop, patch) => ({ id, ...custom, prop, screen: 'none', text: '', where: '', place: 'school_cafeteria', at: [0, 0, 0], parts: [], ...patch });
  const objects = [
    thing('board', 'table'),
    thing('machine', 'laptop', { at: [-6, 0] }),
    thing('present', 'gift', { place: 'manor_dining', where: 'Kit', at: [] }),
  ];
  const n = demo.scenes.length;
  const scenes = demo.scenes.map((s, i) => ({
    ...s, place: i === n - 1 ? 'manor_dining' : 'school_cafeteria', cast: [at('Kit', -1), at('The Seller', 1)], speaker: '',
    actions: i ? [] : [act({ do: 'sit', who: 'Kit' }), act({ do: 'sit', who: 'The Seller' }), act({ do: 'type', who: 'Kit', to: 'machine' })],
    shots: [cut('', 'wide')],
  }));
  const run = (text) => direct({ ...demo, objects, scenes }, splitScript(text)).episode;
  const episode = run(source);
  const chairs = episode.objects.filter((o) => o.prop === 'chair');
  assert.equal(chairs.length, 2);
  assert.ok(chairs[0].at[0] < -1.1 && chairs[1].at[0] > 1.1, 'one on each side');
  assert.deepEqual(chairs.map((c) => c.facing), [90, -90]);
  assert.ok(Math.hypot(...episode.objects.find((o) => o.id === 'machine').at.filter((_, i) => i !== 1)) < 1.3, 'on their table');
  const scene = compile(episode);
  const held = (i) => evaluate(scene, episode.shots.slice(0, i).reduce((t, s) => t + s.frames, 0) + 5).actors.find((a) => a.id === 'kit').held.map((o) => o.id);
  assert.deepEqual(held(0), []);
  assert.deepEqual(held(episode.shots.findIndex((s) => s.location === 'manor_dining')), ['present']);
  // The script has the last word.
  assert.equal(run(source.replace('a busy market', 'they sit on the floor')).objects.filter((o) => o.prop === 'chair').length, 0);
});
test('what someone holds does not come and go between the cuts of a scene', () => {
  const phone = { id: 'mobile', ...custom, prop: 'phone', screen: 'none', text: '', where: 'Kit', place: 'school_cafeteria', at: [], parts: [] };
  const stand = [{ id: 'Kit', spot: '', at: [0, 0] }];
  const scene1 = (say, place, shots, actions = []) => ({ ...base, place, cast: stand, say: say.map(at), shots, actions, speaker: '' });
  const scenes = [
    scene1(['Kit only wanted one apple.'], 'classroom', [cut('', 'wide'), cut('wanted', 'close', 'Kit')]),
    scene1(['It cost $3.50, sadly.', 'Thanks! I love it.'], 'principal_office', [cut('', 'wide'), cut('sadly', 'insert', 'mobile'), cut('Thanks', 'close', 'Kit')]),
    scene1(['Then he grew.'], 'classroom', [cut('', 'wide')], [act({ do: 'phone', who: 'Kit' })]),
  ];
  const { episode } = direct({ ...demo, objects: [phone], scenes }, script);
  const scene = compile(episode);
  let t = 0;
  const held = episode.shots.map((s) => [s.location, [evaluate(scene, (t += s.frames) - 3)].flatMap((e) => [...e.actors, ...e.hidden])[0].held.length]);
  const office = held.filter(([p]) => p === 'principal_office').map(([, c]) => c);
  assert.ok(office.length > 1 && office.every((c) => c === 1), 'in every cut of the scene that shows it');
  assert.equal(held[0][1], 0, 'not before');
  assert.equal(held.at(-1)[1], 1, 'back when it is used again');
});

test('a voice on the phone does not stand in the room', () => {
  const scenes = (cast) => [
    { ...base, say: [at('Kit only wanted one apple.'), at('It cost $3.50, sadly.')], cast: [kit], actions: [act({ do: 'phone', who: 'Kit' })] },
    { ...base, say: [at('Thanks! I love it.')], speaker: 'The Seller', cast },
    { ...base, say: [at('Then he grew.')], cast: [kit] },
  ];
  const people = (cast) => direct({ ...demo, objects: [], scenes: scenes(cast) }, script).episode.shots.flatMap((s) => s.characters.map((c) => c.id));
  assert.ok(!people([kit]).includes('the-seller'));
  assert.ok(people([kit, seller]).includes('the-seller'), 'unless the plan puts them there');
});

test('signs carry their words, and nothing lies around because it was not placed', () => {
  const thing = (id, patch) => ({ id, ...custom, where: '', place: 'square', at: [], parts: [], ...patch });
  const board = [{ shape: 'box', color: '#8a5a33', size: [1.1, 0.08, 0.2], at: [0, 0, 0] }, { shape: 'box', color: '#ffe066', size: [1.1, 0.5, 0.06], at: [0, 0.08, 0] }];
  const objects = [
    thing('stand', { text: 'LEMONADE $1', at: [2, 0], parts: board }),
    thing('mobile', { prop: 'phone' }),
    thing('extra', { prop: 'money' }),
  ];
  const scenes = demo.scenes.map((s, i) => ({ ...s, cast: [kit, seller], actions: i ? [] : [act({ do: 'take', who: 'Kit', with: 'mobile' }), act({ do: 'phone', who: 'Kit', on: '+' })] }));
  const { episode } = direct({ ...demo, objects, scenes }, script);
  const find = (id) => episode.objects.find((o) => o.id === id);
  assert.deepEqual(find('stand').parts.map((p) => p.text), [undefined, 'LEMONADE $1']);
  assert.equal(find('mobile').holder, 'kit');
  assert.ok(!episode.shots.some((s) => s.events.some((e) => e.do === 'take')), 'nobody bends down for it');
  assert.ok(episode.shots.some((s) => s.events.some((e) => e.action === 'phone')));
  assert.equal(find('extra'), undefined);
});
