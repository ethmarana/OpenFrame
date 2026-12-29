// Still pictures of a project, for people and for the assistant that checks its own work.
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
// The middle of every shot in order, twelve to a picture.
export async function shotSheets(project, serveUrl) {
  const cells = await withBrowser((browser) => stills(project, serveUrl, browser, { scale: 0.2 }));
  return Array.from({ length: Math.ceil(cells.length / 12) }, (_, i) => tile(cells.slice(i * 12, i * 12 + 12), Math.min(6, cells.length - i * 12)));
}
