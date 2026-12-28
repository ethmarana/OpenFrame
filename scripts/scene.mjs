// Render any project file: npm run scene -- episodes/handover.json [--full]
import { bundle } from '@remotion/bundler';
import { mkdir, readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { checked, exportMovie } from '../app/export.mjs';
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--')) ?? 'episodes/handover.json';
const project = checked(JSON.parse(await readFile(file, 'utf8')));
await mkdir('output', { recursive: true });
const out = resolve('output', basename(file, '.json') + '.mp4');
const url = await bundle({ entryPoint: resolve('src/index.tsx'), outDir: resolve('build/reel') });
let last = -1;
await exportMovie(
  project,
  url,
  out,
  (p) => {
    if (Math.floor(p * 5) > last) console.log((last = Math.floor(p * 5)) * 20 + '%');
  },
  args.includes('--full') ? 1 : 0.5,
);
console.log('Saved ' + out);
