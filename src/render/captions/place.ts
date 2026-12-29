import type { SceneShot } from '../../scene/schema.ts';
import { headBoxes, headOf, type Subject } from '../camera.ts';

// Screen boxes run from 0 at the top left to 1 at the bottom right.
export type Box = { left: number; right: number; top: number; bottom: number };
// Phone apps draw their own controls outside this area.
export const SAFE = { top: 0.12, bottom: 0.78 };
export const ASPECT = 9 / 16;

export const centered = (x: number, y: number, w: number, h: number): Box => ({
  left: x - w / 2,
  right: x + w / 2,
  top: y - h / 2,
  bottom: y + h / 2,
});
// The share of `a` that lies under `b`.
export function covered(a: Box, b: Box) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left),
    h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? (w * h) / ((a.right - a.left) * (a.bottom - a.top)) : 0;
}

// The first option that is clear of faces and other text, else the least bad one.
// Covering a face costs more than covering the hair or hat above it.
export function choose<T extends Box>(options: T[], heads: Box[], taken: Box[]): T {
  // Touching other text at all is worse than brushing past a head.
  const clash = (share: number) => (share > 0 ? 1 + share : 0);
  const cost = (option: T) => {
    const faces = heads.map((h) => {
      const brow = h.top + (h.bottom - h.top) * 0.35;
      return covered(option, { ...h, top: brow }) + 0.3 * covered(option, { ...h, bottom: brow });
    });
    return Math.max(0, ...faces) + taken.reduce((n, t) => n + clash(covered(option, t)), 0);
  };
  let best = options[0],
    lowest = Infinity;
  for (const option of options) {
    const c = cost(option);
    if (c < lowest - 0.01) {
      best = option;
      lowest = c;
    }
  }
  return best;
}

// Break text into lines of roughly equal length.
export function wrap(text: string, longest: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const total = words.join(' ').length;
  const lines = Math.max(1, Math.ceil(total / longest));
  for (let width = Math.ceil(total / lines); ; width++) {
    const out: string[] = [];
    for (const w of words) {
      const last = out.at(-1);
      if (last !== undefined && last.length + 1 + w.length <= width) out[out.length - 1] = last + ' ' + w;
      else out.push(w);
    }
    if (out.length <= lines || width >= longest) return out;
  }
}

export const CAPTION = { size: 0.046, width: 0.7, height: 0.056 };
export const COMMENTS = { shown: 3, gap: 0.01, letters: 27, width: 0.79 };
export const commentHeight = (text: string) => 0.05 + 0.026 * Math.max(1, wrap(text, COMMENTS.letters).length);

type Graphic = NonNullable<SceneShot['graphics']>[number];
export type Layout = { caption: Box; label: Box; graphics: Box[] };

