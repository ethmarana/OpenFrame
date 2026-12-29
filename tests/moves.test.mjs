import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CodeError, program } from '../src/animation/code.ts';
import { posed } from '../src/animation/moves.ts';
import { build } from '../src/ai/maker.mjs';
import { fromLibrary } from '../src/ai/manifest/models.mjs';
import { moveFaults, parseMove } from '../src/ai/mover.mjs';
import { director } from '../src/ai/director.mjs';
import { betterMoves, defectsIn } from '../src/ai/review.mjs';
import { looksAt, showMoves } from '../src/ai/watch.mjs';
import { addItem, builtIn } from '../src/library/registry.ts';
import { readMoves, saveMove } from '../src/library/store.ts';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { checkScene } from '../src/scene/project.ts';

const run = (code, t = 0) => program(code, ['t'], (o) => /^a\./.test(o)).run({ t });
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + ' is not ' + b);
test('the language does arithmetic, in order, with helpers and choices', () => {
  assert.equal(run('a.x = 1 + 2 * 3 - 4 / 2')['a.x'], 5);
  assert.equal(run('k = t - 1 # a helper\na.x = -k * 2; a.y = k > 0 && t < 5 ? 7 : 8', 3)['a.y'], 7);
  near(run('a.x = smooth(0, 2, t) + bump(0, 2, t)', 1)['a.x'], 1.5);
  assert.equal(run('a.x = 1 / 0 + sqrt(-4)')['a.x'], 0);
  assert.equal(run('a.left-b = 2\na.x = a.left-b * 2\nq = 3\na.y = q-1')['a.x'], 4);
});
test('nothing but numbers can be reached from it', () => {
  for (const code of ['a.x = process', 'a.x = constructor', 'a.x = t.constructor', 'a.x = __proto__', 'a.x = toString(1)', 'a.x = constructor(1)', 'a.x = "a"', 'a.x = [1]', 'a.x = () => 1', 't = 1', 'b.x = 1', 'k = 1', 'a.x = 1 +', 'a.x = sin(1, 2)', 'a.x = ' + '('.repeat(60) + '1' + ')'.repeat(60), 'a.x = 1\n'.repeat(90)])
    assert.throws(() => run(code), CodeError, code.slice(0, 30));
  assert.throws(() => run('a.x = 1\n\na.y = foo'), /Line 3: foo is not known/);
});
test('parts turn around their joint, and stay as they are at rest', () => {
  const lid = [{ size: [2, 0.2, 2], at: [0, 1, 0], group: 'lid' }, { size: [2, 1, 2], at: [0, 0, 0] }];
  const at = (pitch) => posed(lid, { lid: { at: [0, 0, 0], turn: [pitch, 0, 0], scale: 1 } }, { lid: [0, 1.1, -1] });
  assert.deepEqual(at(0)[0].at.map((v) => +v.toFixed(6) + 0), [0, 1, 0]);
  const open = at(-Math.PI / 2)[0];
  near(open.at[1] + 0.1, 2.1);
  near(open.at[2], -1);
  near(open.turn[0], -90, 1e-4);
  assert.equal(at(1)[1], lid[1]);
});

const flip = { id: 'flip', about: 'a backflip', who: 'character', mode: 'once', seconds: 1, code: 'body.flip = -360 * smooth(0.1, 0.9, t)\nbody.y = 1.5 * bump(0.1, 0.9, t)' };
const hover = { id: 'hover', about: 'hovers', who: 'character', mode: 'loop', seconds: 2, code: 'body.y = 0.8 + 0.1 * sin(pi * t)' };
const open = { id: 'open-lid', about: 'the lid opens', who: 'object', prop: 'box-x', mode: 'hold', seconds: 0.6, code: 'lid.pitch = -90 * smooth(0, 0.6, t)' };
const part = { shape: 'box', color: '#cc3322', turn: [0, 0, 0], finish: 'matte', round: 0, taper: 1, text: '' };
const raw = { id: 'box-x', name: 'Box', description: 'A box', use: 'stands', grip: [], joints: [{ group: 'lid', at: [0, 1.1, -0.5] }], parts: [{ ...part, group: 'body', size: [1, 1, 1], at: [0, 0, 0] }, { ...part, group: 'lid', size: [1, 0.2, 1], at: [0, 1, 0] }] };
const answer = { characters: [], props: [raw], moves: [{ ...open, prop: 'box-x' }, { ...flip, prop: '' }] };
const made = build(answer, builtIn);
const library = addItem(builtIn, made.items[0].item);

test('the maker writes moves, and mistakes are named', () => {
  assert.deepEqual(made.problems, []);
  assert.deepEqual(made.moves.map((m) => [m.move.id, m.faults]), [['open-lid', []], ['flip', []]]);
  assert.deepEqual(moveFaults(parseMove(hover)), []);
  const wrong = (more, thing) => moveFaults(parseMove({ ...flip, ...more }), thing).join('; ');
  assert.match(wrong({ code: 'body.y = t > 0.5 ? 2 : 0' }), /jumps.*rest/);
  assert.match(wrong({ code: 'body.y = 0.001 * t' }), /nothing moves/);
  assert.match(wrong({ ...open, code: 'door.yaw = 90 * p' }, made.items[0].item), /no part of box-x has the group door/);
  assert.match(wrong({ ...open, code: 'all.y = -1 * p' }, made.items[0].item), /into the ground/);
  assert.match(build({ ...answer, moves: [{ ...open, code: 'lid.pitch = window' }] }, builtIn).problems[0].reason, /Line 1: window is not known/);
  // A move never takes the name of a built-in action.
  assert.equal(build({ ...answer, moves: [{ ...flip, id: 'wave', prop: '' }] }, builtIn).moves[0].move.id, 'wave-2');
});

