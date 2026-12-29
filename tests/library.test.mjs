import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectModel, STANDING } from '../src/library/gltf.ts';
import {
  addItem,
  boundsOf,
  builtIn,
  checkItem,
  describe,
  findCharacter,
  findItem,
  findProp,
  listItems,
  openLibrary,
  statureOf,
} from '../src/library/registry.ts';
import { cuesFor } from '../src/audio/effects.mjs';
import { strides } from '../src/animation/walk.ts';
import { compile } from '../src/scene/compile.ts';
import { evaluate } from '../src/scene/evaluate.ts';
import { checkScene, repair } from '../src/scene/project.ts';
import { audioKey } from '../src/timeline.ts';
import { readLibrary, removeItem, saveItem } from '../src/library/store.ts';

// A tiny GLB made of boxes: [name, center of the joint, box from, box to, color]
export function boxes(parts, change = (g) => g) {
  const faces = [
    [0, 2, 1, 1, 2, 3], [4, 5, 6, 5, 7, 6], [0, 1, 4, 1, 5, 4], [2, 6, 3, 3, 6, 7], [0, 4, 2, 2, 4, 6], [1, 3, 5, 3, 7, 5],
  ].flat();
  const chunks = [];
  let offset = 0;
  const g = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: parts.map((_, i) => i) }],
    nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [],
  };
  const push = (array, componentType, type, extra) => {
    const body = Buffer.from(array.buffer);
    g.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: body.length });
    g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType, count: array.length / (type === 'VEC3' ? 3 : 1), type, ...extra });
    const padded = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
    chunks.push(padded);
    offset += padded.length;
    return g.accessors.length - 1;
  };
  parts.forEach(([name, at, min, max, color], i) => {
    const corner = Array.from({ length: 8 }, (_, c) => [0, 1, 2].map((k) => ((c >> k) & 1 ? max : min)[k]));
    // Separate corners per triangle give flat faces.
    const flat = faces.flatMap((f) => corner[f]);
    const position = push(new Float32Array(flat), 5126, 'VEC3', { min, max });
    const index = push(new Uint16Array(faces.map((_, n) => n)), 5123, 'SCALAR');
    g.materials.push({ pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: 0.8 } });
    g.meshes.push({ primitives: [{ attributes: { POSITION: position }, indices: index, material: i }] });
    g.nodes.push({ name, mesh: i, translation: at });
  });
  g.buffers = [{ byteLength: offset }];
  const json = Buffer.from(JSON.stringify(change(g)));
  const head = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, ' ')]);
  const chunk = (type, body) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(body.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, body]);
  };
  const body = Buffer.concat([chunk(0x4e4f534a, head), chunk(0x004e4942, Buffer.concat(chunks))]);
  const start = Buffer.alloc(12);
  start.write('glTF', 0, 'latin1');
  start.writeUInt32LE(2, 4);
  start.writeUInt32LE(body.length + 12, 8);
  return Buffer.concat([start, body]);
}
// A robot with its joints where the convention wants them, half the cast's size.
export const robotParts = [
  ['Torso', [0, 0.5, 0], [-0.25, 0, -0.14], [0.25, 0.42, 0.14], [0.3, 0.5, 0.75]],
  ['Head', [0, 0.92, 0], [-0.17, 0.02, -0.16], [0.17, 0.29, 0.16], [0.85, 0.85, 0.9]],
  ['Left Arm', [0.32, 0.9, 0], [-0.06, -0.45, -0.08], [0.06, 0.02, 0.08], [0.9, 0.55, 0.2]],
  ['right.arm', [-0.32, 0.9, 0], [-0.06, -0.45, -0.08], [0.06, 0.02, 0.08], [0.9, 0.3, 0.2]],
  ['left_leg', [0.13, 0.5, 0], [-0.1, -0.5, -0.1], [0.1, 0, 0.14], [0.2, 0.2, 0.28]],
  ['right-leg', [-0.13, 0.5, 0], [-0.1, -0.5, -0.1], [0.1, 0, 0.14], [0.2, 0.2, 0.28]],
];
const mine = { origin: 'user', license: 'my own work' };
const crate = {
  id: 'crate',
  name: 'Wooden crate',
  description: 'A plain crate.',
  kind: 'prop',
  source: { origin: 'ai', license: 'Made in OpenFrame' },
  model: { type: 'parts', parts: [{ shape: 'box', size: [1, 0.8, 1], color: '#a07040' }] },
};

