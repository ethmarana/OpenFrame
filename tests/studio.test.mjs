import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ask } from '../src/ai/assistants.mjs';
import { build, looseParts, made, makeMissing } from '../src/ai/maker.mjs';
import { fromLibrary } from '../src/ai/manifest/models.mjs';
import { schemaOf } from '../src/ai/providers.mjs';
import { apply, defectsIn } from '../src/ai/review.mjs';
import { makeStory } from '../src/ai/studio.mjs';
import { director, readScript } from '../src/ai/director.mjs';
import { addItem, builtIn } from '../src/library/registry.ts';
import { compile } from '../src/scene/compile.ts';
import { evaluate, heldAt } from '../src/scene/evaluate.ts';
import { checkScene } from '../src/scene/project.ts';

const box = (size, at, more = {}) => ({ group: '', shape: 'box', color: '#cc3322', size, at, turn: [0, 0, 0], finish: 'matte', round: 0.1, taper: 1, text: '', ...more });
const thing = (id, parts, more = {}) => ({ id, name: id, description: 'A ' + id, use: 'stands', grip: [], joints: [], parts, ...more });
const robot = {
  id: 'bolt', name: 'Bolt', description: 'Robot waiter', skin: '#8899aa', height: 1, head: 1, body: 'block', eyes: 'round', iris: '', lashes: false, brows: 'thin',
  blush: false, freckles: false, wrinkles: false, lips: '', beard: 'none', glasses: 'none', hair: 'bald', hairColor: '', hat: 'none', hatColor: '', hatTrim: '',
  top: 'vest', topColor: '#222233', topInner: '', sleeves: 'long', pattern: 'plain', topAccent: '', print: 'none', printText: '', neck: 'bow', neckColor: '#cc2222',
  bottoms: 'trousers', bottomColor: '#222233', shoes: 'formal', shoeColor: '', accessories: [], extras: [{ on: 'head', ...(({ group, ...b }) => b)(box([0.1, 0.4, 0.1], [0, 0.25, 0])) }],
};
const none = { characters: [], props: [], moves: [] };
const sample = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('a made thing stands on the ground, in the middle, and fits a hand', () => {
  const { items, problems } = build({ characters: [], props: [thing('Magic Lamp!', [box([2, 3, 1], [5, 2, 0]), box([1, 1, 1], [5, 5, 0])], { use: 'held', grip: [5, 2, 0] })] }, builtIn);
  assert.deepEqual(problems, []);
  const [{ item, faults }] = items;
  assert.equal(item.id, 'magic-lamp');
  assert.ok(Math.max(...item.size) <= 1.101);
  assert.equal(Math.min(...item.model.parts.map((p) => p.at[1])), 0);
  assert.ok(Math.abs(item.model.parts[0].at[0]) < 1e-6);
  assert.deepEqual([faults, item.source.origin, item.actions], [[], 'ai', ['hold']]);
});
test('a made character is a library character, with a costume, and survives bad colors', () => {
  const { items, problems } = build({ characters: [{ ...robot, topColor: 'navy' }], props: [] }, builtIn);
  assert.deepEqual(problems, []);
  assert.equal(items[0].item.kind, 'character');
  assert.equal(items[0].item.model.look.extras.length, 1);
  assert.deepEqual(items[0].faults, []);
});
test('ids stay clear of the library, the older characters and each other', () => {
  const { items } = build({ characters: [{ ...robot, id: 'dino', name: 'Dino' }, { ...robot, id: 'echo', name: 'Echo' }, robot, robot], props: [] }, builtIn);
  assert.deepEqual(items.map((i) => i.item.id), ['dino-2', 'echo-2', 'bolt', 'bolt-2']);
});
test('floating parts and covered eyes are found', () => {
  assert.deepEqual(looseParts([box([1, 1, 1], [0, 0, 0]), box([1, 1, 1], [0, 1, 0]), box([0.2, 0.2, 0.2], [0, 3, 0])]), [2]);
  const { items } = build({ characters: [{ ...robot, extras: [{ on: 'head', ...box([0.6, 0.3, 0.1], [0, -0.1, 0.35]) }, { on: 'torso', ...box([0.2, 0.2, 0.2], [0, 0.5, -2]) }] }], props: [] }, builtIn);
  assert.match(items[0].faults.join(), /torso/);
  assert.match(items[0].faults.join(), /eyes/);
});
test('the maker is shown its work once, and only a better version replaces the first', async () => {
  const wheel = thing('wheel', [box([1, 1, 1], [0, 0, 0]), box([0.2, 0.2, 0.2], [0, 3, 0])]);
  const lamp = thing('lantern-x', [box([1, 1, 1], [0, 0, 0])]);
  const asked = [];
  const replies = [
    { ...none, props: [wheel, lamp] },
    // The wheel is mended and the lamp is spoiled.
    { ...none, props: [thing('wheel', [box([1, 1, 1], [0, 0, 0]), box([0.2, 0.2, 0.2], [0, 1, 0])]), thing('lantern-x', [box([1, 1, 1], [0, 0, 0]), box([0.1, 0.1, 0.1], [4, 4, 0])])] },
  ];
  const { items, notes } = await makeMissing('1: a script', builtIn, {
    schema: schemaOf(made),
    ask: async (q) => (asked.push(q), { text: JSON.stringify(replies[asked.length - 1]) }),
    picture: async (list) => ({ models: Buffer.from(list.map((i) => i.id).join()) }),
  });
  assert.equal(asked.length, 2);
  assert.match(asked[1].input, /wheel: parts 2 touch no other part/);
  assert.equal(asked[1].pictures[0].toString(), 'wheel,lantern-x');
  assert.deepEqual(items.map((i) => looseParts(i.model.parts)), [[], []]);
  assert.match(notes[0], /wheel, lantern-x/);
});
test('nothing missing costs one question and changes nothing', async () => {
  let n = 0;
  const r = await makeMissing('1: x', builtIn, { schema: {}, ask: async () => (n++, { text: JSON.stringify(none) }), picture: () => assert.fail('nothing to draw') });
  assert.deepEqual([r, n], [{ items: [], moves: [], notes: [] }, 1]);
});

