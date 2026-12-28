import test from 'node:test';
import assert from 'node:assert/strict';
import { film, long } from './fixtures.mjs';
import { audioKey, checkProject, duration } from '../src/timeline.ts';
import { wordFrame, captionGroups, renderSchema } from '../src/audio/captions.ts';
import { fitSpeech, prepareAudio, shareWords, studioMixer, utterances } from '../src/audio/score.mjs';
import { cuesFor, perFrame } from '../src/audio/effects.mjs';

const shot = { frames: 60, caption: 'Look here!', action: 'jump', camera: 'wide', label: '' };
const story = (shots = [shot], audio = { narrator: 'af_heart', effects: true }) =>
  checkProject({ ...film, shots, audio });
const voice = async () => ({
  pcm: Float32Array.from({ length: 24000 }, (_, i) => 0.8 * Math.sin(i / 10)),
  words: [
    { w: 'Look', s: 0, e: 0.4 },
    { w: 'here!', s: 0.4, e: 1 },
  ],
});
const forbidden = () => {
  throw Error('TTS must stay offline');
};

test('old projects stay silent, empty lines skip synthesis and labels remain visual', async () => {
  for (const ep of [film, long, story([{ ...shot, action: 'idle', caption: '  ', label: 'READ ME' }])]) {
    const score = await prepareAudio(ep, undefined, forbidden);
    assert.deepEqual(score.episode, ep);
    assert.equal(score.wav, null);
    assert.deepEqual(score.words, []);
    assert.deepEqual(score.cues, []);
  }
});
test('project data never supplies derived media, arbitrary voices or custom URLs', () => {
  for (const audio of [
    { speed: 0 },
    { speed: 2 },
    { narrator: '../../path' },
    { fxLevel: -1 },
    { voiceLevel: 2 },
    { captions: 'file' },
    { url: 'file:///x' },
  ]) {
    assert.throws(() => story([shot], audio));
  }
  assert.throws(() => story([{ ...shot, effect: 'file' }]));
  const project = story();
  const track = { file: 'openframe-abc123.wav', words: [] };
  assert.throws(() => checkProject({ ...project, track }));
  assert.throws(() => checkProject({ ...project, preview: { url: 'file:///x' } }));
  assert.throws(() => checkProject({ ...project, voice: 'audio/local.wav' }));
  assert.ok(renderSchema.safeParse({ ...project, track }).success);
  assert.throws(() => renderSchema.parse({ ...project, track: { ...track, file: '../x.wav' } }));
});
test('retiming borrows only spare frames, keeps the runtime and does not mutate input', async () => {
  const ep = story([
    { ...shot, frames: 15 },
    { ...shot, frames: 56 },
    { ...shot, frames: 55, caption: '' },
  ]);
  const lines = [await voice(), await voice(), null];
  const fitted = fitSpeech(ep, lines);
  assert.equal(fitted.shots[0].frames, 36);
  assert.ok(fitted.shots[1].frames >= 36 && fitted.shots[2].frames >= 15);
  assert.equal(duration(fitted), duration(ep));
  assert.equal(ep.shots[0].frames, 15);
  assert.equal(fitSpeech(fitted, lines), fitted);
  await assert.rejects(prepareAudio(story([{ ...shot, frames: 15 }]), undefined, voice), /needs 2s/);
});
test('voice word boundaries follow adjusted cuts and literal silence', async () => {
  const ep = story([{ ...shot, frames: 15 }, { ...shot, caption: '' }, shot]);
  const score = await prepareAudio(ep, undefined, voice);
  assert.equal(score.adjusted, true);
  const { shots } = score.episode;
  assert.equal(score.words.length, 4);
  assert.equal(score.words[0].s, 0.05);
  assert.equal(score.words[2].line, 2);
  assert.equal(score.words[2].s, (shots[0].frames + shots[1].frames) / 30 + 0.05);
  for (const { s, e, line } of score.words) {
    assert.ok(e > s && e <= shots.slice(0, line + 1).reduce((t, v) => t + v.frames, 0) / 30);
  }
});
test('caption chunks break at line, punctuation and gaps, covering every word exactly once', () => {
  const raw = 'I saw the blue moon. It blinked twice'.split(' ');
  const words = raw.map((w, i) => ({ w, line: i === 7 ? 1 : 0, s: i, e: i + (i === 1 ? 0.5 : 0.9) }));
  const chunks = captionGroups(words);
  assert.deepEqual(
    chunks.map((c) => c.group.map((x) => x.w).join(' ')),
    ['I saw', 'the blue moon.', 'It blinked', 'twice'],
  );
  assert.deepEqual(
    chunks.flatMap((c) => c.group),
    words,
  );
  assert.equal(captionGroups(words, true).length, words.length);
  assert.ok(chunks.every((c, i) => !i || c.start >= chunks[i - 1].end));
});
test('effects follow the jump, five foot contacts, location cuts and timed words', () => {
  const shots = [
    shot,
    { ...shot, frames: 90, action: 'walk' },
    { ...shot, action: 'react', scene: 'roof' },
    { ...shot, action: 'wish', effect: 'none' },
    { ...shot, effect: 'ding' },
  ];
  const cues = cuesFor(story(shots), [{ line: 2, w: 'Wow!', s: 5.5 }]);
  assert.deepEqual(
    cues.map((c) => c.kind),
    ['boing', 'thump', ...Array(5).fill('thump'), 'whoosh', 'pop', 'ding'],
  );
  assert.deepEqual(
    cues.map((c) => c.frame),
    [6, 28, 77, 94, 110, 127, 144, 150, 165, 274],
  );
});
test('a selected word anchors the label and cue to its first highlighted frame', () => {
  const ep = story([{ ...shot, cueWord: 1, effect: 'ding' }]);
  const words = [
    { w: 'Look', s: 0.06, e: 0.41, line: 0 },
    { w: 'here!', s: 0.41, e: 0.88, line: 0 },
  ];
  assert.equal(wordFrame(words, 0, 1), 13);
  assert.equal(wordFrame(words, 0, 3), undefined);
  assert.equal(cuesFor(ep, words)[0].frame, 13);
  assert.equal(cuesFor(story([{ ...shot, cueWord: 1 }]), words)[0].kind, 'boing');
  assert.throws(() => story([{ ...shot, cueWord: -1 }]));
});

