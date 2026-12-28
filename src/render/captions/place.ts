import type { SceneShot } from '../../scene/schema.ts';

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
export function layout(heads: Box[], graphics: Graphic[], label: string): Layout {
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
  return { caption, label: labelBox, graphics: boxes };
}