// Bolt rides in and serves something from a tray.
const shelf = (() => {
  const props = [
    thing('scooter-x', [box([0.4, 0.1, 1.4], [0, 0.2, 0]), box([0.1, 1, 0.1], [0, 0.3, 0.6]), box([0.3, 0.2, 0.3], [0, 0, 0])], { use: 'ride', grip: [0, 0.3, 0] }),
    thing('pony-x', [box([0.6, 0.5, 1.4], [0, 0.5, 0]), box([0.4, 0.5, 0.4], [0, 0, 0])], { use: 'ride', grip: [0, 1, 0] }),
    thing('tray-x', [box([0.9, 0.05, 0.7], [0, 0, 0])], { use: 'held', grip: [0, 0, 0] }),
  ];
  const { items, problems } = build({ characters: [robot], props }, builtIn);
  assert.deepEqual(problems, []);
  return items.map((i) => i.item);
})();
const project = (objects, events = [], frames = 60) =>
  checkScene({
    version: 2, title: 'T', characterStyle: 'town', cast: [{ id: 'bolt', model: 'bolt' }, { id: 'dino', model: 'dino' }], library: shelf, objects,
    shots: [{ location: 'street', frames, characters: [{ id: 'bolt', at: [-1, 0, 0], facing: 90 }, { id: 'dino', at: [2, 0, 0], facing: -90 }], events }],
  });
test('a rider travels with the vehicle, on its deck or in its saddle', () => {
  const at = (prop, f) => evaluate(compile(project([{ id: 'v', prop, wornBy: 'bolt', location: 'street' }], [{ do: 'move', who: 'bolt', to: [1, 0, 1.5] }])), f);
  for (const prop of ['scooter-x', 'pony-x'])
    for (const f of [0, 25, 59]) {
      const { actors, objects } = at(prop, f);
      const [bolt] = actors;
      const v = objects.find((o) => o.id === 'v');
      assert.equal(v.facing, bolt.facing);
      assert.ok(Math.hypot(v.at[0] - bolt.position[0], v.at[2] - bolt.position[2]) < 1.3, prop + f);
      // The feet do not walk.
      assert.ok(Math.abs(bolt.m.leg(1).foot[2] - bolt.m.leg(-1).foot[2]) < 0.05, prop + ' walks');
      if (prop === 'scooter-x') assert.ok(Math.abs(bolt.position[1] - v.at[1] - 0.3) < 1e-6);
    }
  assert.ok(Math.abs(at('pony-x', 59).actors[0].m.hip[1]) > 0.01);
  assert.ok(!defectsIn(project([{ id: 'v', prop: 'pony-x', wornBy: 'bolt', location: 'street' }])).some((d) => d.ids.includes('v') && d.ids.includes('bolt')));
});
test('a thing on a tray stands on it, and can be given away from it', () => {
  const objects = [{ id: 'apple', prop: 'trophy', holder: 'bolt', location: 'street' }, { id: 'tray', prop: 'tray-x', holder: 'bolt', location: 'street' }];
  const scene = compile(project(objects, [{ do: 'give', who: 'bolt', object: 'apple', to: 'dino', at: 0.5 }], 150));
  const [bolt] = evaluate(scene, 0).actors;
  assert.deepEqual(bolt.held.map((o) => o.id), ['tray', 'apple']);
  assert.ok(heldAt(bolt, bolt.held[1])[1] > heldAt(bolt, bolt.held[0])[1]);
  const last = evaluate(scene, 149).actors;
  assert.deepEqual(last.map((a) => a.held.map((o) => o.id)), [['tray'], ['apple']]);
});

