import test from 'node:test';
import assert from 'node:assert/strict';
import { direct, everything } from '../src/ai/director.mjs';
import { pieceText, splitScript } from '../src/ai/script.mjs';
import { builtIn } from '../src/library/registry.ts';
import { compile } from '../src/scene/compile.ts';
import { defectsOf } from '../src/scene/defects.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { checkAny } from '../src/scene/project.ts';
import { stageOf, placeOf } from '../src/places/registry.ts';
import { glowOf } from '../src/render/light/practicals.ts';
import { gridOf, linesOf, splitPrice } from '../src/props/screens.ts';

const film = (shots, objects = [], cast = [{ id: 'nan', model: 'granny' }, { id: 'sam', model: 'theo' }]) =>
  compile(checkAny({ version: 2, title: 'x', characterStyle: 'town', cast, objects, shots: shots.map((s) => ({ frames: 90, ...s })) }));
const on = (id, at = [0, 0, 0], facing = 0) => ({ id, at, facing });
const act = (who, action, more = {}) => ({ do: 'act', who, action, ...more });

test('whoever sits in a rocking chair rocks with it, and knits on from shot to shot', () => {
  const chair = { id: 'chair', prop: 'rocking-chair', at: [0, 0, -1], location: 'park' };
  const s = film(
    [
      { location: 'park', camera: { type: 'wide' }, characters: [on('nan')], events: [act('nan', 'sit', { target: 'chair' }), act('nan', 'knit', { at: 0.5 })] },
      { location: 'park', camera: { type: 'push', target: 'nan' }, characters: [{ id: 'nan' }] },
    ],
    [chair, { id: 'yarn', prop: 'knitting', holder: 'nan' }],
  );
  assert.deepEqual(s.issues, []);
  assert.deepEqual(defectsOf(s), []);
  const tips = Array.from({ length: 90 }, (_, k) => evaluate(s, 90 + k).objects.find((o) => o.id === 'chair').tip);
  assert.ok(Math.max(...tips) - Math.min(...tips) > 0.1, 'it moves');
  assert.ok(Math.max(...tips.slice(1).map((t, k) => Math.abs(t - tips[k]))) < 0.03, 'and never jumps');
  assert.ok(s.shots[1].actors.get('nan').acts.some((a) => a.action === 'knit'));
  const scarf = (f) => evaluate(s, f).actors[0].held[0].grown;
  assert.ok(scarf(170) > scarf(60), 'the scarf gets longer');
});

test('the new props stand where they are put without a defect', () => {
  const place = ['sports-car', 'fuel-pump', 'cash-stacks', 'trading-desk', 'tv', 'rocking-chair'];
  for (const location of ['gas_station', 'street', 'building_site', 'street_windows'])
    for (const prop of place) {
      const s = film([{ location, camera: { type: 'wide' }, characters: [on('sam', [0, 0, 1.6])] }], [{ id: 'it', prop, at: [0, 0, -0.9], location }]);
      assert.deepEqual(defectsOf(s), [], prop + ' in ' + location);
    }
});

test('a pan waits for the words, then ends on its last subject', () => {
  const words = ['Trading?'].map((w) => ({ line: 0, w, s: 0.1, e: 1 }));
  const project = checkAny({
    version: 2, title: 'x', characterStyle: 'town', cast: [{ id: 'nan', model: 'granny' }],
    objects: [{ id: 'table', prop: 'table', at: [2.4, 0, -1], location: 'living_room' }, { id: 'pc', prop: 'monitor', at: [2.4, 1.12, -1], location: 'living_room', screen: 'title', text: 'BIG NEWS' }],
    shots: [{ location: 'living_room', frames: 200, caption: 'Trading?', speaker: 'nan', characters: [on('nan', [-1, 0, 0])], camera: { type: 'pan', target: ['nan', 'pc'] } }],
  });
  const s = compile(project, words);
  const look = (f) => evaluate(s, f).camera.target;
  assert.ok(Math.hypot(...look(5).map((v, i) => v - look(28)[i])) < 0.4, 'still while she speaks');
  assert.ok(Math.abs(look(199)[0] - 2.4) < 0.5, 'then on the screen');
  for (let f = 1; f < 200; f++) assert.ok(Math.hypot(...look(f).map((v, i) => v - look(f - 1)[i])) < 0.2, 'slowly, ' + f);
});

test('the flight past the windows never touches anything', () => {
  for (const location of ['street_windows', 'street']) {
    const s = film([{ location, frames: 150, camera: { type: 'fly' } }]);
    const solids = stageOf(placeOf(location)).solids.filter((b) => b.max[1] > 1 && b.part !== 'room');
    const path = Array.from({ length: 30 }, (_, k) => evaluate(s, k * 5).camera.position);
    for (const p of path) assert.ok(!solids.some((b) => p.every((v, i) => v > b.min[i] - 0.1 && v < b.max[i] + 0.1)), location);
    assert.ok(Math.hypot(...path.at(-1).map((v, i) => v - path[0][i])) > 12, 'it covers ground');
  }
});