// Fixed places for every piece of text in a shot. `heads` holds the heads of the
// whole shot, so nothing moves while the shot runs.
export function layout(heads: (Box & { id?: string })[], graphics: Graphic[], label: string): Layout {
  const taken: Box[] = [];
  const settle = <T extends Box>(options: T[]) => {
    const box = choose(options, heads, taken);
    taken.push(box);
    return box;
  };
  const boxes: Box[] = Array(graphics.length);
  const each = (kind: Graphic['kind'], place: (g: Graphic) => Box) =>
    graphics.forEach((g, i) => {
      if (g.kind === kind) boxes[i] = place(g);
    });

  // Fixed furniture and tall cards first, then the caption, then whatever can move
  // around them.
  // An end card replaces the captions, so it takes the whole safe area.
  each('end-card', () => ({ left: 0.08, right: 0.92, top: SAFE.top, bottom: SAFE.bottom }));
  each('rewind', () => {
    const box = { left: 0.07, right: 0.6, top: SAFE.top, bottom: SAFE.top + 0.045 };
    taken.push(box);
    return box;
  });
  const chip = Math.min(0.8, 0.14 + label.length * 0.042);
  const row = SAFE.top + 0.026;
  const labelBox = label
    ? settle([centered(0.5, row, chip, 0.052), centered(0.5, 0.2, chip, 0.052), centered(0.5, 0.74, chip, 0.052)])
    : centered(0.5, row, chip, 0.052);
  const said = graphics.filter((g) => g.kind === 'comment');
  if (said.length) {
    // Room for the tallest run of cards that is ever up at once.
    const tall = said.map((_, i) =>
      said
        .slice(Math.max(0, i + 1 - COMMENTS.shown), i + 1)
        .reduce((n, g) => n + commentHeight(g.text) + COMMENTS.gap, -COMMENTS.gap),
    );
    const h = Math.max(...tall);
    const at = (top: number) => ({ left: 0.07, right: 0.07 + COMMENTS.width, top, bottom: top + h });
    const box = settle([at(SAFE.top), at(SAFE.top + 0.06), at(SAFE.bottom - h), at(0.62 - h)]);
    each('comment', () => box);
  }
  const line = (y: number) => centered(0.5, y, CAPTION.width, CAPTION.height);
  const caption = settle([line(0.66), line(0.748), line(0.148), line(0.215)]);

  each('counter', () =>
    settle([
      centered(0.5, 0.215, 0.62, 0.17),
      centered(0.5, 0.275, 0.62, 0.14),
      centered(0.5, 0.18, 0.5, 0.115),
      centered(0.27, 0.18, 0.4, 0.115),
      centered(0.73, 0.18, 0.4, 0.115),
      centered(0.27, 0.56, 0.4, 0.115),
      centered(0.5, 0.29, 0.5, 0.11),
    ]),
  );
  each('sound-word', (g) => {
    const w = Math.min(0.72, 0.14 + (g.text.length + g.detail.length) * 0.062);
    return settle(
      [
        [0.5, 0.27],
        [0.5, 0.2],
        [0.36, 0.17],
        [0.64, 0.17],
        [0.5, 0.35],
        [0.36, 0.53],
        [0.62, 0.53],
        [0.5, 0.45],
        [0.42, 0.735],
      ].map(([x, y]) => centered(x, y, w, 0.09)),
    );
  });
  // Beside the head it belongs to, above it where there is room.
  each('sticker', (g) => {
    const w = Math.min(0.5, 0.1 + g.text.length * 0.055);
    const its = heads.filter((h) => h.id !== undefined && h.id === g.on);
    const [left, right, top] = its.length ? [Math.min(...its.map((h) => h.left)), Math.max(...its.map((h) => h.right)), Math.min(...its.map((h) => h.top))] : [0.4, 0.6, 0.35];
    const at = (x: number, y: number) => centered(Math.min(0.95 - w / 2, Math.max(0.05 + w / 2, x)), Math.max(SAFE.top + 0.04, y), w, 0.07);
    return settle([at((left + right) / 2 + 0.1, top - 0.045), at(right + w / 2, top + 0.03), at(left - w / 2, top + 0.03), at(0.75, 0.2), at(0.25, 0.2)]);
  });
  return { caption, label: labelBox, graphics: boxes };
}

// An insert is about its object, so text treats that object like a face.
export function objectBox(camera: Parameters<typeof headBoxes>[0], subject?: Subject): Box[] {
  if (!subject?.object) return [];
  const [wide, tall] = subject.object.size;
  // Reuse the head projection: a ball around the object, at its middle.
  const ball: Subject = { ...subject, scale: Math.max(wide, tall), lift: 0 };
  const rise = headOf({ ...ball, at: [0, 0, 0] }).center[1];
  const [x, y, z] = subject.at;
  return headBoxes(camera, [{ ...ball, at: [x, y + tall / 2 - rise, z] }]);
}

// Which graphics are up. An end card clears everything else off the screen.
export function shown(graphics: Graphic[], startsAt: number[], frame: number) {
  const ending = graphics.some((g, i) => g.kind === 'end-card' && startsAt[i] <= frame);
  return graphics.map((g, i) => startsAt[i] <= frame && (!ending || g.kind === 'end-card'));
}

export const LINE = { leading: 1.22, pad: 0.01, width: 0.76 };
export type FullLine = { lines: string[]; size: number; top: number; height: number };
// The whole caption in one box, for silent videos. It takes the lowest free band
// between heads and other text, and shrinks before it covers either.
export function fullLine(text: string, avoid: Box[]): FullLine {
  const set = (size: number) => {
    const lines = wrap(text, Math.floor((LINE.width * ASPECT) / (size * 0.58)));
    return { lines, size, height: lines.length * size * LINE.leading + 2 * LINE.pad };
  };
  const gap = 0.008;
  const blocks = avoid
    .filter((b) => b.right > 0.08 && b.left < 0.92 && b.bottom > SAFE.top && b.top < SAFE.bottom)
    .sort((a, b) => a.top - b.top);
  const bands: { from: number; to: number }[] = [];
  let from = SAFE.top;
  for (const b of blocks) {
    if (b.top - gap > from) bands.unshift({ from, to: b.top - gap });
    from = Math.max(from, b.bottom + gap);
  }
  if (from < SAFE.bottom) bands.unshift({ from, to: SAFE.bottom });
  const start = 0.029,
    least = 0.016;
  for (const { from, to } of bands)
    for (let size = start; size >= least - 1e-9; size -= 0.001) {
      const box = set(size);
      if (box.height <= to - from + 1e-9) return { ...box, top: to - box.height };
    }
  // Nowhere fits: run past the safe area at the bottom rather than over a face.
  const box = set(least);
  return { ...box, top: Math.min(Math.max(from, SAFE.bottom - box.height), 0.98 - box.height) };
}
