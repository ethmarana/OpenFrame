// Look at a project without rendering a video.
//   npm run sheet -- [file.json] [--frames=10,40] [--scale=0.3]   contact sheet
//   npm run compare -- --save     remember how the test projects look now
//   npm run compare               render them again and show what changed
import { bundle } from '@remotion/bundler';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { stills, withBrowser } from '../app/pictures.mjs';
import { tile } from './png.mjs';
import { checkAny } from '../src/scene/project.ts';

const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith('--' + name + '='))?.split('=')[1];
const compare = args.includes('--compare');
const files = args.filter((a) => !a.startsWith('--'));
const scale = Number(option('scale') ?? (compare ? 0.2 : 0.3));
const base = resolve('output/sheets');
mkdirSync(base, { recursive: true });

const bundled = resolve('output/sheet-bundle');
const serveUrl = await bundle({ entryPoint: resolve('src/index.tsx'), outDir: bundled });
async function drawn(browser, file) {
  const project = checkAny(JSON.parse(readFileSync(file, 'utf8')));
  const frames = option('frames')?.split(',').map(Number);
  const list = await stills(project, serveUrl, browser, { frames, scale });
  return list.map((buffer, i) => ({ name: basename(file, '.json') + (frames ? '-frame' + frames[i] : '-shot' + String(i + 1).padStart(2, '0')), buffer }));
}
function sheet(cells, out, columns) {
  writeFileSync(out, tile(cells.map((c) => c.buffer), columns));
  console.log('In order, ' + columns + ' per row: ' + cells.map((c) => c.name).join(', '));
  console.log('Saved ' + out);
}

try {
  await withBrowser(async (browser) => {
  if (compare) {
    const kept = resolve('output/compare-base');
    const save = args.includes('--save');
    if (save) rmSync(kept, { recursive: true, force: true });
    mkdirSync(kept, { recursive: true });
    const changed = [];
    let total = 0;
    const seen = new Set();
    for (const file of files.length ? files : ['episodes/story.json', 'episodes/handover.json', 'tests/version1.json'])
      for (const still of await drawn(browser, file)) {
        total++;
        seen.add(still.name + '.png');
        const path = kept + '/' + still.name + '.png';
        if (save) writeFileSync(path, still.buffer);
        else if (!existsSync(path)) changed.push({ ...still, name: still.name + ' new' }, { ...still, name: '(same)' });
        else {
          const before = readFileSync(path);
          if (!before.equals(still.buffer))
            changed.push({ name: still.name + ' before', buffer: before }, { name: still.name + ' after', buffer: still.buffer });
        }
      }
    if (!save && !files.length)
      for (const name of readdirSync(kept)) if (!seen.has(name)) console.log('Gone: ' + name);
    if (save) console.log('Saved ' + total + ' stills to compare against.');
    else if (changed.length) sheet(changed, base + '/changes.png', 8);
    else console.log('All ' + total + ' stills are identical.');
  } else {
    for (const file of files.length ? files : ['episodes/story.json']) {
      const cells = await drawn(browser, file);
      sheet(cells, base + '/' + basename(file, '.json') + '.png', Math.min(6, cells.length));
    }
  }
  });
} finally {
  rmSync(bundled, { recursive: true, force: true });
}
