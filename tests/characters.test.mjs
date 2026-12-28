import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brims, hairline, hairOf, styleLocks, underHat } from '../src/characters/hair.ts';
import { drawFace } from '../src/characters/face.ts';
import { faceExpressions, hairStyles, lookSchema } from '../src/characters/look.ts';
import { cast } from '../src/library/characters.ts';
import { expressions } from '../src/scene/schema.ts';

const plain = (style, extra) =>
  lookSchema.parse({
    skin: '#f0c090',
    hair: { style, ...extra },
    top: { style: 'tee', color: '#336699' },
    bottoms: { style: 'trousers', color: '#333344' },
  });
test('every hair style makes a finite, repeatable mesh of sensible size', () => {
  for (const style of hairStyles) {
    const g = hairOf(plain(style));
    const p = g.attributes.position.array;
    assert.ok(p.every(Number.isFinite), style);
    assert.ok(g.attributes.normal.array.every(Number.isFinite), style);
    assert.deepEqual(hairOf(plain(style)).attributes.position.array, p, style);
    assert.ok(g.index.count / 3 < 22000, style + ' ' + g.index.count / 3);
    assert.equal(g.index.count > 0, style !== 'bald');
  }
});
test('hair covers the crown and stays off the eyes', () => {
  for (const style of hairStyles) {
    const low = hairline(style);
    if (low && style !== 'fringe') assert.ok(low(0) <= 0.31 && low(Math.PI) < -0.1, style);
    for (const { path } of styleLocks(style)) {
      const [x, y, z] = path(1);
      // The drawn eyes sit near y -0.05, within 0.22 of the middle.
      assert.ok(!(z > 0.4 && Math.abs(x) < 0.2 && y < 0.03), style + ' ' + [x, y, z]);
    }
  }
});
test('hats cover the hair above their edge', () => {
  for (const [hat, brim] of Object.entries(brims))
    for (const style of hairStyles)
      for (const { path } of styleLocks(style, 1.4, 1.5, brim))
        for (let u = 0; u <= 1; u += 0.05) {
          const [x, y, z] = path(u);
          if (y > brim + 0.01) assert.ok(y < brim + 0.12 && Math.hypot(x, z) < 0.65, [hat, style, x, y, z].join(' '));
        }
});
test('long hair lies over a hood', () => {
  const look = plain('long');
  const p = hairOf({ ...look, top: { ...look.top, style: 'hoodie' } }).attributes.position.array;
  // The hood reaches 0.78 behind the middle, below the neck.
  for (let i = 0; i < p.length; i += 3)
    if (p[i + 1] < -0.56 && p[i + 1] > -1 && p[i + 2] < 0) assert.ok(p[i + 2] < -0.75, String(p[i + 2]));
});
test("Dino's hair is short: it ends above the shoulders", () => {
  const p = underHat(() => 0.3, '#111111').attributes.position.array;
  let low = 0;
  for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]);
  assert.ok(low > -0.42, String(low));
});
test('characters are checked data', () => {
  for (const { id, look } of cast) assert.ok(lookSchema.safeParse(look).success, id);
  const { look } = cast[0];
  for (const bad of [{ ...look, skin: 'red' }, { ...look, script: 'x' }, { ...look, hair: { style: 'laser' } }, { ...look, height: 9 }])
    assert.equal(lookSchema.safeParse(bad).success, false);
});
test('every expression draws a different face, and scenes keep their names', () => {
  for (const name of expressions) assert.ok(faceExpressions.includes(name), name);
  globalThis.Path2D ??= class {
    calls = [];
    moveTo(...a) { this.calls.push(a); }
    quadraticCurveTo(...a) { this.calls.push(a); }
    bezierCurveTo(...a) { this.calls.push(a); }
  };
  const draw = (expression, extra) => {
    const calls = [];
    const c = new Proxy({}, {
      get: (_, k) => (...a) => calls.push([k, ...a.map((v) => v?.calls ?? v)]),
      set: (_, k, v) => calls.push([k, v]) > 0,
    });
    const state = { expression, open: 0, blink: false, gaze: 0, surprise: 0, dance: 0, ...extra };
    drawFace(c, { look: plain('short').face, ...state });
    const text = JSON.stringify(calls);
    assert.equal(/null/.test(text), false, expression);
    return text;
  };
  const faces = faceExpressions.map((e) => draw(e));
  assert.equal(new Set(faces).size, faceExpressions.length);
  for (const e of faceExpressions) {
    if (e !== 'surprised') assert.notEqual(draw(e), draw(e, { open: 0.8 }), e + ' cannot talk');
    assert.equal(draw(e, { open: 0.4 }), draw(e, { open: 0.4 }));
  }
});

test('Sophie keeps her ringlets, green irises and tiered dress on the Town rig', () => {
  const look = lookSchema.parse(cast.find(({ id }) => id === 'sophie').look);
  assert.equal(look.hair.style, 'ringlets');
  assert.equal(look.face.iris, '#43865a');
  assert.equal(look.top.style, 'sundress');
  assert.equal(look.bottoms.ruffles, true);
  const hair = hairOf(look);
  hair.computeBoundingBox();
  assert.ok(hair.boundingBox.min.y < -1.4);
  hair.dispose();
});