test('mix is deterministic, bounded stereo PCM with exactly 1600 samples per frame', async () => {
  const ep = story([shot, { ...shot, action: 'wave' }]);
  const result = await prepareAudio(ep, undefined, voice);
  const { wav } = result;
  assert.deepEqual(wav, (await prepareAudio(ep, undefined, voice)).wav);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(24), 48000);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.length, 44 + duration(ep) * perFrame * 4);
  let peak = 0;
  for (let i = 44; i < wav.length; i += 4) {
    const value = wav.readInt16LE(i);
    assert.equal(value, wav.readInt16LE(i + 2));
    peak = Math.max(peak, Math.abs(value));
  }
  assert.ok(peak > 10000 && peak <= Math.ceil(0.95 * 32767));
});
test('effects-only projects work offline at the two minute limit', async () => {
  const project = checkProject({ ...long, audio: { effects: true } });
  const score = await prepareAudio(project, undefined, forbidden);
  assert.equal(score.wav.length, 44 + 120 * 48000 * 4);
  assert.ok(score.cues.length > 0);
  assert.equal(score.words.length, 0);
});
test('reusing the master preserves visual edits and invalidates changed timing or audio', async () => {
  const mix = studioMixer();
  const ep = story([shot], { effects: true });
  const original = await mix(ep);
  const revised = story([{ ...shot, camera: 'pull', actor: 'kit' }], { effects: true, captions: 'off' });
  const result = await mix(revised);
  assert.equal(original.wav, result.wav);
  assert.deepEqual(result.episode, revised);
  for (const patch of [
    { action: 'walk' },
    { frames: 61 },
    { caption: 'changed' },
    { effect: 'none' },
    { cueWord: 1 },
    { scene: 'pines' },
  ])
    assert.notEqual(audioKey(ep), audioKey(story([{ ...shot, ...patch }], ep.audio)));
  for (const patch of [
    { effects: false },
    { narrator: 'am_michael' },
    { voiceLevel: 0.4 },
    { fxLevel: 0.9 },
    { speed: 1.4 },
  ])
    assert.notEqual(audioKey(ep), audioKey(story([shot], { ...ep.audio, ...patch })));
});

test('one sentence runs unbroken across several cuts', async () => {
  const base = { location: 'square', frames: 60, auto: true };
  const project = {
    version: 2,
    title: 'Cuts',
    audio: { narrator: 'af_heart', effects: false },
    cast: [],
    shots: [
      { ...base, caption: 'One two' },
      { ...base, caption: 'three four', continues: true },
      { ...base, caption: 'five six.', continues: true },
      { ...base, caption: 'Next.' },
    ],
  };
  const calls = [];
  const synth = async (text) => {
    calls.push(text);
    const list = text.split(' ');
    return {
      pcm: new Float32Array(24000 * list.length * 0.5).fill(0.1),
      words: list.map((w, i) => ({ w, s: i * 0.5, e: i * 0.5 + 0.4 })),
    };
  };
  const r = await prepareAudio(project, undefined, synth);
  assert.deepEqual(calls, ['One two three four five six.', 'Next.']);
  assert.deepEqual(r.words.map((w) => w.line), [0, 0, 1, 1, 2, 2, 3]);
  // Words keep the spacing of the recording, and each cut lands on a word.
  for (let i = 1; i < 6; i++) assert.ok(Math.abs(r.words[i].s - r.words[i - 1].s - 0.5) < 1e-9);
  let start = 0;
  r.episode.shots.slice(0, 3).forEach((s, i) => {
    const first = r.words.find((w) => w.line === i);
    // The first word is already being spoken on the first frame of its shot.
    if (i) assert.ok(first.s * 30 <= start + 1e-6 && first.s * 30 > start - 1 - 1e-6);
    start += s.frames;
  });
  assert.ok(r.episode.shots.every((s) => s.auto));
  assert.deepEqual((await prepareAudio(r.episode, undefined, synth)).episode, r.episode);
  assert.deepEqual(shareWords(['$3.50 now', 'ok'], [{ w: '$3.50' }, { w: 'now' }, { w: 'ok' }]).map((p) => p.length), [2, 1]);
});

test('a long run of joined shots is recorded in pieces the narrator accepts', () => {
  const caption = (n, end) => 'word '.repeat(n).trim() + end;
  const shots = [caption(20, ','), caption(20, '.'), caption(20, ''), caption(20, ''), caption(20, '.')].map((c, i) => ({
    caption: c,
    continues: i > 0,
  }));
  const groups = utterances({ shots });
  assert.deepEqual(groups, [[0, 1], [2, 3, 4]]);
});