const source = sample('reels/script.txt');
const plan = JSON.parse(sample('reels/plan.json'));
test('a correction is kept only when it plays and adds no mistakes, and never changes the words', () => {
  const { direct } = director({}, 'reels');
  const { script } = readScript(source);
  const result = direct(plan, script);
  const words = ({ episode }) => episode.shots.map((s) => s.caption).filter(Boolean).join(' ');
  const scene = (n, more) => ({ number: n, why: 'why ' + n, scene: { ...plan.scenes[n], ...more } });
  const done = apply({ scenes: [scene(0, { say: [], mood: 'golden' }), scene(1, { place: 'nowhere', cast: [], shots: [] }), scene(99)], objects: [] }, { raw: plan, result, direct: (p) => direct(p, script) });
  assert.equal(words(done.result), words(result));
  assert.ok(done.changed.includes('why 0'));
  assert.equal(done.result.episode.shots[0].mood, 'golden');
  assert.ok(!done.changed.includes('why 99'));
});
test('from script to scenes: makes, saves, stages, looks and corrects', async () => {
  const saved = [], steps = [];
  const consult = async (_, { system, pictures }) => {
    if (/model maker/.test(system)) return JSON.stringify(steps.push('make') === 1 ? { ...none, characters: [robot] } : none);
    if (/YOUR TASK NOW/.test(system)) {
      steps.push('review ' + pictures.length);
      return JSON.stringify({ scenes: [], objects: [], moves: [] });
    }
    steps.push('stage');
    assert.match(system, /MADE FOR THIS SCRIPT: bolt/);
    return JSON.stringify({ ...plan, missing: [] });
  };
  const r = await makeStory({ provider: 'claude', preset: 'reels' }, source, { consult, save: async (i) => saved.push(i.id), modelSheets: async () => ({ models: Buffer.from('m') }), shotSheets: async () => [Buffer.from('s')] });
  assert.deepEqual(steps, ['make', 'make', 'stage', 'review 1']);
  assert.deepEqual(saved, ['bolt']);
  assert.match(r.notes[0], /Bolt/);
  assert.ok(r.episode.shots.length > 5);
});
test('what the director still misses is made, and the script is staged once more', async () => {
  const steps = [];
  const consult = async (_, { system, input }) => {
    if (/model maker/.test(system)) {
      steps.push('make');
      return JSON.stringify(/reported these as missing/.test(input) ? { ...none, props: [thing('kite-x', [box([1, 1, 0.1], [0, 0, 0])])] } : none);
    }
    steps.push('stage');
    return JSON.stringify({ ...plan, missing: ['a kite'] });
  };
  await makeStory({ provider: 'claude', preset: 'reels' }, source, { consult });
  assert.deepEqual(steps, ['make', 'make', 'stage', 'make', 'stage'].slice(1));
});
test('pictures reach Claude Code and Codex, and a failed review loses nothing', async () => {
  const picture = Buffer.from('png');
  const seen = [];
  const question = { system: 's', input: 'i', schema: {}, pictures: [picture] };
  const claude = async (_path, args, input) => (seen.push([args, input]), { code: 0, out: '{"type":"system"}\n{"structured_output":{"a":1}}\n', err: '' });
  assert.equal(await ask('claude', question, claude, async () => '/x'), '{"a":1}');
  assert.ok(seen[0][0].includes('stream-json'));
  assert.equal(JSON.parse(seen[0][1]).message.content[1].source.data, picture.toString('base64'));
  await ask('codex', question, async (_p, args) => (seen.push([args]), { code: 1, out: '', err: '' }), async () => '/x').catch(() => {});
  assert.ok(seen[1][0].some((a) => a.startsWith('--image=')));
  const consult = async (_, { system }) => (/model maker/.test(system) ? JSON.stringify(none) : /YOUR TASK NOW/.test(system) ? 'nonsense' : JSON.stringify({ ...plan, missing: [] }));
  const r = await makeStory({ provider: 'claude', preset: 'reels' }, source, { consult, shotSheets: async () => [picture] });
  assert.ok(r.episode);
  assert.match(r.notes.join(), /could not be checked/);
});
test('made models are offered by name', () => {
  const offer = fromLibrary(shelf.reduce((l, i) => addItem(l, i), builtIn));
  assert.ok(offer.models.some((m) => m.id === 'bolt' && m.item));
  assert.ok(offer.props.some((p) => p.id === 'pony-x' && p.ride));
  assert.match(director({ ...offer, fresh: ['bolt'] }).instructions(), /To ride: scooter-x, pony-x/);
});
