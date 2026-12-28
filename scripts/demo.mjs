import bakery from '../episodes/bakery.json' with { type: 'json' };
const bake = process.argv.includes('--bakery');
import { bundle } from '@remotion/bundler';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import long from '../episodes/loop.json' with { type: 'json' };
import film from '../episodes/signal.json' with { type: 'json' };
import { checked, exportMovie } from '../app/export.mjs';
import { retime, FPS } from '../src/timeline.ts';
import { studioMixer } from '../src/audio/score.mjs';
const narrated = process.argv.includes('--narrated');
const seconds = Number(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 30);
if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120) throw Error('Choose 5 to 120 seconds');
const sample = seconds >= 90 ? long : film;
const source = narrated
  ? {
      ...sample,
      audio: { narrator: 'af_heart', effects: true },
      shots: sample.shots.slice(0, Math.max(1, Math.round(seconds / 3))),
    }
  : sample;
const mix = studioMixer();
const {
  episode: ep,
  words,
  cues,
  wav,
} = await mix(checked(bake ? bakery : retime(source, seconds * FPS)), console.log);
const base = bake ? 'output/bakery' : narrated ? 'output/narrated' : 'output/demo';
await mkdir('output', { recursive: true });
await writeFile(base + '.json', JSON.stringify(ep, null, 2));
if (wav) {
  await writeFile(base + '.wav', wav);
  await writeFile(base + '.timing.json', JSON.stringify({ fps: FPS, words, cues }, null, 2));
}
const url = await bundle({ entryPoint: resolve('src/index.tsx'), outDir: resolve('build/reel') });
let last = -1;
await exportMovie(
  ep,
  url,
  resolve(base + '.mp4'),
  (p) => {
    if (Math.floor(p * 20) > last) console.log((last = Math.floor(p * 20)) * 5 + '%');
  },
  0.5,
  mix,
);
console.log('Saved ' + base + '.mp4');
