import { test } from 'node:test';
import assert from 'node:assert/strict';
import sample from '../episodes/bakery.json' with { type: 'json' };
import { episodeSchema, audioKey } from '../src/timeline.ts';
import { STEP_FRAMES, STRIDE, treadmillGait, earnings } from '../src/animation/treadmill.ts';
import { cuesFor } from '../src/audio/effects.mjs';
const ep = episodeSchema.parse(sample);
test('Town and Classic project settings survive reloading', () => {
  assert.equal(ep.audio.captions, 'bubble');
  assert.equal(ep.characterStyle, 'town');
  assert.equal(episodeSchema.parse({ ...ep, characterStyle: 'classic' }).characterStyle, 'classic');
  assert.throws(() => episodeSchema.parse({ ...ep, characterStyle: 'missing' }));
});
test('the treadmill foot stays on the moving belt until the next contact', () => {
  for (let i = 0; i < STEP_FRAMES * 4; i++) {
    const side = Math.floor(i / STEP_FRAMES) % 2 ? -1 : 1;
    const here = treadmillGait(i).foot(side),
      next = treadmillGait(i + 1).foot(side);
    assert.equal(here.y, 0);
    assert.ok(Math.abs(here.z - next.z - STRIDE / STEP_FRAMES) < 1e-8);
  }
});
test('dollar counter changes on the frame of the first footfall and chime', () => {
  const f = STEP_FRAMES;
  const first = ep.shots[0];
  assert.equal(earnings(first.label, f - 1).amount, '$1,245');
  assert.equal(earnings(first.label, f).amount, '$1,246');
  assert.equal(earnings('GO', f), null);
  const single = { ...ep, shots: [first] };
  const plain = { ...ep, shots: [{ ...first, label: 'GO' }] };
  assert.deepEqual(
    cuesFor(single, [])
      .filter((c) => c.frame === f)
      .map((c) => c.kind)
      .sort(),
    ['ding', 'thump'],
  );
  assert.equal(
    cuesFor(plain, []).some((c) => c.kind === 'ding'),
    false,
  );
  assert.notEqual(audioKey(single), audioKey(plain));
});
