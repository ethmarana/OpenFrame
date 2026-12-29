// Still pictures of a project, for people and for the assistant that checks its own work.
import { looksAt } from '../src/ai/watch.mjs';
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer';
import { tile } from '../scripts/png.mjs';
import { checkScene } from '../src/scene/project.ts';

const chromiumOptions = { gl: process.platform === 'linux' ? 'swangle' : 'angle' };
export async function withBrowser(work) {
  const browser = await openBrowser('chrome', { chromiumOptions });
  try {
    return await work(browser);
  } finally {
    await browser.close({ silent: true });
  }
}
// Evenly spaced stand-ins for narration, so timed captions show without audio.
function wordsFor(project) {
  let begin = 0;
  return project.shots.flatMap((shot, line) => {
    const list = shot.caption.split(/\s+/).filter(Boolean),
      step = shot.frames / 30 / Math.max(1, list.length);
    const timed = list.map((w, i) => ({ line, w, s: begin + i * step, e: begin + (i + 0.95) * step }));
    begin += shot.frames / 30;
    return timed;
  });
}
export const middles = ({ shots }) => {
  let at = 0;
  return shots.map((s) => (at += s.frames) - Math.ceil(s.frames / 2));
};
// PNG files, one per frame; the middle of every shot unless `frames` says otherwise.
export async function stills(project, serveUrl, browser, { frames, scale = 0.3 } = {}) {
  const words = wordsFor(project);
  const spoken = words.length && project.audio && project.audio.narrator !== 'off';
  const inputProps = spoken ? { ...project, track: { file: 'openframe-0.wav', words } } : project;
  const shared = { serveUrl, inputProps, chromiumOptions, puppeteerInstance: browser };
  const composition = await selectComposition({ ...shared, id: 'Reel' });
  const out = [];
  for (const frame of frames ?? middles(inputProps)) out.push((await renderStill({ ...shared, composition, frame, scale })).buffer);
  return out;
}

// Library entries side by side, seen from their left above and from their right below.
export async function modelSheet(items, serveUrl) {
  const props = items.filter((i) => i.kind === 'prop'),
    people = items.filter((i) => i.kind === 'character');
  const views = [25, 215];
  const objects = props.flatMap((p, i) => views.map((facing, v) => ({ id: 'p' + i + 'v' + v, prop: p.id, at: [0, 0, 0], location: 'park', facing })));
  const shots = views.flatMap((facing, v) =>
    items.map((item) => {
      const mine = item.kind === 'prop' ? 'p' + props.indexOf(item) + 'v' + v : 'c' + people.indexOf(item);
      return {
        location: 'park',
        mood: 'sunny',
        frames: 30,
        characters: item.kind === 'character' ? [{ id: mine, at: [0, 0, 0], facing }] : [],
        camera: { type: item.kind === 'prop' ? 'insert' : 'wide', target: mine },
        events: objects.map((o) => ({ do: 'set', target: o.id, visible: o.id === mine })),
      };
    }),
  );
  const project = { version: 2, title: 'Models', characterStyle: 'town', cast: people.map((p, i) => ({ id: 'c' + i, model: p.id })), library: items, objects, shots };
  return withBrowser(async (browser) => tile(await stills(checkScene(project), serveUrl, browser, { scale: 0.25 }), items.length));
}
// Six moments of every move, one row each.
async function moveSheet(moves, items, serveUrl) {
  const objects = moves.flatMap((m, i) => (m.who === 'object' ? [{ id: 'o' + i, prop: m.prop ?? 'gift', at: [0, 0, 0], location: 'park', facing: 20 }] : []));
  const shots = moves.map((m, i) => {
    const mine = 'o' + i;
    return {
      location: 'park',
      mood: 'sunny',
      frames: Math.max(12, Math.min(300, Math.round(m.seconds * 30) + 1)),
      characters: m.who === 'character' ? [{ id: 'c' + i, at: [0, 0, 0], facing: 25 }] : [],
      camera: { type: 'wide', target: m.who === 'object' ? mine : 'c' + i },
      events: [...objects.map((o) => ({ do: 'set', target: o.id, visible: o.id === mine })), m.who === 'object' ? { do: 'play', object: mine, move: m.id } : { do: 'perform', who: 'c' + i, move: m.id }],
    };
  });
  const project = checkScene({ version: 2, title: 'Moves', characterStyle: 'town', cast: [{ id: 'c', model: 'dino' }, ...moves.map((_, i) => ({ id: 'c' + i, model: 'dino' }))], ...(items.length ? { library: items } : {}), moves, objects, shots });
  let begin = 0;
  const frames = project.shots.flatMap((s) => {
    const at = begin;
    begin += s.frames;
    return [0.04, 0.2, 0.4, 0.6, 0.8, 0.96].map((u) => at + Math.round(u * (s.frames - 1)));
  });
  return withBrowser(async (browser) => tile(await stills(project, serveUrl, browser, { frames, scale: 0.18 }), 6));
}
// What the maker looks at: its models, and its moves. `library` has what these need.
export async function makerSheets(items, moves, serveUrl, library = []) {
  const needed = new Set(moves.map((m) => m.prop));
  const saved = library.filter((i) => needed.has(i.id) && i.source.origin !== 'built-in' && !items.some((x) => x.id === i.id));
  return {
    models: items.length ? await modelSheet(items, serveUrl) : undefined,
    moves: moves.length ? await moveSheet(moves, [...items, ...saved], serveUrl) : undefined,
  };
}
// The middle of every shot in order, twelve to a picture.
export async function shotSheets(project, serveUrl) {
  const cells = await withBrowser((browser) => stills(project, serveUrl, browser, { scale: 0.2, frames: looksAt(project).flat() }));
  return Array.from({ length: Math.ceil(cells.length / 12) }, (_, i) => tile(cells.slice(i * 12, i * 12 + 12), Math.min(6, cells.length - i * 12)));
}