test('screens read their text, and light whoever is in front', () => {
  assert.deepEqual(linesOf('a | b\nc').slice(0, 3), ['a', 'b', 'c']);
  assert.ok(splitPrice('Pilot — $200,000'));
  assert.ok(gridOf(5));
  const parts = builtIn.find((i) => i.id === 'trading-desk').model.parts;
  const glow = glowOf(parts, [1, 0, 2], Math.PI, 1);
  assert.ok(glow.at[2] < 2 && glow.power > 4, 'in front of a desk that was turned round');
  assert.equal(glowOf(builtIn.find((i) => i.id === 'table').model.parts, [0, 0, 0], 0, 1), undefined);
});

// ---- The director ----

const source = `Uncle Max wears a gold chain.
Narrator: Everyone looked at his new shop.
ON SCREEN — GRAND OPENING — $5 HATS
Max: "Hello, class."
Hard cut to black.`;
const script = splitScript(source);
const n = (text) => script.pieces.findIndex((_, i) => pieceText(script, i + 1).includes(text)) + 1;
const thing = (id, prop, more = {}) => ({ id, prop, text: '', screen: 'none', where: '', worn: false, place: 'cafe', at: [], parts: [], ...more });
const scene = (say, more = {}) => ({ say, speaker: '', place: 'cafe', mood: 'golden', cast: [{ id: 'Max', spot: '', at: [0, 0, 0] }], shots: [], actions: [], keywords: [], graphics: [], ...more });
const act2 = (more) => ({ who: '', to: '', with: '', at: [], on: '', ...more });
const plan = (more = {}) => ({
  title: 'Max', characters: [{ id: 'Max', model: 'dad', color: 'original' }], newPlaces: [], directions: [], missing: [],
  objects: [thing('table', 'table', { at: [2, -1] }), thing('pc', 'monitor', { where: 'table' }), thing('chain', 'gold-chain', { where: 'Max' })],
  scenes: [scene([n('Everyone looked')]), scene([n('Hello')], { speaker: 'Max' })],
  ...more,
});

test('what is worn is worn from the first frame, or from when it is put on', () => {
  const { episode } = direct(plan(), script);
  assert.equal(episode.objects.find((o) => o.id === 'chain').wornBy, 'max');
  assert.equal(evaluate(compile(episode), 0).actors[0].worn.length, 1);
  const later = plan({ objects: [thing('chain', 'gold-chain', { worn: true })] });
  later.scenes[1] = { ...later.scenes[1], actions: [act2({ do: 'wear', who: 'Max', with: 'chain' })] };
  const film = compile(direct(later, script).episode);
  assert.equal(evaluate(film, 0).actors[0].worn.length, 0);
  assert.equal(evaluate(film, film.shots[0].shot.frames + 60).actors[0].worn.length, 1);
});

test('words on a screen and a cut to black happen even if the plan forgot them', () => {
  const { episode } = direct(plan(), script);
  const pc = episode.objects.find((o) => o.id === 'pc');
  assert.deepEqual([pc.text, pc.screen], ['GRAND OPENING — $5 HATS', 'title']);
  assert.equal(episode.shots.at(-1).camera.type, 'black');
  assert.equal(episode.shots.at(-1).caption, '');
  const bare = direct(plan({ objects: [] }), script);
  assert.ok(bare.notes.some((x) => x.startsWith('Not shown: GRAND OPENING')));
});

test('the library is used for what the AI tried to build, and chairs face their table', () => {
  const part = { shape: 'box', color: '#ffcc00', size: [1, 1, 1], at: [0, 0, 0] };
  const { episode } = direct(plan({ objects: [thing('max-gold-chain', 'custom', { where: 'Max', parts: [part] }), thing('desk', 'trading-desk', { at: [0, -1.2] }), thing('seat', 'chair', { at: [0, 0.3] })] }), script);
  assert.equal(episode.objects[0].prop, 'gold-chain');
  assert.equal(episode.objects.find((o) => o.id === 'seat').facing, 180);
});

test('a book that is read is open', () => {
  const p = plan({ objects: [thing('tome', 'book', { where: 'Max' })] });
  assert.equal(direct(p, script).episode.objects[0].prop, 'book');
  p.scenes[0] = { ...p.scenes[0], actions: [act2({ do: 'read', who: 'Max' })] };
  const { episode } = direct(p, script);
  assert.deepEqual(episode.objects.map((o) => o.prop), ['open-book']);
});

test('fly, pan and black are not cut into pieces', () => {
  const pan = plan();
  pan.scenes[0] = scene([n('Everyone looked')], { shots: [{ on: '', camera: 'pan', focus: ['Max', 'pc'] }] });
  const { episode } = direct(pan, script);
  assert.deepEqual(episode.shots[0].camera, { type: 'pan', target: ['max', 'pc'] });
  assert.match(episode.shots[0].caption, /shop\.$/);
});

test('everything new is offered', () => {
  const ids = (list) => list.map((x) => x.id);
  for (const id of ['granny', 'builder', 'drifter', 'doctor']) assert.ok(ids(everything.models).includes(id), id);
  for (const id of ['gas_station', 'gas_station_shop', 'building_site', 'street_windows']) assert.ok(ids(everything.places).includes(id), id);
  for (const id of ['rock', 'knit']) assert.ok(ids(everything.gestures).includes(id), id);
  for (const { id, about } of everything.cameras) assert.ok(about, id + ' is explained');
});
