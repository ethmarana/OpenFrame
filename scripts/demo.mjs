import { bundle } from '@remotion/bundler';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import long from '../episodes/loop.json' with { type: 'json' };
import film from '../episodes/signal.json' with { type: 'json' };
import { checked, exportMovie } from '../app/export.mjs';
import { retime, FPS } from '../src/timeline.ts';
const seconds = Number(process.argv[2] ?? 30);
if (!Number.isInteger(seconds) || seconds < 5 || seconds > 120) throw Error('Choose 5 to 120 seconds');
const ep = checked(retime(seconds >= 90 ? long : film, seconds * FPS));
await mkdir('output', { recursive: true });
await writeFile('output/demo.json', JSON.stringify(ep, null, 2));
const url = await bundle({ entryPoint: resolve('src/index.tsx'), outDir: resolve('build/reel') });
let last = -1;
await exportMovie(
  ep,
  url,
  resolve('output/demo.mp4'),
  (p) => {
    if (Math.floor(p * 20) > last) console.log((last = Math.floor(p * 20)) * 5 + '%');
  },
  0.5,
);
console.log('Saved output/demo.mp4');
