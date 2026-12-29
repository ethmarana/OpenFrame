import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { director, instructions, plan, readScript } from '../src/ai/director.mjs';
import { presets } from '../src/ai/manifest/presets.mjs';
import { generate, requestFor } from '../src/ai/providers.mjs';
import { jolted, KICK, SNAP } from '../src/render/camera.ts';
import { layout } from '../src/render/captions/place.ts';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { checkScene } from '../src/scene/project.ts';

// A plan Claude made once for an excerpt of tests/samples/coffee.txt, so nothing here
// asks an AI.
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const source = read('reels/script.txt');
const { script } = readScript(source);
const saved = JSON.parse(read('reels/plan.json'));
const reels = director({}, 'reels');
const { episode } = reels.direct(saved, script);
const { shots } = episode;
const spoken = shots.map((s) => s.caption).filter(Boolean).join(' ');
const words = (text) => text.toLowerCase().replace(/[^a-z ]/g, '').split(/\s+/).filter(Boolean);
const frameOf = (line) => shots.slice(0, line).reduce((n, s) => n + s.frames, 0);

test('the reels preset is asked for by name and leaves the ordinary director alone', () => {
  assert.doesNotMatch(instructions(), /REELS|glide|sticker/);
  assert.match(reels.instructions(), /REELS STYLE/);
  assert.match(reels.instructions(), /glide/);
  assert.throws(() => plan.parse(saved), /reveal/);
  assert.throws(() => director({}, 'nope'), /preset/);
  const config = { provider: 'anthropic', key: 'only-a-fixture', model: 'example-model' };
  const [plain, styled] = [requestFor(config, source), requestFor({ ...config, preset: 'reels' }, source)];
  assert.doesNotMatch(JSON.stringify(plain.body), /reacts/);
  assert.match(JSON.stringify(styled.body.output_config), /reacts/);
  assert.equal(styled.body.preset, undefined);
});
test('a preset reaches the signed-in assistant, and an unknown one is explained', async () => {
  const consult = async (_, { system, schema }) => {
    assert.match(system, /REELS STYLE/);
    assert.match(JSON.stringify(schema), /reacts/);
    return JSON.stringify(saved);
  };
  assert.deepEqual((await generate({ provider: 'claude', preset: 'reels' }, source, fetch, consult)).episode, episode);
  assert.match((await generate({ provider: 'claude', preset: 'x' }, source, fetch, consult)).error, /preset/);
});
test('the preset keeps every word of the script in order', () => {
  assert.deepEqual(words(spoken), words('Dino ordered the same coffee every day for a year. Small coffee, please. And every day, the cup said Dave. So he did the only reasonable thing. He changed his name.'));
});
test('it opens on a readable character, and the place comes second', () => {
  assert.deepEqual(shots[0].camera, { type: 'push', target: ['dino'] });
  assert.ok(shots[0].frames >= 33);
  assert.equal(shots[1].camera.type, 'wide');
});
test('a reveal is shown on its word and then somebody reacts, on camera', () => {
  const at = shots.findIndex((s) => s.caption.endsWith('Dave.'));
  assert.deepEqual(shots[at].camera, { type: 'insert', target: ['dave-cup'] });
  assert.ok(shots[at].events.some((e) => e.effect === 'snap'));
  const after = shots[at + 1];
  assert.deepEqual([after.camera, after.caption], [{ type: 'reaction', target: ['dino'] }, '']);
  assert.ok(after.events.some((e) => e.target === 'dino' && e.expression === 'surprised'));
  assert.ok(after.events.some((e) => e.effect === 'kick'));
  // Nothing showed it up close before.
  assert.ok(!shots.slice(0, at).some((s) => s.camera.type === 'insert'));
});
test('the story never waits: no silence but short beats', () => {
  for (const s of shots.slice(0, -1)) if (!s.caption) assert.ok(s.frames <= 24, String(s.frames));
  assert.ok(shots.at(-1).frames <= 40);
});
test('a hand-over does not start with a walk across the room', () => {
  const given = compile(episode).shots.flatMap((s) => s.timed).find((t) => t.event.do === 'give');
  assert.ok(given.end - given.start < 30);
});
test('two shots in a row of one person differ in size or angle', () => {
  const near = [['push', 'close'], ['close', 'reaction'], ['wide', 'pull']].map(String);
  for (let i = 1; i < shots.length; i++) {
    const [a, b] = [shots[i - 1].camera, shots[i].camera];
    if (a.target === undefined || String(a.target) !== String(b.target)) continue;
    assert.ok(a.type !== b.type && !near.includes(String([a.type, b.type])) && !near.includes(String([b.type, a.type])), i + ': ' + a.type + ' ' + b.type);
  }
});
test('contrast keeps what the script asked for and changes only what looks alike', () => {
  const cut = (camera, ...focus) => ({ camera, focus, from: 0 });
  const given = [cut('push', 'a'), cut('close', 'a'), cut('fisheye', 'a'), cut('low', 'a')];
  const out = presets.reels.contrast(given, { people: ['a', 'b'] });
  assert.equal(out[1].camera, 'reaction');
  assert.deepEqual([out[0], out[2], out[3]], [given[0], given[2], given[3]]);
});
test('a kick flips sides and is over in seven frames, a snap zooms in and stays', () => {
  const view = { position: [0, 2, 8], target: [0, 2, 0], fov: 36 };
  const side = (kick) => jolted(view, { kick }).target[0];
  assert.ok(side(0) * side(1) < 0 && Math.abs(side(5)) < Math.abs(side(0)));
  assert.deepEqual(jolted(view, { kick: KICK }), view);
  assert.ok(jolted(view, { snap: SNAP }).fov < 28);
  assert.equal(jolted(view, { snap: 90 }).fov, jolted(view, { snap: SNAP }).fov);
  assert.deepEqual(jolted(view, {}), view);
});
const changed = (line, patch) => checkScene({ ...episode, shots: shots.map((s, i) => (i === line ? { ...s, ...patch } : s)) });
test('a glide travels in small steps, and is a cut where the way is too far', () => {
  const line = shots.findIndex((s) => s.frames >= 40);
  const path = (...target) => {
    const scene = compile(changed(line, { camera: { type: 'glide', target } }));
    const eyes = Array.from({ length: shots[line].frames }, (_, f) => evaluate(scene, frameOf(line) + f).camera.position);
    const far = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
    return { far: far(eyes[0], eyes.at(-1)), step: Math.max(...eyes.slice(1).map((e, k) => far(e, eyes[k]))) };
  };
  const near = path('mum', 'grandpa');
  assert.ok(near.far > 1.5 && near.step < near.far / 3, JSON.stringify(near));
  const long = path('dino', 'laptop');
  assert.ok(long.step > long.far * 0.8, JSON.stringify(long));
});
test('a whip swings out of one shot and into the next, and nowhere else', () => {
  const scene = compile(changed(7, { enter: 'whip' }));
  const at = frameOf(7);
  const amount = (f) => evaluate(scene, f).whip;
  assert.ok(amount(at) > 0.9 && amount(at - 1) > 0.9);
  assert.equal(amount(at + 6) + amount(at - 6), 0);
});
test('a sticker sits beside its own head and clear of the caption', () => {
  const heads = [{ id: 'a', left: 0.1, right: 0.35, top: 0.3, bottom: 0.44 }, { id: 'b', left: 0.6, right: 0.85, top: 0.3, bottom: 0.44 }];
  const { graphics, caption } = layout(heads, [{ kind: 'sticker', text: '!!!', detail: '', on: 'b', at: 0 }], '');
  const [box] = graphics;
  assert.ok((box.left + box.right) / 2 > 0.5);
  assert.ok(box.bottom < caption.top);
});
test('both comparison scenes still open, with the same words', () => {
  const [a, b] = ['baseline', 'improved'].map((n) => checkScene(JSON.parse(read('../episodes/reels-' + n + '.json'))));
  const said = (p) => words(p.shots.map((s) => s.caption).join(' '));
  assert.deepEqual(said(a), said(b));
  assert.deepEqual(a.cast, b.cast);
  assert.deepEqual(new Set(a.shots.map((s) => s.location + s.mood)), new Set(b.shots.map((s) => s.location + s.mood)));
});
