import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Euler, Matrix4, Vector3 } from 'three';
import { brims, drape, hairline, hairOf, styleLocks, underHat } from '../src/characters/hair.ts';
import { inSkirt, layOver, overLap, skirtMesh } from '../src/characters/cloth.ts';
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
    assert.ok(g.index.count / 3 < (style === 'ringlets' ? 40000 : 22000), style + ' ' + g.index.count / 3);
    assert.equal(g.index.count > 0, style !== 'bald');
  }
});
test('hair covers the crown and stays off the eyes', () => {
  for (const style of hairStyles) {
    const low = hairline(style);
    if (low && style !== 'fringe') assert.ok(low(0) <= (style === 'ringlets' ? 0.41 : 0.31) && low(Math.PI) < -0.1, style);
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
  const draw = (expression, extra, face = {}) => {
    const calls = [];
    const c = new Proxy({}, {
      get: (_, k) => (...a) => {
        calls.push([k, ...a.map((v) => v?.calls ?? v)]);
        return { addColorStop: (...stop) => calls.push(stop) };
      },
      set: (_, k, v) => calls.push([k, v]) > 0,
    });
    const state = { expression, open: 0, blink: false, gaze: 0, surprise: 0, dance: 0, ...extra };
    drawFace(c, { look: { ...plain('short').face, ...face }, ...state });
    const text = JSON.stringify(calls);
    assert.equal(/null/.test(text), false, expression);
    return text;
  };
  for (const face of [{}, { iris: '#7f9c82', lashes: true, brows: 'thin' }]) {
    const faces = faceExpressions.map((e) => draw(e, {}, face));
    assert.equal(new Set(faces).size, faceExpressions.length);
    assert.notEqual(draw('neutral', { blink: true }, face), draw('neutral', {}, face));
    for (const e of faceExpressions) {
      if (e !== 'surprised' || face.iris) assert.notEqual(draw(e, {}, face), draw(e, { open: 0.8 }, face), e + ' cannot talk');
      assert.equal(draw(e, { open: 0.4 }, face), draw(e, { open: 0.4 }, face));
    }
  }
});

test('Sophie keeps her long curls, gray-green eyes and tiered dress on the Town rig', () => {
  const look = lookSchema.parse(cast.find(({ id }) => id === 'sophie').look);
  assert.equal(look.hair.style, 'ringlets');
  assert.ok(look.face.iris && look.face.lashes);
  assert.equal(look.top.style, 'sundress');
  assert.equal(look.bottoms.ruffles, true);
  const hair = hairOf(look);
  hair.computeBoundingBox();
  assert.ok(hair.boundingBox.min.y < -1.6);
  // Curls lie on the chest and back. The torso is half a unit deep on each side.
  const p = hair.attributes.position.array;
  for (let i = 0; i < p.length; i += 3)
    if (p[i + 1] < -0.6 && Math.abs(p[i]) < 0.8) assert.ok(Math.abs(p[i + 2]) > 0.5 / look.head - 0.005, [p[i], p[i + 1], p[i + 2]].join());
  hair.dispose();
});
test('long curls stay on the body when the head turns, in any order of frames', () => {
  const hair = hairOf(plain('ringlets'));
  const p = hair.attributes.position.array;
  const rest = { p: Float32Array.from(p), n: Float32Array.from(hair.attributes.normal.array) };
  const arms = [-1, 1].map((side) => ({ swing: 0, spread: 0.09 * side, shift: [0, 0, 0], side }));
  const at = (turn, a = arms) => (drape(hair, rest, 1, turn, a), Float32Array.from(p));
  const still = at([0, 0, 0]);
  const turned = at([0.1, 0.6, 0.1]);
  assert.ok(turned.every(Number.isFinite));
  assert.deepEqual(at([0, 0, 0]), still);
  // Turned by the head group, the low ends come back to where they hung.
  const [sin, cos] = [Math.sin(0.6), Math.cos(0.6)];
  const yawed = at([0, 0.6, 0]);
  for (let i = 0; i < p.length; i += 3)
    if (rest.p[i + 1] < -0.8) assert.ok(Math.hypot(cos * yawed[i] + sin * yawed[i + 2] - still[i], cos * yawed[i + 2] - sin * yawed[i] - still[i + 2]) < 1e-4);
  const crossed = at([0, 0, 0], [arms[0], { swing: -1.2, spread: -0.5, shift: [0, 0, 0], side: 1 }]);
  assert.ok(crossed.some((v, i) => Math.abs(v - still[i]) > 0.02));
});
test('a bun is closed on top', () => {
  const hair = hairOf(plain('bun'));
  const p = hair.attributes.position.array;
  // The knot sits at x 0, z -0.42; a filled middle reaches almost to its highest point.
  let top = -9, middle = -9;
  for (let i = 0; i < p.length; i += 3) {
    const away = Math.hypot(p[i], p[i + 2] + 0.42);
    if (away < 0.3) top = Math.max(top, p[i + 1]);
    if (away < 0.05) middle = Math.max(middle, p[i + 1]);
  }
  assert.ok(middle > top - 0.06, [middle, top].join());
});
test('a tiered skirt stays outside a raised knee, and covers the lap on a seat', () => {
  const g = skirtMesh(1.02, 0.28, true);
  const p = g.attributes.position.array;
  const rest = Float32Array.from(p);
  const knee = [0.5, -0.75, 0.7];
  layOver(g, rest, 1, [[[0.5, 0, 0], knee, [0.5, -1.9, 0.3]], [[-0.5, 0, 0], [-0.5, -1, 0], [-0.5, -2, 0]]]);
  // No cloth on the front of the skirt lies inside the thigh, a block 0.99 thick.
  const long = Math.hypot(knee[1], knee[2]),
    way = [knee[1] / long, knee[2] / long];
  let buried = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (Math.abs(p[i] - 0.5) > 0.45 || rest[i + 2] < 0.3) continue;
    const along = p[i + 1] * way[0] + p[i + 2] * way[1],
      out = p[i + 2] * way[0] - p[i + 1] * way[1];
    if (along > 0.3 && along < long && Math.abs(out) < 0.49) buried = Math.max(buried, 0.49 - Math.abs(out));
  }
  assert.ok(buried === 0, 'cloth is ' + buried + ' inside the leg');
  layOver(g, rest, 1, []);
  assert.deepEqual(p, rest);
});
test('on any seat a tiered skirt lies flat on the thighs and falls over the knees', () => {
  const half = 0.4925; // of a leg, which is a square block
  const poses = [];
  for (const lean of [-0.2, 0, 0.35, 0.6]) // rocking back, upright, typing, bent over
    for (const down of [-0.35, 0, 0.2]) // knees above the hips on a low seat, below on a high one
      for (const tuck of [-0.3, 0, 0.25]) // shins under or before the knees
        for (const yaw of [0, 0.4]) poses.push({ lean, down, tuck, yaw }); // turned to point at something
  for (const { lean, down, tuck, yaw } of poses) {
    const name = [lean, down, tuck, yaw].join();
    const legs = [-0.5, 0.5].map((x) => {
      const knee = [x, -Math.sin(down), Math.cos(down)];
      return [[x, 0, 0], knee, [x, knee[1] - Math.cos(tuck), knee[2] + Math.sin(tuck)]];
    });
    // Into the turned torso and the skirt, as the body does it.
    const body = new Matrix4().makeRotationFromEuler(new Euler(lean, yaw, 0)),
      back = body.clone().transpose();
    const [lap, hem] = [Math.PI / 2 - down + lean, -0.86];
    const own = legs.map((leg) =>
      leg.map((q) => {
        const v = new Vector3(...q).applyMatrix4(back);
        return [v.x, ...inSkirt(lap, hem)(v.y - 0.989, v.z)];
      }),
    );
    const g = skirtMesh(1.02, 0.28, true);
    overLap(g, 1, own, inSkirt(lap, hem), 1);
    const p = g.attributes.position.array;
    assert.ok(p.every(Number.isFinite), name);
    let [cut, high, over] = [0, 0, 0];
    for (let i = 0; i < p.length; i += 3) {
      // And back out to where the legs are.
      const [cos, sin] = [Math.cos(lap), Math.sin(lap)];
      const v = new Vector3(p[i], cos * p[i + 1] + sin * p[i + 2] + hem + 0.989, cos * p[i + 2] - sin * p[i + 1]).applyMatrix4(body);
      const [thigh, shin] = [0, 1].map((n) => {
        const [, a1, a2] = legs[0][n],
          [, b1, b2] = legs[0][n + 1];
        const [w1, w2] = [b1 - a1, b2 - a2]; // of length 1
        return { along: (v.y - a1) * w1 + (v.z - a2) * w2, out: (v.y - a1) * w2 - (v.z - a2) * w1 };
      });
      for (const { along, out } of [thigh, shin]) if (along > 0 && along < 1) cut = Math.max(cut, Math.min(half - Math.abs(out), 0.5 + half - Math.abs(v.x)));
      if (thigh.along < 1) high = Math.max(high, thigh.out - half);
      if (Math.abs(shin.out) > half) over = Math.max(over, shin.along);
    }
    assert.ok(cut < 0.02, name + ' cuts ' + cut);
    assert.ok(high < 0.14, name + ' rises ' + high);
    assert.ok(over > 0.35, name + ' falls ' + over);
  }
});
