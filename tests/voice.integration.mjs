// Explicit opt-in integration test. The first run fetches the model and both voices.
import assert from 'node:assert/strict';
import long from '../episodes/loop.json' with { type: 'json' };
import { prepareAudio } from '../src/audio/score.mjs';
import { speak } from '../src/audio/kokoro.mjs';
import { duration, FPS } from '../src/timeline.ts';
import { captionGroups } from '../src/audio/captions.ts';

const data = await prepareAudio(
  { ...long, audio: { narrator: 'af_heart', effects: true } },
  console.log,
);
assert.equal(duration(data.episode), 120 * FPS);
assert.equal(data.wav.length, 44 + 120 * 48000 * 4);
assert.ok(data.cues.length > 0);
assert.equal(captionGroups(data.words).flatMap((g) => g.group).length, data.words.length);
let frame = 0;
for (const [line, shot] of data.episode.shots.entries()) {
  let prev = frame / FPS;
  frame += shot.frames;
  const words = data.words.filter((w) => w.line === line);
  assert.equal(words.length > 0, Boolean(shot.caption.trim()), 'Missing words on shot ' + (line + 1));
  for (const { s, e, w } of words) {
    assert.ok(s >= prev && e > s && e <= frame / FPS, 'Out of sync on shot ' + (line + 1) + ' at ' + w);
    prev = e;
  }
}
console.log(data.words.length + ' timed words, ' + data.cues.length + ' cues across 120s');
for (const narrator of ['af_heart', 'am_michael']) {
  const { pcm, words } = await speak('Hello, Open Frame!', { narrator, speed: 1.1 }, console.log);
  assert.equal(words.length, 3);
  assert.ok(pcm.some((x) => x > 0.1) && pcm.every((x) => Math.abs(x) < 1));
  console.log('Speech verified for ' + narrator);
}