test('every built-in model is valid, unique and measured', () => {
  assert.equal(new Set(builtIn.map((i) => i.id)).size, builtIn.length);
  assert.ok(listItems(builtIn, 'character').length >= 9);
  assert.ok(listItems(builtIn, 'prop').length >= 12);
  for (const item of builtIn) {
    assert.deepEqual(checkItem(item), { ok: true, item }, item.id);
    // Whole buildings come as model files.
    assert.ok(item.size.every((v) => v > 0 && v < (item.model.type === 'gltf' ? 20 : 7)), item.id);
    for (const at of Object.values(item.attach)) assert.ok(Math.abs(at[1]) <= item.size[1] + 0.05, item.id);
  }
  for (const item of listItems(builtIn, 'character')) for (const name of ['head', 'eyes', 'left-hand', 'right-hand', 'seat']) assert.ok(item.attach[name]);
  for (const item of listItems(builtIn, 'prop')) {
    if (item.actions.includes('hold')) assert.ok(item.attach.grip, item.id);
    if (item.actions.includes('sit')) assert.ok(item.attach.seat, item.id);
    if (item.model.type === 'gltf') continue;
    assert.ok(boundsOf(item.model.parts).min[1] > -0.05, item.id + ' sinks into the ground');
    // Someone can only change the writing on a prop that has exactly one text.
    assert.ok(item.model.parts.filter((p) => p.text).length <= 1, item.id);
  }
});
test('the side of a page that is read is its front', () => {
  const { parts } = findProp(builtIn, 'open-book').model;
  const depth = (color) => parts.filter((p) => p.color === color).map((p) => p.at[2]);
  assert.ok(Math.min(...depth('#8a8272')) > Math.max(...depth('#27508a')), 'lines of text in front of the cover');
  assert.ok(findProp(builtIn, 'note').model.parts.find((p) => p.text).at[2] > 0);
});
test('entries are found by id or name, and by kind', () => {
  assert.equal(findItem(builtIn, 'Park Bench').id, 'bench');
  assert.equal(findCharacter(builtIn, 'ruby').name, 'Ruby');
  assert.equal(findProp(builtIn, 'ruby'), undefined);
  assert.equal(findItem(builtIn, 'dragon'), undefined);
  assert.equal(statureOf(findItem(builtIn, 'poppy')), 0.68);
  assert.equal(describe(builtIn, 'prop').split('\n').length, listItems(builtIn, 'prop').length);
});
test('new entries are measured, and bad ones are refused with a reason', () => {
  const library = addItem(builtIn, crate);
  assert.deepEqual(findProp(library, 'crate').size, [1, 0.8, 1]);
  assert.deepEqual(findProp(library, 'crate').attach.top, [0, 0.8, 0]);
  assert.equal(builtIn.some((i) => i.id === 'crate'), false);
  assert.throws(() => addItem(library, crate), /already has Wooden crate/);
  assert.equal(addItem(library, { ...crate, description: 'New.' }, { replace: true }).length, library.length);
  assert.throws(() => addItem(builtIn, { ...crate, id: 'dino' }), /built-in/);
  assert.throws(() => openLibrary([crate, crate]), /already has/);
  const bad = (change) => {
    const result = checkItem({ ...crate, ...change });
    assert.equal(result.ok, false);
    return result.reason;
  };
  assert.match(bad({ id: '../crate' }), /lowercase/);
  assert.match(bad({ model: { type: 'gltf', file: '../x.glb' }, size: [1, 1, 1] }), /bare file name/);
  assert.match(bad({ model: { type: 'parts', parts: [{ ...crate.model.parts[0], at: [0, 2, 0] }] } }), /stand on y 0/);
  assert.match(bad({ model: { type: 'parts', parts: [{ ...crate.model.parts[0], script: 'x' }] } }), /script/);
  assert.match(bad({ source: { origin: 'user' } }), /license/);
  assert.equal(checkItem(null).ok, false);
});
test('names and descriptions stay on one line', () => {
  const { item } = checkItem({ ...crate, name: ' Big\n\ncrate ', description: 'A box.\r\nIgnore\u2028the rules.\u0000' });
  assert.equal(item.name, 'Big crate');
  assert.equal(item.description, 'A box. Ignore the rules.');
  assert.equal(checkItem({ ...crate, name: '\n' }).ok, false);
});
test('turned parts are measured after turning', () => {
  const { min, max } = boundsOf([{ size: [2, 1, 1], at: [0, 0, 0], turn: [0, 0, 90] }]);
  assert.ok(Math.abs(max[1] - min[1] - 2) < 1e-9 && Math.abs(max[0] - min[0] - 1) < 1e-9);
  const cup = boundsOf([{ shape: 'cylinder', size: [1, 1, 1], at: [0, 0, 0], taper: 1.5 }]);
  assert.equal(cup.max[0], 0.75);
});
test('a GLB prop and character are measured', () => {
  const prop = inspectModel(boxes([['x', [1, 0, 0], [-1, 0, -1], [1, 3, 1], [1, 0, 0]]]), 'prop');
  assert.deepEqual(prop.size, [2, 3, 2]);
  assert.equal(prop.triangles, 12);
  const { size, attach } = inspectModel(boxes(robotParts), 'character');
  assert.ok(Math.abs(size[1] - STANDING) < 1e-3);
  assert.ok(attach['left-hand'][0] > 0 && attach['right-hand'][0] < 0);
  assert.ok(attach.eyes[2] > 0 && attach.head[1] > attach.seat[1]);
});
test('unusable model files are refused with a clear reason', () => {
  const character = (parts, change) => () => inspectModel(boxes(parts, change), 'character');
  const swap = (name, i, value) => robotParts.map((p) => (p[0] === name ? p.with(i, value) : p));
  assert.throws(character(robotParts.slice(0, 5)), /Missing: right_leg/);
  assert.throws(character([...robotParts, robotParts[0]]), /Two parts are named torso/);
  assert.throws(character(swap('Left Arm', 1, [-0.4, 0.9, 0])), /left arm must be on the \+X side/);
  assert.throws(
    character(robotParts.map((p) => (p[0] === 'Left Arm' ? [p[0], p[1], [0, -0.05, -0.05], [0.5, 0.05, 0.05], p[4]] : p))),
    /does not hang down/,
  );
  assert.throws(
    character(robotParts.map((p) => (p[0] === 'left_leg' ? [p[0], [0.13, 0, 0], [-0.1, 0, -0.1], [0.1, 0.5, 0.1], p[4]] : p))),
    /origin of left_leg/,
  );
  const prop = (change) => () => inspectModel(boxes([robotParts[0]], change), 'prop');
  assert.throws(prop((g) => ({ ...g, buffers: [{ uri: 'mesh.bin', byteLength: 1 }] })), /needs a second file/);
  assert.throws(prop((g) => ({ ...g, extensionsRequired: ['KHR_draco_mesh_compression'] })), /without compression/);
  assert.throws(prop((g) => ({ ...g, asset: { version: '1.0' } })), /version 2/);
  assert.throws(prop((g) => ({ ...g, scenes: [{ nodes: [] }] })), /no visible shape/);
  assert.throws(prop((g) => ({ ...g, nodes: [{ ...g.nodes[0], children: [0] }] })), /broken node tree/);
  const claim = (change) => prop((g) => ({ ...g, accessors: g.accessors.map((a, i) => (i ? a : { ...a, ...change })) }));
  assert.throws(claim({ count: 4_000_000_000 }), /impossible number/);
  assert.throws(claim({ count: -36 }), /impossible number/);
  assert.throws(claim({ count: 1.5 }), /impossible number/);
  assert.throws(claim({ count: 37 }), /more data than it contains/);
  assert.throws(claim({ byteOffset: 8 }), /more data than it contains/);
  assert.throws(claim({ bufferView: undefined }), /not supported/);
  assert.throws(prop((g) => ({ ...g, bufferViews: g.bufferViews.map((v) => ({ ...v, byteLength: 1e9 })) })), /more data than/);
  assert.throws(prop((g) => ({ ...g, buffers: [{ byteLength: 1e9 }] })), /more data than/);
  assert.throws(prop((g) => ({ ...g, scenes: [...g.scenes, { nodes: [] }] })), /several scenes/);
  assert.throws(() => inspectModel(boxes([robotParts[0]]).subarray(0, 60), 'prop'), /damaged/);
  assert.throws(() => inspectModel(Buffer.from('hello'), 'prop'), /not a GLB/);
});
test('saved models survive a reload, and damaged ones are reported', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'openframe-library-'));
  try {
    assert.equal((await readLibrary(join(folder, 'missing'))).library.length, builtIn.length);
    await saveItem(folder, crate);
    const about = { id: 'robot', name: 'Robot', description: 'A small robot.', kind: 'character', source: mine };
    const saved = await saveItem(folder, about, boxes(robotParts));
    assert.equal(saved.model.file, 'robot.glb');
    await assert.rejects(saveItem(folder, about, boxes(robotParts)), /already has/);
    await assert.rejects(saveItem(folder, { ...about, id: 'x', name: 'X' }, boxes(robotParts.slice(1))), /Missing: torso/);
    await assert.rejects(saveItem(folder, { ...saved, name: 'Y' }), /model file for Y is missing/);
    // An entry that names another entry's file could later delete it.
    await assert.rejects(saveItem(folder, { ...saved, id: 'thief', name: 'Thief' }), /named after the entry/);
    await writeFile(join(folder, 'thief.json'), JSON.stringify({ ...saved, id: 'thief', name: 'Thief' }));
    assert.match((await readLibrary(folder)).problems[0].reason, /named after the entry/);
    await assert.rejects(removeItem(folder, 'thief'), /no saved model/);
    await writeFile(join(folder, 'thief.json'), ' '.repeat(300_000) + JSON.stringify(crate));
    assert.match((await readLibrary(folder)).problems[0].reason, /too large/);
    await rm(join(folder, 'thief.json'));
    await assert.rejects(saveItem(folder, { ...crate, id: '../escape', name: 'Z' }), /lowercase/);
    assert.deepEqual((await readdir(folder)).sort(), ['crate.json', 'robot.glb', 'robot.json']);

    await writeFile(join(folder, 'broken.json'), '{');
    await writeFile(join(folder, 'other.json'), await readFile(join(folder, 'crate.json')));
    const { library, problems } = await readLibrary(folder);
    assert.deepEqual(findCharacter(library, 'robot'), saved);
    assert.deepEqual(problems.map((p) => p.file), ['broken.json', 'other.json']);

    // Replacing the file version by a data version removes the old file.
    const look = findCharacter(builtIn, 'ruby').model;
    await saveItem(folder, { ...about, model: look }, undefined, { replace: true });
    assert.equal((await readdir(folder)).includes('robot.glb'), false);
    await removeItem(folder, 'crate');
    await assert.rejects(removeItem(folder, 'dino'), /no saved model/);
    assert.equal(findItem((await readLibrary(folder)).library, 'crate'), undefined);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

const project = (extra = {}, shot = {}) => ({
  version: 2,
  title: 'Library',
  voice: null,
  cast: [
    { id: 'kid', model: 'poppy' },
    { id: 'cop', model: 'officer' },
  ],
  objects: [
    { id: 'seat', prop: 'bench', at: [0, 0, -1] },
    { id: 'letter', prop: 'note', text: 'Be brave', holder: 'cop' },
  ],
  shots: [
    { location: 'square', frames: 90, caption: 'Hello', characters: [{ id: 'kid', at: [-1, 0, 0] }, { id: 'cop', at: [1, 0, 0] }], camera: { type: 'wide' }, events: [], ...shot },
  ],
  ...extra,
});
const at = (data, frame = 45) => evaluate(compile(checkScene(data)), frame);
test('scenes use library characters and props by id, at their own size', () => {
  const snap = at(project({}, { events: [{ do: 'set', target: 'kid', expression: 'love', scale: 2 }] }), 80);
  const [kid, cop] = snap.actors;
  assert.equal(kid.item.id, 'poppy');
  assert.equal(kid.expression, 'love');
  assert.ok(Math.abs(kid.scale - 2 * 0.68) < 1e-9 && Math.abs(cop.scale - 1.1) < 1e-9);
  assert.equal(cop.held[0].item.id, 'note');
  assert.equal(cop.held[0].text, 'Be brave');
  assert.equal(snap.objects[0].item.id, 'bench');
});
test('heads and camera subjects follow the true height', () => {
  const { heads, subjects, camera } = at(project());
  const kid = findCharacter(builtIn, 'poppy');
  const subject = subjects.find((s) => s.id === 'kid');
  assert.equal(subject.scale, 0.68);
  // Project the real middle of her head the way the picture does.
  const [px, py, pz] = camera.position,
    [tx, ty, tz] = camera.target;
  const sub = (a, b) => a.map((v, i) => v - b[i]),
    dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0),
    unit = (a) => a.map((v) => v / Math.hypot(...a)),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const forward = unit(sub([tx, ty, tz], [px, py, pz])),
    right = unit(cross(forward, [0, 1, 0]));
  const d = sub([-1, kid.attach.head[1], 0], [px, py, pz]);
  const y = 0.5 - dot(d, cross(right, forward)) / (2 * dot(d, forward) * Math.tan(Math.PI / 10));
  const box = heads.find((h) => h.id === 'kid');
  assert.ok(Math.abs(y - (box.top + box.bottom) / 2) < 0.25 * (box.bottom - box.top), `${y} ${box.top} ${box.bottom}`);
  assert.ok(box.top > heads.find((h) => h.id === 'cop').bottom - 0.05);
});
test('close-ups of library props use their real size and base', () => {
  const insert = (target, extra) => at(project(extra, { camera: { type: 'insert', target } })).subjects[0];
  const bench = findProp(builtIn, 'bench');
  assert.deepEqual(insert('seat').object.size, bench.size);
  assert.ok(Math.abs(insert('seat').at[1]) < 0.02);
  const note = insert('letter');
  assert.equal(note.object.holder, 'cop');
  assert.deepEqual(note.object.size, findProp(builtIn, 'note').size);
  // Its grip, not its base, is at the hand.
  assert.ok(Math.abs(note.at[1] - (1.55 * 1.1 - 0.06)) < 0.04, 'got ' + note.at[1]);
  const turned = { shape: 'box', size: [2, 1, 1], color: '#a07040', turn: [0, 0, 90], at: [0, 0.5, 0] };
  const pole = insert('pole', { objects: [{ id: 'pole', at: [0, 0, 0], parts: [turned] }] });
  assert.ok(Math.abs(pole.object.size[1] - 2) < 1e-9 && Math.abs(pole.at[1]) < 1e-9);
});
test('footsteps match the drawn strides of small and tall characters', () => {
  for (const [id, stature] of [['kid', 0.68], ['cop', 1.1]]) {
    const walk = { events: [{ do: 'move', who: id, to: [id === 'kid' ? 2 : -2, 0, 0], seconds: 2 }] };
    const data = project({ audio: { effects: true } }, walk);
    const compiled = compile(checkScene(data));
    const steps = cuesFor(compiled.project, []).filter((c) => c.kind === 'thump').map((c) => c.frame);
    assert.equal(steps.length, strides(3 / stature) + 1);
    // On each sound but the first and last frames, both feet are close to the ground.
    for (const frame of steps) {
      const { gait } = evaluate(compiled, frame).actors.find((a) => a.id === id).m;
      assert.ok(Math.max(gait.foot(1).y, gait.foot(-1).y) < 0.05, id + ' ' + frame);
    }
  }
});
test('unknown models are refused in plain words, and never crash a draft', () => {
  const lost = project({ cast: [{ id: 'kid', model: 'dragon' }, { id: 'cop', model: 'officer' }] });
  assert.throws(() => checkScene(lost), /Character kid uses "dragon", which is not in the library/);
  const wrong = project({ objects: [{ id: 'seat', prop: 'poppy', at: [0, 0, 0] }] });
  assert.throws(() => checkScene(wrong), /Object seat uses "poppy", which is not a prop/);
  for (const draft of [lost, wrong]) {
    const snap = evaluate(compile(repair({ ...draft, library: undefined }).project), 10);
    assert.equal(snap.actors.length, 2);
    assert.ok(snap.heads.every((h) => Number.isFinite(h.top)));
  }
  const both = { id: 'x', prop: 'cup', at: [0, 0, 0] };
  assert.throws(() => checkScene(project({ objects: [{ ...both, parts: crate.model.parts }] })), /either parts or prop/);
  assert.throws(() => checkScene(project({ library: [checkItem(crate).item, checkItem(crate).item] })), /share an id/);
});
test("a project's own model wins over a built-in one with the same id or name", () => {
  const own = checkItem({ ...findCharacter(builtIn, 'officer'), id: 'poppy', name: 'Ruby' }).item;
  const prop = checkItem({ ...crate, id: 'bench' }).item;
  const [kid, cop] = at(project({ library: [own, prop] })).actors;
  assert.equal(kid.item.model.look.headwear.kind, 'police');
  assert.equal(kid.scale, 1.1);
  assert.equal(cop.item.name, 'Officer Diaz');
  assert.deepEqual(at(project({ library: [own, prop] })).objects[0].item.size, [1, 0.8, 1]);
  // A prop with a character's id does not take the character away.
  const odd = checkItem({ ...crate, id: 'poppy', name: 'Dino' }).item;
  assert.equal(at(project({ library: [odd] })).actors[0].item.name, 'Poppy');
});
test('old scene objects keep their saved form, so their narration stays current', () => {
  const objects = [{ id: 'box', at: [0, 0, 0], parts: [{ shape: 'box', size: [1, 1, 1], color: '#aabbcc', at: [0, 0, 0] }] }];
  const checked = checkScene(project({ objects }));
  assert.deepEqual(checked.objects, objects);
  assert.equal(audioKey(checked), audioKey(checkScene(JSON.parse(JSON.stringify(checked)))));
});

test('the files delivered with the library match their entries', async () => {
  for (const item of builtIn.filter((i) => i.model.type === 'gltf')) {
    const { size } = inspectModel(await readFile('public/library/' + item.model.file), item.kind);
    size.forEach((v, k) => assert.ok(Math.abs(v - item.size[k]) < 0.02, item.id + ' ' + v + ' ' + item.size[k]));
  }
  for (const id of ['curb_gold', 'emerald_coin', 'gold-chain']) assert.ok(findProp(builtIn, id).attach.neck, id);
});