const project = (events, more = {}) =>
  checkScene({
    version: 2, title: 'Moves', characterStyle: 'town', cast: [{ id: 'dino', model: 'dino' }], library: [made.items[0].item], moves: [flip, hover, open, { ...flip, id: 'point-x', about: 'points', code: 'arm.right.raise = 90 * bump(0, 1, t)' }],
    objects: [{ id: 'box', prop: 'box-x', at: [1.6, 0, 0], location: 'park' }],
    shots: [
      { location: 'park', frames: 45, caption: 'One two three', characters: [{ id: 'dino', at: [0, 0, 0], facing: 0 }], camera: { type: 'wide' }, events },
      { location: 'park', frames: 45, caption: 'Four five six', characters: [{ id: 'dino' }], camera: { type: 'close', target: 'dino' }, events: more.next ?? [] },
    ],
  });
const lidOf = (scene, f) => evaluate(scene, f).objects.find((o) => o.id === 'box').item.model.parts[1];
test('a thing moves its parts, and stays as the move left it', () => {
  const scene = compile(project([{ do: 'play', object: 'box', move: 'open-lid', at: 0.5 }]));
  assert.deepEqual(scene.issues, []);
  near(lidOf(scene, 5).turn?.[0] ?? 0, 0);
  assert.ok(lidOf(scene, 25).turn[0] < -20);
  near(lidOf(scene, 44).turn[0], -90, 0.01);
  near(lidOf(scene, 80).turn[0], -90, 0.01);
});
test('a body does what was written, and comes back to rest', () => {
  const at = (events, f) => evaluate(compile(project(events)), f).actors[0];
  const jump = [{ do: 'perform', who: 'dino', move: 'flip' }];
  assert.ok(at(jump, 15).position[1] > 1.2);
  assert.ok(Math.abs(at(jump, 15).flip[0]) > 2);
  near(at(jump, 40).position[1], 0, 0.01);
  assert.equal(at(jump, 40).flip, undefined);
  // One that loops goes on after the cut, until the body stands again.
  assert.ok(at([{ do: 'perform', who: 'dino', move: 'hover' }], 80).position[1] > 0.6);
  assert.deepEqual(defectsIn(project([{ do: 'perform', who: 'dino', move: 'hover' }])).filter((d) => d.kind === 'floating'), []);
});
test('a gesture does not end the hovering, and the same move does not begin again', () => {
  const y = (events, f, more) => evaluate(compile(project(events, more)), f).actors[0].position[1];
  const up = { do: 'perform', who: 'dino', move: 'hover' };
  assert.ok(y([up, { do: 'perform', who: 'dino', move: 'point-x', at: 0.5 }], 30) > 0.6);
  assert.ok(y([up, { do: 'perform', who: 'dino', move: 'point-x', at: 0.5 }], 80) > 0.6);
  assert.ok(y([up], 46, { next: [up] }) > 0.6);
  assert.ok(y([up], 80, { next: [{ do: 'act', who: 'dino', action: 'stand' }] }) < 0.05);
});
test('a move for something else is refused', () => {
  assert.throws(() => project([{ do: 'perform', who: 'dino', move: 'nope' }]), /no move called nope/);
  assert.throws(() => project([{ do: 'play', object: 'box', move: 'flip' }]), /for a character/);
});
test('the camera is on a move, and the reviewer sees three moments of it', () => {
  const p = project([{ do: 'set', target: 'dino', expression: 'happy' }], { next: [{ do: 'play', object: 'box', move: 'open-lid' }] });
  const shown = showMoves(p);
  assert.deepEqual(shown.shots.map((s) => s.camera.type), ['wide', 'insert']);
  assert.deepEqual([shown.shots[1].camera.target].flat(), ['box']);
  assert.deepEqual(looksAt(shown).map((l) => l.length), [1, 3]);
});
test('the reviewer can write a move again, and only a sound one counts', () => {
  const again = (code) => betterMoves({ moves: [{ id: 'flip', why: 'too low', mode: 'once', seconds: 1, code }] }, [flip], library).length;
  assert.equal(again('body.y = 2 * bump(0, 1, t)'), 1);
  assert.equal(again('body.y = t > 0.5 ? 2 : 0'), 0);
  assert.equal(again('body.y = fetch(1)'), 0);
});
test('the director is offered the moves, and the video carries those it used', () => {
  const given = { ...fromLibrary(library), fresh: [], moves: [flip, hover, open].map(parseMove) };
  assert.match(director(given, 'reels').instructions(), /open-lid \(only box-x; the lid opens; 0\.6 s, stays\)/);
});
test('moves are saved for later videos', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'moves-'));
  try {
    await saveMove(folder, flip);
    assert.deepEqual((await readMoves(folder)).map((m) => m.id), ['flip']);
    await assert.rejects(saveMove(folder, { ...flip, code: 'body.y = window' }));
  } finally {
    await rm(folder, { recursive: true });
  }
});
