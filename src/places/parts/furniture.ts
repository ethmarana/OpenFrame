import { z } from 'zod';
import type { Builder } from '../builder.ts';
import { shade } from '../builder.ts';
import { color, count, flag, length, part, seq, sides } from './define.ts';

export const spines = ['#a63d3a', '#2f5d7c', '#e0b04a', '#3f7350', '#6b4a7d', '#d9d2c0', '#23314d', '#c96f3b', '#7f9fa6'];
// A row of upright books with a leaning one now and then.
export function books(b: Builder, w: number, at: [number, number, number], tall = 0.62, fill = 1) {
  let x = -w / 2;
  while (x < w / 2 - 0.12) {
    const t = b.rand.between(0.07, 0.15),
      h = tall * b.rand.between(0.72, 1);
    if (x + t > w / 2) break;
    if (b.rand() < fill) {
      const tint = b.rand.pick(spines);
      b.box('satin', tint, [t - 0.008, h, 0.42], [at[0] + x + t / 2, at[1], at[2]]);
      if (!b.low && b.rand.chance(0.5)) b.box('satin', '#e8d9a8', [t - 0.004, 0.035, 0.424], [at[0] + x + t / 2, at[1] + h * 0.76, at[2]]);
      x += t;
    } else x += b.rand.between(0.2, 0.5);
  }
}
// Tall things along a wall would shade the whole room from the light outside it.
const tallOnWall = (b: Builder) => void (b.shell = b.layer !== 'main');
const legs = (b: Builder, tint: string, w: number, d: number, h: number, t = 0.12, metal = false) => {
  for (const x of sides) for (const zed of sides) b.box(metal ? 'metal' : 'wood', tint, [t, h, t], [x * (w / 2 - t), 0, zed * (d / 2 - t)]);
};
// Everyday things for tops of tables and shelves.
export const thing = (b: Builder, kind: string, at: [number, number, number]) =>
  b.small(() => b.put(at, 0, () => {
    const tint = b.rand.pick(['#d9544d', '#3f7fae', '#e6b84c', '#5b9a68', '#efe9dc', '#7a5b93']);
    if (kind === 'mug') {
      b.tube('satin', tint, [0.12, 0.11, 0.25], [0, 0, 0], { seg: 24 });
      b.tube('paint', '#4a2c1c', [0.1, 0.1, 0.01], [0, 0.246, 0], { seg: 24 });
      const loop = (k: number): [number, number, number] => [0.105 + 0.085 * Math.sin((k / 6) * Math.PI), 0.125 + 0.07 * Math.cos((k / 6) * Math.PI), 0];
      if (!b.low) for (const k of seq(6)) b.rod('satin', tint, loop(k), loop(k + 1), 0.02, 0.02, 6);
    } else if (kind === 'plate') {
      b.tube('satin', '#f7f5ee', [0.34, 0.22, 0.05], [0, 0, 0], { seg: 24 });
    } else if (kind === 'bowl') {
      b.tube('wood', '#9a6337', [0.42, 0.26, 0.2], [0, 0, 0], { seg: 20 });
      for (const [i, c] of ['#d4392f', '#e9a531', '#7fae3b', '#d4392f', '#e9762f'].entries())
        b.ball('satin', c, [0.15, 0.14, 0.15], [Math.cos(i * 1.5) * 0.18, 0.27 + (i === 4 ? 0.12 : 0), Math.sin(i * 1.5) * 0.18]);
    } else if (kind === 'books') {
      let y = 0;
      for (const i of seq(3)) {
        const h = b.rand.between(0.08, 0.14);
        b.put([0, y, 0], b.rand.between(-18, 18), () => {
          b.box('satin', spines[(i * 4 + Math.floor(b.rand() * 9)) % 9], [0.62, h, 0.44], [0, 0, 0]);
          b.box('paint', '#f2ecdc', [0.58, h - 0.03, 0.44], [0.03, 0.015, 0.012]);
        });
        y += h;
      }
    } else if (kind === 'papers') {
      for (const i of seq(3)) b.box('paint', i % 2 ? '#fdfcf6' : '#eceae0', [0.52, 0.012, 0.7], [i * 0.05, i * 0.013, i * 0.03], { rot: [0, i * 9 - 8, 0] });
    } else if (kind === 'laptop') {
      b.box('metal', '#8d939b', [0.86, 0.04, 0.58], [0, 0, 0.1], { bevel: 0.015 });
      b.box('paint', '#33373e', [0.74, 0.01, 0.28], [0, 0.036, 0.02]);
      b.box('metal', '#8d939b', [0.86, 0.56, 0.03], [0, 0.04, -0.2], { rot: [-14, 0, 0], bevel: 0.01 });
      b.print({ kind: 'screen', theme: 'desktop', seed: b.rand.int(0, 3) }, [0.8, 0.48], [0, 0.315, -0.25], [-14, 0, 0], 'screen');
    } else if (kind === 'monitor') {
      b.box('paint', '#23262d', [0.5, 0.04, 0.3], [0, 0, 0]);
      b.box('paint', '#23262d', [0.1, 0.3, 0.08], [0, 0, -0.04]);
      b.box('satin', '#23262d', [1.35, 0.85, 0.09], [0, 0.26, 0], { bevel: 0.02 });
      b.print({ kind: 'screen', theme: b.rand.pick(['desktop', 'code', 'chart'] as const), seed: b.rand.int(0, 9) }, [1.25, 0.74], [0, 0.69, 0.05], undefined, 'screen');
      b.box('satin', '#33373e', [0.95, 0.04, 0.32], [0, 0, 0.46], { bevel: 0.01 });
    } else if (kind === 'plant') {
      b.tube('satin', '#c67a4c', [0.2, 0.15, 0.3], [0, 0, 0], { seg: 14 });
      leaves(b, 0.3, 14, 0.42);
    } else if (kind === 'flowers') {
      b.tube('satin', '#8fb7c4', [0.1, 0.15, 0.4], [0, 0, 0], { seg: 14 });
      for (const i of seq(6)) {
        const [x, zed] = [Math.cos(i * 1.05) * 0.17, Math.sin(i * 1.05) * 0.17],
          y = 0.62 + (i % 3) * 0.09;
        b.rod('paint', '#5b8a43', [0, 0.35, 0], [x, y, zed], 0.012, 0.012, 4);
        b.ball('paint', ['#f0759a', '#f7d154', '#ffffff'][i % 3], [0.09, 0.07, 0.09], [x, y, zed], { detail: 1 });
      }
    } else if (kind === 'pencils') {
      b.tube('satin', tint, [0.11, 0.11, 0.24], [0, 0, 0], { seg: 12, open: true });
      for (const i of seq(4)) b.rod('paint', ['#e9b93e', '#d4493f', '#3e7fae', '#4d9b61'][i], [0, 0.02, 0], [Math.cos(i * 1.6) * 0.12, 0.42, Math.sin(i * 1.6) * 0.12], 0.02, 0.02, 5);
    } else if (kind === 'bottle') {
      b.tube('satin', b.rand.pick(['#4f8a55', '#a5432f', '#d9a23b', '#386a8c']), [0.1, 0.1, 0.38], [0, 0, 0], { seg: 12 });
      b.tube('satin', '#efe7d2', [0.045, 0.045, 0.16], [0, 0.38, 0], { seg: 8 });
      b.tube('paint', '#f3ecd6', [0.104, 0.104, 0.16], [0, 0.1, 0], { seg: 12, open: true });
    } else if (kind === 'jar') {
      b.tube('satin', b.rand.pick(['#e8c27a', '#b1532f', '#8aa95c', '#f1e4c8']), [0.13, 0.13, 0.32], [0, 0, 0], { seg: 12 });
      b.tube('wood', '#8a5a35', [0.12, 0.12, 0.06], [0, 0.32, 0], { seg: 12 });
    } else if (kind === 'box') {
      b.box('paint', tint, [0.36, b.rand.between(0.4, 0.62), 0.24], [0, 0, 0], { bevel: 0.01 });
      b.box('paint', '#fbf3df', [0.26, 0.12, 0.245], [0, 0.18, 0]);
    } else if (kind === 'cake') {
      b.tube('satin', '#f7f5ee', [0.4, 0.4, 0.05], [0, 0.18, 0], { seg: 24 });
      b.tube('satin', '#f7f5ee', [0.08, 0.2, 0.18], [0, 0, 0], { seg: 14 });
      const icing = b.rand.pick(['#f3a5b8', '#fff3dc', '#7a4427', '#f4cf6a']);
      b.tube('paint', '#d9a262', [0.32, 0.32, 0.2], [0, 0.23, 0], { seg: 20 });
      b.tube('satin', icing, [0.31, 0.335, 0.09], [0, 0.4, 0], { seg: 20 });
      for (const i of seq(6)) b.ball('satin', '#d4392f', [0.045, 0.045, 0.045], [Math.cos(i * 1.047) * 0.23, 0.51, Math.sin(i * 1.047) * 0.23], { detail: 1 });
    } else if (kind === 'bread') {
      b.ball('paint', '#d4914a', [0.24, 0.13, 0.15], [0, 0.11, 0]);
      for (const i of [-1, 0, 1]) b.box('paint', '#f3d6a0', [0.03, 0.02, 0.16], [i * 0.11, 0.225 - Math.abs(i) * 0.02, 0]);
    } else if (kind === 'toy') {
      const fur = b.rand.pick(['#a8713d', '#e6d3b3', '#8d6d9e']);
      b.ball('fabric', fur, [0.22, 0.25, 0.19], [0, 0.23, 0]);
      b.ball('fabric', fur, [0.19, 0.18, 0.17], [0, 0.6, 0.02]);
      b.ball('fabric', shade(fur, 1.4), [0.09, 0.07, 0.07], [0, 0.55, 0.17]);
      for (const s of sides) {
        b.ball('fabric', fur, [0.075, 0.075, 0.05], [s * 0.15, 0.75, 0], { detail: 1 });
        b.ball('fabric', fur, [0.08, 0.17, 0.08], [s * 0.23, 0.3, 0.07], { detail: 1 });
        b.ball('fabric', fur, [0.09, 0.09, 0.18], [s * 0.14, 0.07, 0.17], { detail: 1 });
        b.ball('satin', '#1d1a1c', [0.024, 0.028, 0.02], [s * 0.07, 0.63, 0.18], { detail: 1 });
      }
    } else if (kind === 'trophy') {
      b.box('wood', '#5a3823', [0.26, 0.12, 0.26], [0, 0, 0]);
      b.tube('metal', '#e3b23f', [0.04, 0.09, 0.2], [0, 0.12, 0], { seg: 12 });
      b.tube('metal', '#e3b23f', [0.19, 0.07, 0.28], [0, 0.32, 0], { seg: 14 });
    } else if (kind === 'globe') {
      b.tube('wood', '#6b4327', [0.05, 0.19, 0.14], [0, 0, 0], { seg: 14 });
      b.ball('satin', '#4f93bd', [0.25, 0.25, 0.25], [0, 0.4, 0]);
      for (const i of seq(5)) b.ball('paint', '#79a55c', [0.12, 0.09, 0.06], [Math.sin(i * 1.3) * 0.2, 0.36 + (i % 3) * 0.07, Math.cos(i * 1.3) * 0.2], { detail: 1 });
    } else if (kind === 'phone') {
      b.box('satin', '#23262d', [0.24, 0.03, 0.46], [0, 0, 0], { bevel: 0.012 });
      b.sheet('glow', '#7fb6d9', [0.2, 0.4], [0, 0.032, 0], [-90, 0, 0]);
    }
  }));
export const things = ['mug', 'plate', 'bowl', 'books', 'papers', 'laptop', 'monitor', 'plant', 'flowers', 'pencils', 'bottle', 'jar', 'box', 'cake', 'bread', 'toy', 'trophy', 'globe', 'phone'] as const;
export function leaves(b: Builder, y: number, n: number, reach: number, greens = ['#4c8a45', '#3f7a3f', '#6aa552']) {
  const list = [];
  for (const i of seq(n)) {
    const a = i * 2.4,
      r = reach * b.rand.between(0.55, 1),
      lift = b.rand.between(0.35, 1) * reach * 1.3;
    const [s, c] = [Math.sin(a), Math.cos(a)],
      w = reach * 0.17;
    const mid: [number, number, number] = [s * r * 0.55, y + lift, c * r * 0.55];
    list.push({
      points: [
        [0, y - 0.03, 0],
        [mid[0] + c * w, mid[1], mid[2] - s * w],
        [s * r, y + lift * 0.8, c * r],
        [mid[0] - c * w, mid[1], mid[2] + s * w],
      ] as [number, number, number][],
      normal: [s * 0.3, 0.95, c * 0.3] as [number, number, number],
      color: greens[i % greens.length],
    });
  }
  b.shards(list);
}
const topped = z.array(z.enum(things)).max(12).default([]);
// Spread things along a surface.
function dress(b: Builder, list: readonly string[], w: number, y: number, zed = 0, jitter = 0.08, sitter = false) {
  list.forEach((kind, i) => {
    // A screen on a desk faces whoever sits there, on the -z side. A laptop stands
    // a little aside, so the lid leaves their face free.
    const own = sitter && (kind === 'laptop' || kind === 'monitor');
    const x = list.length === 1 ? (own && kind === 'laptop' ? w / 2 - 0.5 : 0) : (i / (list.length - 1) - 0.5) * (w - 0.9);
    b.put([x, y, zed + b.rand.between(-jitter, jitter)], own ? 180 + 28 * Math.sign(Math.round(x * 10)) : b.rand.between(-14, 14), () => thing(b, kind, [0, 0, 0]));
  });
}
export const furniture = {
  chair: part(
    'A chair. style: wood kitchen chair, school chair with metal legs, or padded office chair',
    { style: z.enum(['wood', 'school', 'office', 'stool']).default('wood'), color: color('#8a5a35') },
    (b, { style, color: tint }) => {
      b.contact([1.3, 1.3]);
      if (style === 'office') {
        for (const i of seq(5)) b.beam('metal', '#2b2e35', [0, 0.14, 0], [Math.sin(i * 1.257) * 0.52, 0.1, Math.cos(i * 1.257) * 0.52], 0.1, 0.07);
        b.tube('metal', '#6a6f78', [0.06, 0.06, 0.55], [0, 0.12, 0], { seg: 10 });
        b.box('fabric', tint, [1.05, 0.18, 1], [0, 0.62, 0], { bevel: 0.07 });
        b.box('fabric', tint, [1, 1.05, 0.16], [0, 1, -0.5], { bevel: 0.07, rot: [-6, 0, 0] });
      } else if (style === 'stool') {
        for (const i of seq(4)) b.rod('metal', '#33363c', [Math.sin(i * 1.571 + 0.785) * 0.42, 0, Math.cos(i * 1.571 + 0.785) * 0.42], [Math.sin(i * 1.571 + 0.785) * 0.26, 1.1, Math.cos(i * 1.571 + 0.785) * 0.26], 0.035);
        b.tube('metal', '#33363c', [0.38, 0.38, 0.05], [0, 0.4, 0], { seg: 18, open: true });
        b.tube('fabric', tint, [0.45, 0.45, 0.13], [0, 1.08, 0], { seg: 22 });
      } else {
        const metal = style === 'school',
          leg = metal ? '#50555e' : shade(tint, 0.85);
        for (const x of sides) {
          b.box(metal ? 'metal' : 'wood', leg, [0.1, 0.74, 0.1], [x * 0.43, 0, 0.4]);
          b.box(metal ? 'metal' : 'wood', leg, [0.1, 1.95, 0.1], [x * 0.43, 0, -0.43], { rot: [-3, 0, 0] });
          if (!metal) b.box('wood', leg, [0.07, 0.07, 0.8], [x * 0.43, 0.32, 0]);
        }
        b.box(metal ? 'satin' : 'wood', tint, [1, 0.1, 1], [0, 0.72, 0], { bevel: 0.035 });
        if (metal) b.box('satin', tint, [1, 0.6, 0.09], [0, 1.35, -0.5], { bevel: 0.035, rot: [-5, 0, 0] });
        else for (const y of [1.15, 1.5, 1.82]) b.box('wood', tint, [0.86, 0.19, 0.07], [0, y, -0.44 - y * 0.05], { bevel: 0.02 });
      }
      b.stand([0, style === 'stool' ? 1.2 : 0.82, 0.05], 0, 'sit');
    },
  ),
  table: part(
    'A table, square or round, with things on it',
    { size: z.tuple([length(3, 0.6, 10), length(1.6, 0.6, 6)]).default([3, 1.6]), height: length(1.4, 0.4, 2.4), color: color('#a06a3b'), legs: color('#a06a3b').optional(), round: flag(false), metal: flag(false), cloth: color('#ffffff').optional(), things: topped },
    (b, p) => {
      const [w, d] = p.size,
        h = p.height;
      b.contact([w + 0.6, d + 0.6]);
      if (p.round) {
        b.tube('wood', p.color, [w / 2, w / 2, 0.12], [0, h - 0.12, 0], { seg: 32 });
        b.tube('metal', p.legs ?? '#33363c', [0.07, 0.07, h - 0.12], [0, 0, 0], { seg: 12 });
        b.tube('metal', p.legs ?? '#33363c', [0.1, w * 0.27, 0.09], [0, 0, 0], { seg: 24 });
      } else {
        b.box('wood', p.color, [w, 0.13, d], [0, h - 0.13, 0], { bevel: 0.035 });
        legs(b, p.legs ?? shade(p.color, 0.85), w - 0.1, d - 0.1, h - 0.13, p.metal ? 0.09 : 0.17, p.metal);
        if (!p.metal) for (const s of sides) b.box('wood', shade(p.color, 0.85), [w - 0.4, 0.2, 0.07], [0, h - 0.33, s * (d / 2 - 0.19)]);
      }
      if (p.cloth) b.box('fabric', p.cloth, [w * 0.36, 0.02, d + 0.04], [0, h - 0.005, 0]);
      dress(b, p.things, w, h, 0, d * 0.14);
      b.rest([0, h, d * 0.2], [w * 0.8, d * 0.5]);
    },
  ),
  desk: part(
    'A desk. style: single school desk, or an office desk with drawers. The sitter is on its -z side and faces +z over it',
    { style: z.enum(['school', 'office']).default('school'), width: length(1.9, 1, 6), color: color('#c9a06a'), legs: color('#454a54'), things: topped },
    (b, p) => {
      const h = 1.36,
        d = p.style === 'school' ? 1.15 : 1.5;
      b.contact([p.width + 0.5, d + 0.5]);
      if (p.style === 'school') {
        b.box('wood', p.color, [p.width, 0.09, d], [0, h - 0.09, 0], { bevel: 0.03 });
        b.box('metal', p.legs, [p.width - 0.2, 0.2, d - 0.2], [0, h - 0.3, 0]);
        legs(b, p.legs, p.width - 0.05, d - 0.05, h - 0.1, 0.085, true);
        for (const s of sides) b.box('metal', p.legs, [0.07, 0.07, d - 0.2], [s * (p.width / 2 - 0.1), 0.16, 0]);
      } else {
        b.box('wood', p.color, [p.width, 0.13, d], [0, h - 0.13, 0], { bevel: 0.03 });
        b.box('wood', shade(p.color, 0.9), [p.width - 0.3, h - 0.35, 0.08], [0, 0.22, d / 2 - 0.12]);
        for (const s of sides) {
          b.box('wood', shade(p.color, 0.9), [0.85, h - 0.13, d - 0.15], [s * (p.width / 2 - 0.5), 0, 0], { bevel: 0.02 });
          for (const i of seq(3)) {
            b.box('wood', p.color, [0.72, 0.32, 0.05], [s * (p.width / 2 - 0.5), 0.12 + i * 0.37, -d / 2 + 0.07], { bevel: 0.015 });
            b.box('metal', '#d9b75f', [0.22, 0.04, 0.05], [s * (p.width / 2 - 0.5), 0.27 + i * 0.37, -d / 2 + 0.03]);
          }
        }
      }
      dress(b, p.things, p.width, h, 0, 0.12, true);
      b.rest([0, h, 0], [p.width * 0.8, d * 0.7]);
    },
  ),
  bookshelf: part(
    'A bookcase filled with books and small things',
    { width: length(2.6, 0.6, 12), height: length(4, 0.8, 9), color: color('#7a4a2b'), fill: z.number().min(0).max(1).default(0.92), things: topped, goods: flag(false) },
    (b, p) => {
      const shelves = Math.max(1, Math.round((p.height - 0.2) / 0.92)),
        step = (p.height - 0.22) / shelves,
        bays = Math.max(1, Math.round(p.width / 2.6)),
        bay = p.width / bays;
      tallOnWall(b);
      b.contact([p.width + 0.5, 1.2]);
      b.box('wood', shade(p.color, 0.72), [p.width - 0.05, p.height, 0.06], [0, 0, -0.28]);
      for (const i of seq(bays + 1)) b.box('wood', p.color, [0.11, p.height, 0.64], [(i / bays - 0.5) * (p.width - 0.11), 0, 0], { bevel: 0.015 });
      b.box('wood', p.color, [p.width + 0.16, 0.13, 0.76], [0, p.height - 0.05, 0.02], { bevel: 0.04 });
      b.box('wood', p.color, [p.width, 0.16, 0.6], [0, 0, 0]);
      let next = 0;
      for (const j of seq(bays))
        for (const i of seq(shelves)) {
          const x = (j + 0.5 - bays / 2) * bay,
            y = 0.16 + i * step;
          if (i) b.box('wood', p.color, [bay - 0.1, 0.07, 0.58], [x, y - 0.07, 0]);
          const special = p.things.length && b.rand.chance(0.4) ? p.things[next++ % p.things.length] : null;
          if (p.goods) {
            const kind = b.rand.pick(['box', 'jar', 'bottle'] as const),
              n = Math.floor((bay - 0.3) / 0.38);
            for (const k of seq(n)) if (b.rand.chance(p.fill)) thing(b, kind, [x + (k + 0.5 - n / 2) * 0.38, y, 0.05]);
          } else if (special) {
            thing(b, special, [x + bay * 0.27, y, 0.06]);
            books(b, bay * 0.45, [x - bay * 0.22, y, 0], step * 0.8, p.fill);
          } else books(b, bay - 0.22, [x, y, 0], step * 0.82, p.fill);
        }
    },
  ),
  shelf: part('A wall shelf with things on it. Its height is the board', { width: length(1.8, 0.5, 8), color: color('#8a5a35'), things: topped, books: flag(false) }, (b, p) => {
    b.box('wood', p.color, [p.width, 0.08, 0.5], [0, -0.08, 0.25], { bevel: 0.02 });
    for (const s of sides) b.box('metal', '#33363c', [0.05, 0.28, 0.3], [s * p.width * 0.36, -0.34, 0.15]);
    if (p.books) books(b, p.width * 0.6, [-p.width * 0.16, 0, 0.24], 0.5, 0.95);
    dress(b, p.things, p.books ? p.width * 0.5 : p.width, 0, 0.25, 0.02);
  }),
  bed: part(
    'A bed with headboard, pillows and a duvet. The head is at -z',
    { width: length(2.7, 1.4, 5), frame: color('#8a5a35'), cover: color('#5f7fb0'), sheet: color('#f7f3ea'), throw: color('#e8c27a').optional() },
    (b, p) => {
      const w = p.width,
        d = 4.1;
      b.contact([w + 0.8, d + 0.7]);
      b.box('wood', p.frame, [w + 0.2, 0.42, d], [0, 0.18, 0], { bevel: 0.04 });
      for (const x of sides) for (const s of sides) b.box('wood', p.frame, [0.2, 0.3, 0.2], [x * w * 0.46, 0, s * (d / 2 - 0.2)]);
      b.box('wood', p.frame, [w + 0.36, 1.95, 0.2], [0, 0, -d / 2 - 0.05], { bevel: 0.07 });
      for (const i of seq(3)) b.box('wood', shade(p.frame, 0.85), [w / 3 - 0.16, 0.8, 0.24], [(i - 1) * (w / 3), 0.95, -d / 2 - 0.05], { bevel: 0.05 });
      b.box('wood', p.frame, [w + 0.36, 0.95, 0.18], [0, 0, d / 2 + 0.05], { bevel: 0.06 });
      b.box('fabric', p.sheet, [w, 0.32, d - 0.2], [0, 0.58, 0], { bevel: 0.1 });
      b.box('fabric', p.cover, [w + 0.18, 0.4, d * 0.66], [0, 0.6, d * 0.14], { bevel: 0.14 });
      b.box('fabric', shade(p.cover, 1.35), [w + 0.2, 0.13, 0.5], [0, 0.91, -d * 0.16], { bevel: 0.06 });
      for (const i of seq(7)) b.beam('fabric', shade(p.cover, 0.93), [(i / 6 - 0.5) * w * 0.92, 1, -d * 0.08], [(i / 6 - 0.5) * w * 0.92, 1, d * 0.44], 0.035, 0.03);
      const n = w > 2.5 ? 2 : 1;
      for (const i of seq(n)) b.box('fabric', i ? shade(p.sheet, 0.97) : p.sheet, [(w - 0.3) / n - 0.1, 0.3, 0.82], [(i + 0.5 - n / 2) * ((w - 0.2) / n), 0.97, -d / 2 + 0.6], { rot: [16, 0, 0], bevel: 0.14 });
      if (p.throw) b.box('fabric', p.throw, [w + 0.22, 0.1, 0.8], [0, 0.95, d * 0.33], { bevel: 0.04 });
      b.stand([0, 1, 0], 0, 'lie');
      b.stand([w / 2, 1, 0.4], 90, 'sit', b.name && b.name + '_edge');
      b.rest([0, 1.02, 0.6], [w * 0.8, d * 0.4]);
    },
  ),
  nightstand: part('A small bedside cabinet', { color: color('#8a5a35'), things: topped }, (b, p) => {
    b.contact([1.4, 1.2]);
    b.box('wood', p.color, [1, 1.1, 0.85], [0, 0.12, 0], { bevel: 0.03 });
    b.box('wood', p.color, [1.12, 0.09, 0.95], [0, 1.2, 0], { bevel: 0.03 });
    for (const y of [0.24, 0.7]) {
      b.box('wood', shade(p.color, 1.12), [0.84, 0.4, 0.06], [0, y, 0.42], { bevel: 0.02 });
      b.ball('metal', '#dcb85e', [0.05, 0.05, 0.05], [0, y + 0.2, 0.48], { detail: 1 });
    }
    dress(b, p.things, 1.4, 1.29);
    b.rest([0, 1.29, 0.1], [0.9, 0.7]);
  }),
  cabinet: part(
    'A low chest of drawers or cupboard with things on top',
    { width: length(2.6, 0.8, 8), height: length(1.7, 0.6, 5), color: color('#a87646'), doors: flag(false), things: topped },
    (b, p) => {
      b.contact([p.width + 0.5, 1.4]);
      b.box('wood', p.color, [p.width, p.height - 0.1, 0.95], [0, 0, 0], { bevel: 0.03 });
      b.box('wood', shade(p.color, 0.9), [p.width + 0.12, 0.1, 1.06], [0, p.height - 0.1, 0.01], { bevel: 0.03 });
      const cols = Math.max(1, Math.round(p.width / 1.25)),
        rows = p.doors ? 1 : Math.max(2, Math.round(p.height / 0.55));
      const [cw, rh] = [(p.width - 0.14) / cols, (p.height - 0.3) / rows];
      for (const i of seq(cols))
        for (const j of seq(rows)) {
          const x = (i + 0.5 - cols / 2) * cw,
            y = 0.13 + j * rh;
          b.box('wood', shade(p.color, 1.1), [cw - 0.08, rh - 0.07, 0.06], [x, y, 0.47], { bevel: 0.02 });
          b.ball('metal', '#d9b75f', [0.05, 0.05, 0.05], [x + (p.doors ? cw * 0.36 : 0), y + rh / 2, 0.53], { detail: 1 });
        }
      dress(b, p.things, p.width, p.height);
      b.rest([0, p.height, 0], [p.width * 0.8, 0.8]);
    },
  ),
  wardrobe: part('A tall wardrobe with two doors, optionally ajar with clothes inside', { width: length(2.7, 1.4, 6), height: length(4.3, 2, 7), color: color('#7a4a2b'), open: flag(false) }, (b, p) => {
    const { width: w, height: h } = p;
    tallOnWall(b);
    b.contact([w + 0.5, 1.8]);
    b.box('wood', shade(p.color, 0.55), [w - 0.1, h, 0.08], [0, 0, -0.55]);
    for (const s of sides) b.box('wood', p.color, [0.12, h, 1.2], [s * (w / 2 - 0.06), 0, 0]);
    b.box('wood', p.color, [w, 0.3, 1.2], [0, 0, 0]);
    b.box('wood', p.color, [w + 0.24, 0.24, 1.36], [0, h - 0.1, 0.02], { bevel: 0.07 });
    for (const s of sides)
      b.put([s * (w / 2 - 0.08), 0.32, 0.6], p.open && s > 0 ? -s * -78 : 0, () => {
        const dw = w / 2 - 0.1;
        b.box('wood', p.color, [dw, h - 0.5, 0.09], [(-s * dw) / 2, 0, 0], { bevel: 0.02 });
        for (const [y, tall] of [
          [0.16, 0.36],
          [0.5, 0.4],
        ])
          b.box('wood', shade(p.color, 1.12), [dw - 0.34, h * tall, 0.12], [(-s * dw) / 2, y * h, 0.01], { bevel: 0.04 });
        b.box('metal', '#e0b860', [0.06, 0.42, 0.1], [-s * (dw - 0.13), h * 0.4, 0.09], { bevel: 0.02 });
      });
    if (p.open) {
      b.rod('metal', '#b9bcc2', [-w / 2, h - 0.6, 0], [w / 2, h - 0.6, 0], 0.04);
      for (const i of seq(8)) b.box('fabric', b.rand.pick(spines), [0.12, 1.7, 0.7], [w * (0.05 + i * 0.055), h - 2.4, 0], { bevel: 0.05 });
    }
  }),
  sofa: part('A padded sofa, or an armchair when narrow', { width: length(4.2, 1.7, 9), color: color('#4e7a86'), cushions: color('#e8b04a') }, (b, p) => {
    const w = p.width;
    b.contact([w + 0.7, 2.4]);
    b.box('fabric', shade(p.color, 0.9), [w, 0.44, 1.7], [0, 0.16, 0], { bevel: 0.08 });
    b.box('fabric', p.color, [w, 1.72, 0.5], [0, 0.2, -0.72], { bevel: 0.17 });
    for (const s of sides) {
      b.box('fabric', p.color, [0.45, 1.16, 1.78], [s * (w / 2 - 0.14), 0.16, 0.04], { bevel: 0.17 });
      for (const zed of sides) b.box('wood', '#5a3823', [0.13, 0.18, 0.13], [s * (w / 2 - 0.25), 0, zed * 0.65]);
    }
    const n = Math.max(1, Math.round((w - 0.8) / 1.6)),
      cw = (w - 0.72) / n;
    for (const i of seq(n)) {
      const x = (i + 0.5 - n / 2) * cw;
      b.box('fabric', shade(p.color, 1.07), [cw - 0.03, 0.3, 1.3], [x, 0.58, 0.18], { bevel: 0.1 });
      b.box('fabric', shade(p.color, 1.04), [cw - 0.05, 0.92, 0.3], [x, 0.86, -0.45], { bevel: 0.12, rot: [-9, 0, 0] });
      b.stand([x, 0.86, 0.2], 0, 'sit', b.name && (n > 1 ? b.name + '_' + (i + 1) : b.name));
    }
    for (const s of w > 3 ? sides : [1]) b.box('fabric', s > 0 ? p.cushions : shade(p.cushions, 1.45), [0.66, 0.66, 0.24], [s * (w / 2 - 0.75), 0.87, -0.16], { rot: [-16, -s * 14, s * 9], bevel: 0.11 });
  }),
  rug: part('A patterned rug', { size: z.tuple([length(4.5, 0.5, 20), length(3, 0.5, 20)]).default([4.5, 3]), color: color('#a63f45'), accent: color('#ecd9b0'), style: z.enum(['border', 'stripes', 'round', 'medallion']).default('border') }, (b, p) => {
    if (p.style === 'round') b.tube('fabric', p.color, [p.size[0] / 2, p.size[0] / 2, 0.035], [0, 0, 0], { seg: 40 });
    else b.box('fabric', p.accent, [p.size[0], 0.035, p.size[1]], [0, 0, 0]);
    if (p.style === 'round') {
      for (const [k, tone] of [[0.4, p.accent], [0.33, p.color], [0.17, p.accent]] as const) b.tube('fabric', tone, [p.size[0] * k, p.size[0] * k, 0.036 + (0.45 - k) * 0.03], [0, 0, 0], { seg: 40 });
    } else b.print({ kind: 'rug', ink: p.accent, paper: p.color, style: p.style }, [p.size[0] - 0.1, p.size[1] - 0.1], [0, 0.04, 0], [-90, 0, 0]);
  }),
  lamp: part(
    'A light: floor lamp, table lamp, hanging pendant, flat ceiling panel, wall light or string of bulbs. Hanging kinds go at ceiling height',
    { kind: z.enum(['floor', 'table', 'pendant', 'panel', 'wall', 'string']).default('floor'), color: color('#f6dfae'), light: color('#ffd9a0'), size: length(1, 0.3, 8), drop: length(1.3, 0.2, 6) },
    (b, p) => {
      const s = p.size;
      if (p.kind === 'floor' || p.kind === 'table') {
        const h = p.kind === 'floor' ? 3.3 : 0.62,
          k = p.kind === 'floor' ? 1 : 0.62;
        if (p.kind === 'floor') b.contact([1.1, 1.1]);
        b.tube('metal', '#4a3a2c', [0.1 * k, 0.34 * k, 0.09], [0, 0, 0], { seg: 18 });
        if (p.kind === 'table') b.ball('satin', '#c98a5c', [0.17, 0.2, 0.17], [0, 0.26, 0]);
        b.tube('metal', '#4a3a2c', [0.035, 0.035, h], [0, 0, 0], { seg: 8 });
        b.tube('lit', p.color, [0.32 * k * s, 0.52 * k * s, 0.62 * k * s], [0, h - 0.1, 0], { seg: 22, open: true });
        b.tube('glow', '#fff3cf', [0.3 * k * s, 0.3 * k * s, 0.01], [0, h + 0.48 * k * s, 0], { seg: 16 });
        b.lamp([0, h + 0.25 * k, 0.1], p.light, p.kind === 'floor' ? 12 : 8);
      } else if (p.kind === 'pendant') {
        b.tube('metal', '#2f2a28', [0.02, 0.02, p.drop], [0, -p.drop, 0], { seg: 6 });
        b.tube('satin', p.color, [0.1 * s, 0.52 * s, 0.4 * s], [0, -p.drop - 0.4 * s, 0], { seg: 24, open: true });
        b.ball('glow', '#fff1c9', [0.2 * s, 0.2 * s, 0.2 * s], [0, -p.drop - 0.34 * s, 0]);
        b.lamp([0, -p.drop - 0.5 * s, 0], p.light, 13);
      } else if (p.kind === 'panel') {
        b.box('satin', '#d9dcdf', [2.5 * s, 0.09, 1.25 * s], [0, -0.09, 0]);
        b.sheet('glow', p.light, [2.36 * s, 1.1 * s], [0, -0.095, 0], [90, 0, 0]);
        b.lamp([0, -0.2, 0], p.light, 7);
      } else if (p.kind === 'wall') {
        b.box('metal', '#8a6a3b', [0.16, 0.34, 0.06], [0, -0.17, 0.03]);
        b.tube('lit', p.color, [0.24, 0.17, 0.36], [0, -0.05, 0.24], { seg: 16, open: true });
        b.lamp([0, 0.1, 0.4], p.light, 5);
      } else {
        // Three even swags of cord, drawn finely enough to hang in curves.
        const n = 3 * Math.max(8, Math.round(s * 9)),
          w = s * 4;
        const y = (i: number) => -0.5 * Math.sin(((i / n) * Math.PI * 3) % Math.PI);
        for (const i of seq(n)) {
          b.rod('paint', '#3a3230', [(i / n - 0.5) * w, y(i), 0], [((i + 1) / n - 0.5) * w, y(i + 1), 0], 0.012, 0.012, 4);
          if (i % 2) b.ball('glow', '#ffe3a3', [0.05, 0.065, 0.05], [(i / n - 0.5) * w, y(i) - 0.07, 0], { detail: 1 });
        }
        b.lamp([0, -0.3, 0.2], p.light, 4);
      }
    },
  ),
  thing: part('One small object: a mug, plate, fruit bowl, books, papers, laptop, monitor, plant, cake, toy and so on', { kind: z.enum(things).default('mug') }, (b, p) => thing(b, p.kind, [0, 0, 0])),
  plant: part('A leafy potted plant', { height: length(2.2, 0.6, 6), pot: color('#c67a4c') }, (b, p) => {
    b.contact([1.2, 1.2]);
    const h = p.height;
    b.tube('satin', p.pot, [0.44, 0.32, 0.62], [0, 0, 0], { seg: 20 });
    b.tube('satin', shade(p.pot, 1.12), [0.48, 0.48, 0.13], [0, 0.55, 0], { seg: 20 });
    b.tube('paint', '#3d2a20', [0.42, 0.42, 0.02], [0, 0.62, 0], { seg: 16 });
    leaves(b, 0.62, b.low ? 8 : 26, h * 0.5);
    leaves(b, 0.62 + h * 0.2, b.low ? 5 : 16, h * 0.36, ['#6aa552', '#5b9a4c', '#83b862']);
  }),
  tv: part('A television on a low stand', { width: length(3, 1, 7), color: color('#5a3823'), show: z.enum(['game', 'show', 'desktop']).default('show') }, (b, p) => {
    const w = p.width;
    b.contact([w + 1, 1.4]);
    b.box('wood', p.color, [w + 0.6, 0.85, 0.95], [0, 0.1, 0], { bevel: 0.03 });
    for (const s of sides) b.box('wood', shade(p.color, 1.15), [w / 2 + 0.16, 0.6, 0.05], [s * (w / 4 + 0.12), 0.2, 0.48], { bevel: 0.02 });
    b.box('satin', '#1c1e23', [w * 0.4, 0.05, 0.4], [0, 0.95, 0]);
    b.box('satin', '#1c1e23', [w, w * 0.58, 0.12], [0, 1.06, 0], { bevel: 0.03 });
    b.print({ kind: 'screen', theme: p.show, seed: b.rand.int(0, 9) }, [w - 0.14, w * 0.58 - 0.14], [0, 1.06 + w * 0.29, 0.065], undefined, 'screen');
    b.lamp([0, 1.06 + w * 0.29, 0.4], '#9fc4ff', 4);
  }),
  kitchen: part(
    'A run of kitchen units with worktop, sink, cooker, hood and wall cupboards',
    { width: length(7, 2, 16), color: color('#3d5a63'), top: color('#d9d3c5'), handles: color('#d9b75f'), uppers: z.enum(['both', 'left', 'right', 'none']).default('both'), cooker: z.number().min(-8).max(8).default(1.8), sink: z.number().min(-8).max(8).default(-1), splash: color('#eef1ec'), gap: z.number().min(0).max(8).default(3) },
    (b, p) => {
      const w = p.width,
        h = 1.62,
        n = Math.max(2, Math.round(w / 1.15)),
        cw = w / n;
      b.contact([w + 0.4, 1.9], [0, 0, 0.1]);
      b.box('paint', '#2a2c30', [w - 0.1, 0.2, 1.05], [0, 0, -0.05]);
      b.box('satin', shade(p.color, 0.85), [w, h - 0.3, 1.1], [0, 0.18, 0]);
      for (const i of seq(n)) {
        const x = (i + 0.5 - n / 2) * cw;
        if (Math.abs(x - p.cooker) < cw * 0.75 + 0.1) continue;
        const front = (y: number, tall: number) => {
          b.box('satin', p.color, [cw - 0.05, tall, 0.07], [x, y, 0.57], { bevel: 0.02 });
          b.box('satin', shade(p.color, 1.12), [cw - 0.32, tall - 0.24, 0.09], [x, y + 0.12, 0.57], { bevel: 0.015 });
        };
        if (i % 3 === 1)
          for (const k of seq(3)) {
            front(0.2 + k * 0.42, 0.4);
            b.box('metal', p.handles, [0.4, 0.05, 0.07], [x, 0.4 + k * 0.42, 0.65], { bevel: 0.015 });
          }
        else {
          front(0.2, 1.24);
          b.box('metal', p.handles, [0.05, 0.36, 0.07], [x + (i % 2 ? -1 : 1) * cw * 0.34, 0.95, 0.65], { bevel: 0.015 });
        }
      }
      b.box('satin', p.top, [w + 0.08, 0.13, 1.28], [0, h - 0.13, 0.03], { bevel: 0.03 });
      b.box('tile', p.splash, [w, 1.15, 0.05], [0, h, -0.53]);
      // Sink with a curved tap.
      b.box('metal', '#b8bec4', [1.25, 0.03, 0.78], [p.sink, h - 0.01, 0.08], { bevel: 0.01 });
      b.box('metal', '#747a80', [1.08, 0.02, 0.62], [p.sink, h + 0.012, 0.08]);
      b.rod('metal', '#c9ced3', [p.sink, h, -0.38], [p.sink, h + 0.62, -0.38], 0.045);
      b.rod('metal', '#c9ced3', [p.sink, h + 0.6, -0.4], [p.sink, h + 0.55, 0.05], 0.04);
      b.rod('metal', '#c9ced3', [p.sink, h + 0.57, 0.03], [p.sink, h + 0.4, 0.05], 0.04);
      // Cooker.
      const x = p.cooker;
      b.box('metal', '#c6cacf', [1.7, h - 0.1, 1.16], [x, 0.1, 0.05], { bevel: 0.02 });
      b.box('satin', '#22252b', [1.4, 0.72, 0.05], [x, 0.32, 0.64], { bevel: 0.02 });
      b.box('lit', '#e8a45a', [1.05, 0.42, 0.06], [x, 0.46, 0.645]);
      b.box('metal', '#eceff1', [1.3, 0.06, 0.09], [x, 1.1, 0.7], { bevel: 0.02 });
      for (const i of seq(4)) b.rod('satin', '#22252b', [x + (i - 1.5) * 0.34, 1.32, 0.62], [x + (i - 1.5) * 0.34, 1.32, 0.72], 0.07);
      b.box('satin', '#22252b', [1.6, 0.04, 1], [x, h, 0.05]);
      for (const i of sides) for (const k of sides) b.tube('metal', '#4a4e55', [0.22, 0.22, 0.05], [x + i * 0.4, h + 0.03, 0.05 + k * 0.25], { seg: 16 });
      b.tube('satin', '#c1493f', [0.3, 0.27, 0.36], [x - 0.4, h + 0.08, -0.15], { seg: 20 });
      b.ball('satin', '#2a2c30', [0.05, 0.05, 0.05], [x - 0.4, h + 0.52, -0.15], { detail: 1 });
      b.tube('satin', '#a83c34', [0.03, 0.31, 0.06], [x - 0.4, h + 0.44, -0.15], { seg: 20 });
      b.box('metal', '#b4b9bf', [1.6, 0.3, 0.95], [x, 3.25, -0.05], { bevel: 0.05 });
      b.box('metal', '#a9aeb5', [0.7, 1.6, 0.55], [x, 3.5, -0.25]);
      // Wall cupboards leave a gap for the window.
      for (const i of seq(n)) {
        const cx = (i + 0.5 - n / 2) * cw;
        if (p.uppers === 'none' || (p.uppers === 'left' && cx > 0) || (p.uppers === 'right' && cx < 0)) continue;
        if (Math.abs(cx - x) < 0.8 + cw / 2 - 0.1 || Math.abs(cx - p.sink) < p.gap / 2 + 0.2) continue;
        b.box('satin', shade(p.color, 0.9), [cw - 0.01, 1.6, 0.62], [cx, 3.05, -0.22]);
        b.box('satin', p.color, [cw - 0.05, 1.54, 0.06], [cx, 3.08, 0.1], { bevel: 0.02 });
        b.box('satin', shade(p.color, 1.12), [cw - 0.32, 1.26, 0.08], [cx, 3.22, 0.1], { bevel: 0.015 });
        b.box('metal', p.handles, [0.05, 0.34, 0.07], [cx + (i % 2 ? -1 : 1) * cw * 0.34, 3.2, 0.17], { bevel: 0.015 });
      }
      const spots = seq(n).map((i) => (i + 0.5 - n / 2) * cw).filter((v) => Math.abs(v - x) > 1.2 && Math.abs(v - p.sink) > 1);
      spots.slice(0, 4).forEach((v, i) => {
        const kind = ['kettle', 'jar', 'board', 'bowl'][i];
        if (kind === 'kettle') {
          b.tube('metal', '#dfe3e6', [0.18, 0.25, 0.42], [v, h, 0], { seg: 18 });
          b.box('satin', '#22252b', [0.07, 0.36, 0.1], [v + 0.27, h + 0.06, 0], { bevel: 0.02 });
        } else if (kind === 'jar') for (const k of seq(3)) thing(b, 'jar', [v + (k - 1) * 0.32, h, -0.2]);
        else if (kind === 'board') {
          b.box('wood', '#b98450', [0.8, 0.95, 0.06], [v, h + 0.02, -0.4], { rot: [-9, 0, 0], bevel: 0.02 });
          thing(b, 'bread', [v, h, 0.12]);
        } else thing(b, 'bowl', [v, h, 0]);
      });
      b.rest([p.sink + 1.2, h, 0.2], [1, 0.8]);
    },
  ),
  fridge: part('A tall fridge with magnets and notes', { color: color('#dfe5e6'), height: length(3.7, 1.5, 6) }, (b, p) => {
    const h = p.height;
    b.contact([2, 1.8]);
    b.box('satin', shade(p.color, 0.92), [1.65, h, 1.2], [0, 0.05, 0], { bevel: 0.05 });
    for (const [y, tall] of [
      [0.1, h * 0.62],
      [h * 0.65, h * 0.34],
    ]) {
      b.box('satin', p.color, [1.63, tall, 0.14], [0, y, 0.64], { bevel: 0.05 });
      b.box('metal', '#9aa1a8', [0.07, tall * 0.42, 0.09], [-0.62, y + tall * 0.3, 0.75], { bevel: 0.02 });
    }
    b.print({ kind: 'poster', theme: 'smile', seed: 2 }, [0.5, 0.6], [0.2, h * 0.8, 0.713], [0, 0, 4]);
    b.print({ kind: 'lines', title: 'SHOPPING', lines: ['milk', 'eggs', 'apples'], ink: '#33406b', paper: '#fff6b8', font: 'hand' }, [0.46, 0.55], [0.25, h * 0.45, 0.713], [0, 0, -5]);
    for (const [x, y, c] of [
      [0.2, h * 0.8 + 0.27, '#d4392f'],
      [0.25, h * 0.45 + 0.24, '#3e7fae'],
    ] as const)
      b.ball('satin', c, [0.05, 0.05, 0.03], [x, y, 0.725], { detail: 1 });
  }),
  lockers: part('A row of tall school lockers with vents, handles and name plates', { count: count(6, 1, 40), width: length(1.05, 0.5, 3), height: length(4, 1, 6), color: color('#1d6170'), open: z.int().min(0).max(40).optional() }, (b, p) => {
    const h = p.height,
      w = p.width * p.count;
    tallOnWall(b);
    b.contact([w + 0.3, 1.7], [0, 0, 0.15]);
    b.box('satin', shade(p.color, 0.72), [w, h - 0.24, 0.96], [0, 0.22, 0]);
    b.box('satin', '#1d2226', [w, 0.24, 0.86], [0, 0, 0]);
    b.box('satin', shade(p.color, 1.05), [w + 0.04, 0.09, 1.08], [0, h - 0.05, 0.01], { bevel: 0.02 });
    for (const i of seq(p.count)) {
      const x = (i + 0.5 - p.count / 2) * p.width,
        tint = shade(p.color, 0.98 + (i % 3) * 0.025);
      b.put([x - p.width / 2 + 0.03, 0.26, 0.49], p.open === i + 1 ? -100 : 0, () => {
        const d = p.width - 0.06,
          m = d / 2,
          tall = h - 0.36;
        b.box('satin', tint, [d, tall, 0.06], [m, 0, 0], { bevel: 0.022 });
        if (b.low) return;
        // Raised rim, slots, plate and handle.
        for (const s of sides) b.box('satin', shade(tint, 1.1), [0.035, tall - 0.16, 0.035], [m + s * (m - 0.09), 0.08, 0.025]);
        for (const y of [0.1, tall - 0.14]) b.box('satin', shade(tint, 1.1), [d - 0.18, 0.035, 0.035], [m, y, 0.025]);
        for (const k of seq(4)) b.box('paint', shade(p.color, 0.42), [d * 0.5, 0.055, 0.02], [m, tall - 0.42 - k * 0.15, 0.03]);
        for (const k of seq(3)) b.box('paint', shade(p.color, 0.42), [d * 0.5, 0.05, 0.02], [m, 0.28 + k * 0.14, 0.03]);
        b.box('paint', '#e9d9a4', [d * 0.32, 0.15, 0.025], [m, tall - 1.15, 0.03]);
        b.box('metal', '#aab2b7', [0.12, 0.5, 0.05], [d - 0.2, tall * 0.44, 0.03], { bevel: 0.015 });
        b.box('metal', '#dfe4e6', [0.055, 0.3, 0.07], [d - 0.2, tall * 0.44 + 0.1, 0.05], { bevel: 0.015 });
      });
    }
  }),
  counter: part(
    'A shop or cafe counter, with a glass display of food if wanted. The customer side is +z',
    { width: length(5, 1.5, 14), color: color('#8a5a35'), panel: color('#f0dcc0'), top: color('#efe7d8'), display: flag(true), till: flag(true) },
    (b, p) => {
      const w = p.width,
        h = 1.55;
      b.contact([w + 0.5, 2], [0, 0, 0]);
      b.box('wood', p.color, [w, h - 0.12, 1.2], [0, 0, 0]);
      const n = Math.max(2, Math.round(w / 0.95));
      for (const i of seq(n)) b.box('satin', p.panel, [w / n - 0.12, h - 0.55, 0.06], [(i + 0.5 - n / 2) * (w / n), 0.25, 0.61], { bevel: 0.02 });
      b.box('satin', p.top, [w + 0.2, 0.13, 1.42], [0, h - 0.13, 0.02], { bevel: 0.04 });
      const long = p.display ? w * 0.56 : 0,
        x = -w / 2 + long / 2 + 0.15;
      if (p.display) {
        for (const y of [h, h + 0.62]) {
          b.box('satin', '#f7f2e6', [long, 0.04, 0.86], [x, y, 0]);
          const m = Math.floor(long / 0.62);
          for (const i of seq(m)) thing(b, y > h ? b.rand.pick(['bread', 'cake'] as const) : b.rand.pick(['cake', 'bread', 'cake'] as const), [x + (i + 0.5 - m / 2) * 0.62, y + 0.04, 0]);
        }
        b.box('glass', '#e8f6ff', [long, 1.2, 0.92], [x, h, 0]);
        b.box('metal', '#c9a25a', [long + 0.08, 0.06, 1], [x, h + 1.2, 0], { bevel: 0.02 });
        for (const s of sides) for (const zed of sides) b.box('metal', '#c9a25a', [0.05, 1.2, 0.05], [x + (s * long) / 2, h, zed * 0.46]);
      }
      if (p.till) {
        const t = w / 2 - 0.75;
        b.box('satin', '#2b2f36', [0.72, 0.24, 0.62], [t, h, 0], { bevel: 0.03 });
        b.box('satin', '#2b2f36', [0.66, 0.44, 0.06], [t, h + 0.26, -0.1], { rot: [-16, 0, 0], bevel: 0.02 });
        b.sheet('glow', '#8fd0c4', [0.54, 0.32], [t, h + 0.47, -0.125], [-16, 180, 0]);
      }
      b.stand([p.display ? w * 0.28 : 0, 0, -1.7], 0);
      b.rest([w * 0.14, h, 0.2], [w * 0.2, 0.8]);
    },
  ),
  coffee: part('A cafe espresso machine for a counter top', { color: color('#b8433a') }, (b, p) => {
    b.box('metal', '#c9ced3', [1.5, 0.12, 0.85], [0, 0, 0], { bevel: 0.02 });
    b.box('satin', p.color, [1.5, 0.5, 0.75], [0, 0.55, -0.05], { bevel: 0.06 });
    b.box('metal', '#9aa1a8', [1.4, 0.45, 0.3], [0, 0.1, -0.22]);
    for (const s of sides) {
      b.tube('metal', '#33363c', [0.1, 0.1, 0.12], [s * 0.38, 0.43, 0.15], { seg: 12 });
      b.box('wood', '#4a2c1c', [0.07, 0.07, 0.34], [s * 0.38, 0.43, 0.38]);
      thing(b, 'mug', [s * 0.38, 0.12, 0.15]);
    }
    for (const i of seq(5)) b.tube('satin', '#f7f5ee', [0.11, 0.09, 0.16], [(i - 2) * 0.26, 1.05, -0.1], { seg: 12 });
  }),
  radiator: part('A white wall radiator', { width: length(2.2, 0.6, 6) }, (b, p) => {
    const n = Math.round(p.width / 0.16);
    for (const i of seq(n)) b.box('satin', '#efece3', [0.12, 0.95, 0.16], [(i + 0.5 - n / 2) * 0.16, 0.25, 0.12], { bevel: 0.03 });
    b.box('satin', '#efece3', [p.width, 0.06, 0.24], [0, 1.18, 0.12], { bevel: 0.02 });
  }),
  bin: part('A litter bin', { color: color('#3d4a45'), height: length(1.05, 0.4, 2) }, (b, p) => {
    b.contact([1.1, 1.1]);
    b.tube('satin', p.color, [0.4, 0.32, p.height], [0, 0, 0], { seg: 18 });
    b.tube('satin', shade(p.color, 1.15), [0.43, 0.43, 0.09], [0, p.height - 0.05, 0], { seg: 18 });
    b.tube('paint', '#15181a', [0.34, 0.34, 0.01], [0, p.height + 0.04, 0], { seg: 16 });
  }),
  bag: part('A school backpack on the floor', { color: color('#2f5d8c') }, (b, p) => {
    b.contact([1, 0.9]);
    b.box('fabric', p.color, [0.78, 0.92, 0.42], [0, 0, 0], { bevel: 0.14, rot: [-8, 0, 0] });
    b.box('fabric', shade(p.color, 0.85), [0.58, 0.42, 0.2], [0, 0.08, 0.26], { bevel: 0.08, rot: [-8, 0, 0] });
    b.box('satin', '#e8b04a', [0.4, 0.03, 0.03], [0, 0.42, 0.35]);
  }),
  mirror: part('A standing or wall mirror in a frame. Its glass is only drawn, not reflective', { width: length(1.2, 0.4, 4), height: length(2.6, 0.5, 6), color: color('#b98a4a') }, (b, p) => {
    b.box('wood', p.color, [p.width + 0.2, p.height + 0.2, 0.1], [0, 0, 0.05], { bevel: 0.03 });
    b.box('glaze', '#ffffff', [p.width, p.height, 0.03], [0, 0.1, 0.1]);
  }),
};
