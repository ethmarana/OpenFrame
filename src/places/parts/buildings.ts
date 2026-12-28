import { z } from 'zod';
import type { Builder, Vec } from '../builder.ts';
import { shade } from '../builder.ts';
import { color, count, flag, length, part, seq, sides, text } from './define.ts';

const warm = '#ffb45a',
  dark = '#000000';
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const hour = z.number().min(0).max(12).default(8),
  minute = z.number().min(0).max(59).default(40);
type Wall = 'brick' | 'siding' | 'plaster' | 'stone';
// How brightly one window is lit: some rooms are dark, and none match.
const inside = (b: Builder, share: number) => (b.rand() < share ? shade(warm, b.rand.between(0.65, 1)) : dark);

const skins = ['#f0c49c', '#8a5a3c', '#d9a273', '#6f4530', '#eec7a8', '#c98d62'];
const hairs = ['#2c211f', '#6b4327', '#cdcad0', '#1d1a21', '#a2542a', '#d8b26a'];
// Someone at home, up late in front of a wall of price charts. Drawn almost flat
// against the pane, in the light of the screen.
function occupant(b: Builder, w: number, h: number) {
  const r = b.rand;
  const [skin, hair, top] = [r.pick(skins), r.pick(hairs), r.pick(['#d9544d', '#3f7fae', '#e6b84c', '#5b9a68', '#7a5b93'])];
  const [x, long, turn] = [r.between(-0.16, 0.16) * w, r.chance(0.4), r.between(-0.03, 0.03)];
  const seed = r.int(0, 5);
  b.box('lit', '#16304a', [w, h, 0.07], [0, 0, 0]);
  b.print({ kind: 'screen', theme: 'chart', seed }, [w * 0.94, h * 0.5], [0, h * 0.72, 0.038], undefined, 'screen');
  const k = Math.min(1, w / 1.35);
  b.put([x, 0, 0.03], 0, () => {
    b.box('lit', shade(top, 0.72), [0.86, 0.5, 0.05], [0, 0.02, 0], b.low ? {} : { bevel: 0.02 });
    if (long) b.box('lit', shade(hair, 0.8), [0.68, 0.62, 0.03], [0, 0.42, 0]);
    b.box('lit', shade(skin, 0.86), [0.54, 0.52, 0.07], [0, 0.5, 0], b.low ? {} : { bevel: 0.03 });
    b.box('lit', shade(hair, 0.8), [0.62, 0.2, 0.09], [0, 0.93, 0], b.low ? {} : { bevel: 0.03 });
    for (const s of sides) b.box('lit', shade(hair, 0.8), [0.07, 0.24, 0.085], [s * 0.28, 0.76, 0]);
    for (const s of sides) b.box('paint', '#0d0a10', [0.055, 0.1, 0.01], [s * 0.11 + turn, 0.7, 0.04]);
    b.box('paint', '#5a2a2a', [0.12, 0.025, 0.01], [turn, 0.6, 0.04]);
  }, k);
}
// A window on an outside wall, with panes, sill and optional shutters.
function pane(b: Builder, [w, h]: [number, number], at: Vec, look: { trim: string; light: string; people?: number; shutters?: string; box?: boolean; lintel?: string }) {
  b.put(at, 0, () => {
    const someone = !b.far && look.people ? b.rand() < look.people : false;
    if (someone) occupant(b, w, h);
    else b.box('lit', look.light, [w, h, 0.06], [0, 0, 0]);
    if (b.far) return;
    if (b.low) {
      b.box('satin', look.trim, [w + 0.16, 0.12, 0.12], [0, -0.1, 0]);
      if (!someone) b.box('satin', look.trim, [0.08, h, 0.09], [0, 0, 0.01]);
      b.box('satin', look.trim, [w, 0.08, 0.09], [0, h * 0.5, 0.01]);
      if (look.shutters) for (const s of sides) b.box('satin', look.shutters, [w * 0.42, h, 0.06], [s * w * 0.73, 0, 0]);
      return;
    }
    for (const s of sides) b.box('satin', look.trim, [0.12, h + 0.1, 0.14], [s * (w / 2), 0, 0.02]);
    b.box('satin', look.trim, [w + 0.12, 0.12, 0.14], [0, h, 0.02]);
    b.box('satin', look.trim, [w + 0.36, 0.13, 0.3], [0, -0.13, 0.08]);
    if (someone) b.box('satin', look.trim, [w, 0.07, 0.1], [0, h * 0.66, 0.01]);
    else for (const k of [1, 2]) b.box('satin', look.trim, [0.045, h, 0.09], [(k / 3 - 0.5) * w, 0, 0.01]);
    if (!someone) for (const k of [1, 2, 3]) b.box('satin', look.trim, [w, k === 2 ? 0.09 : 0.045, 0.09], [0, (k / 4) * h, 0.01]);
    if (look.lintel) b.box('stone', look.lintel, [w + 0.5, 0.32, 0.12], [0, h + 0.1, 0]);
    if (look.shutters)
      for (const s of sides) {
        const x = s * (w * 0.74 + 0.06);
        b.box('satin', look.shutters, [w * 0.42, h + 0.06, 0.09], [x, -0.02, 0.01], { bevel: 0.015 });
        for (const k of seq(7)) b.box('satin', shade(look.shutters, 1.12), [w * 0.32, 0.05, 0.05], [x, h * (0.08 + k * 0.125), 0.05], { rot: [-25, 0, 0] });
      }
    if (look.box) {
      b.box('wood', '#5a3823', [w + 0.2, 0.26, 0.34], [0, -0.42, 0.22]);
      for (const k of seq(9)) {
        const x = (k / 8 - 0.5) * w;
        b.ball('leaf', '#4f8f49', [0.12, 0.12, 0.13], [x, -0.12, 0.24], { detail: 0 });
        b.ball('paint', ['#e0574f', '#f6d35e', '#f3a5c0'][k % 3], [0.075, 0.075, 0.075], [x + 0.05, -0.02, 0.32], { detail: 0 });
      }
    }
  });
}
// Two slopes with the ridge along x.
function roof(b: Builder, w: number, d: number, y: number, h: number, tint: string, trim: string, wall: Wall, wallColor: string) {
  const over = 0.45,
    drop = h * (1 + (2 * over) / d),
    [wide, eave, low] = [w + over * 1.3, d / 2 + over, y + h - drop];
  b.gable(wall, wallColor, [w, h, d], [0, y, 0]);
  for (const s of sides) {
    b.beam('shingle', tint, [0, low + 0.1, s * eave], [0, y + h + 0.1, s * -0.04], wide, 0.2);
    if (!b.low) b.beam('satin', trim, [0, low + 0.02, s * (eave + 0.03)], [0, low + 0.13, s * (eave - 0.04)], wide + 0.06, 0.24);
    for (const e of sides) b.beam('satin', trim, [e * (wide / 2), low - 0.02, s * eave], [e * (wide / 2), y + h - 0.02, 0], 0.09, 0.3);
  }
  b.box('shingle', shade(tint, 0.85), [wide, 0.13, 0.32], [0, y + h + 0.12, 0]);
}
function chimney(b: Builder, [x, y, at]: Vec, tint = '#a5563f') {
  b.box('brick', tint, [1, 2, 0.8], [x, y, at]);
  b.box('stone', '#c9c2b4', [1.2, 0.16, 1], [x, y + 2, at]);
  for (const s of sides) b.tube('paint', '#b8674a', [0.15, 0.19, 0.5], [x + s * 0.25, y + 2.15, at], { seg: 10 });
}
function frontDoor(b: Builder, x: number, tint: string, trim: string, porch: 'none' | 'hood' | 'portico', roofing: string) {
  b.put([x, 0, 0], 0, () => {
    b.box('stone', '#c9c2b4', [2.6, 0.18, 1.1], [0, 0, 0.5], { bevel: 0.03 });
    b.box('satin', trim, [2.2, 3.75, 0.16], [0, 0.1, 0.02], { bevel: 0.03 });
    b.box('satin', tint, [1.66, 3, 0.16], [0, 0.18, 0.06], { bevel: 0.03 });
    b.box('lit', warm, [1.6, 0.4, 0.16], [0, 3.24, 0.055]);
    if (!b.low) {
      for (const s of sides) for (const [y, h] of [[0.4, 1], [1.62, 1.35]]) b.box('satin', shade(tint, 0.86), [0.58, h, 0.05], [s * 0.38, y, 0.14], { bevel: 0.02 });
      b.ball('metal', '#e6c15f', [0.075, 0.075, 0.07], [0.62, 1.55, 0.2], { detail: 1 });
      b.box('metal', '#e6c15f', [0.44, 0.11, 0.03], [0, 1.45, 0.16]);
      b.box('carpet', '#7a5a3a', [1.5, 0.04, 0.7], [0, 0.19, 0.7]);
      b.box('metal', '#25282c', [0.2, 0.36, 0.2], [1.36, 2.65, 0.26], { bevel: 0.03 });
      b.box('lit', '#ffd08a', [0.14, 0.22, 0.24], [1.36, 2.71, 0.26]);
      b.lamp([1.36, 2.8, 0.6], '#ffb868', 4);
    }
    if (porch === 'hood') {
      for (const s of sides) b.beam('satin', trim, [s * 1.05, 3.4, 0.05], [s * 1.05, 4, 0.85], 0.12, 0.14);
      b.box('satin', trim, [2.7, 0.14, 1.15], [0, 3.95, 0.5], { bevel: 0.03 });
      b.box('shingle', shade(roofing, 0.9), [2.8, 0.12, 1.25], [0, 4.09, 0.5], { rot: [9, 0, 0] });
    } else if (porch === 'portico') {
      for (const s of sides) b.tube('satin', trim, [0.13, 0.15, 3.75], [s * 1.18, 0.18, 0.95], { seg: 12 });
      b.box('satin', trim, [3, 0.3, 1.35], [0, 3.9, 0.55], { bevel: 0.03 });
      b.put([0, 4.2, 0.55], 90, () => b.gable('satin', trim, [1.3, 0.75, 2.9], [0, 0, 0]));
      for (const s of sides) b.beam('shingle', roofing, [s * 1.62, 4.16, 0.55], [0, 5.02, 0.55], 1.45, 0.12);
    }
  });
}
// Goods seen through a shop window.
function display(b: Builder, kind: string, w: number, x: number) {
  const r = b.rand,
    n = Math.floor((w - 0.4) / 0.5);
  for (const y of [0.75, 1.75]) {
    const lower = y < 1;
    if ((kind === 'florist' || kind === 'clothes') && !lower) continue;
    b.box('wood', '#8a5a35', [w - 0.3, 0.07, 0.5], [x, y, 0.02]);
    for (const i of seq(n)) {
      const px = x + (i + 0.5 - n / 2) * 0.5,
        tint = r.pick(['#e0574f', '#f3c64c', '#4d9bc4', '#f7f3e8', '#67ab6b', '#b06fc4']);
      if (kind === 'books') b.box('satin', tint, [0.34, 0.46, 0.08], [px, y + 0.3, 0.1], { rot: [-12, 0, 0] });
      else if (kind === 'florist') {
        b.tube('satin', '#d0d6d8', [0.17, 0.13, 0.42], [px, y + 0.06, 0.08], { seg: 10 });
        for (const k of seq(6)) b.ball('paint', k % 3 ? tint : '#5b9a4c', [0.11, 0.1, 0.11], [px + Math.sin(k * 2) * 0.14, y + 0.6 + (k % 3) * 0.12, 0.08 + Math.cos(k * 2) * 0.12], { detail: 1 });
      } else if (kind === 'bakery') b.ball('paint', r.pick(['#d4914a', '#e8b877', '#a5673a', '#f3d6a0']), [0.19, 0.13, 0.15], [px, y + 0.18, 0.1], { detail: 1 });
      else if (kind === 'clothes') {
        if (i % 2) continue;
        b.box('fabric', tint, [0.72, 0.95, 0.24], [px, y + 0.95, 0], { bevel: 0.1 });
        b.box('fabric', shade(tint, 0.6), [0.6, 0.85, 0.2], [px, y + 0.1, 0], { bevel: 0.06 });
        b.ball('paint', '#efe2d0', [0.16, 0.19, 0.16], [px, y + 2.1, 0]);
      } else b.box('paint', tint, [r.between(0.26, 0.4), r.between(0.3, 0.6), 0.25], [px, y + 0.07, 0.05], { bevel: 0.02 });
    }
  }
}
export const buildings = {
  house: part(
    'A town house facing +z: walls, windows, shutters, door, pitched roof and chimneys',
    { width: length(9, 5, 24), depth: length(8, 4, 24), floors: count(2, 1, 4), wall: z.enum(['siding', 'brick', 'plaster', 'stone']).default('siding'), color: color('#a9b5a0'), base: z.enum(['brick', 'stone', 'same']).default('same'), baseColor: color('#a5694d'), trim: color('#f1ede2'), roof: color('#565560'), roofHeight: length(3.1, 0.6, 9), shutters: hex.optional(), door: color('#a02c33'), doorAt: z.enum(['left', 'middle', 'right']).default('middle'), porch: z.enum(['none', 'hood', 'portico']).default('hood'), chimneys: count(1, 0, 3), lit: z.number().min(0).max(1).default(0.7), people: z.number().min(0).max(1).default(0), boxes: flag(false), bay: flag(false), dormers: count(0, 0, 4) },
    (b, p) => {
      const { width: w, depth: d, trim } = p,
        s = 3.95,
        h = p.floors * s + 0.35,
        split = p.base !== 'same' && p.floors > 1;
      b.box('stone', '#b9b3a5', [w + 0.14, 0.35, d + 0.14], [0, 0, 0]);
      if (split) {
        b.box(p.base as Wall, p.baseColor, [w, s, d], [0, 0.35, 0]);
        b.box('satin', trim, [w + 0.16, 0.2, d + 0.16], [0, s + 0.25, 0]);
      }
      const from = split ? s + 0.35 : 0.35;
      b.box(p.wall, p.color, [w, h - from, d], [0, from, 0]);
      if (!b.low && p.wall === 'siding') for (const x of sides) for (const at of sides) b.box('satin', trim, [0.2, h - from, 0.2], [x * (w / 2 - 0.05), from, at * (d / 2 - 0.05)]);
      roof(b, w, d, h, p.roofHeight, p.roof, trim, p.wall, p.color);
      for (const i of seq(p.chimneys)) chimney(b, [(i % 2 ? 1 : -1) * (w / 2 - 0.9), h + p.roofHeight - 0.9, i === 2 ? 1 : 0]);
      const cols = Math.max(2, Math.round(w / 2.9)),
        door = { left: 0, middle: Math.floor(cols / 2), right: cols - 1 }[p.doorAt],
        x = (i: number) => (i + 0.5 - cols / 2) * (w / cols);
      b.put([0, 0, d / 2 + 0.02], 0, () => {
        for (const f of seq(p.floors))
          for (const i of seq(cols)) {
            if (!f && i === door) continue;
            const light = inside(b, p.lit);
            if (!f && p.bay && i === (door ? 0 : cols - 1)) {
              const bw = Math.min(2.6, w / cols - 0.2);
              b.box('stone', '#b9b3a5', [bw, 1.2, 1], [x(i), 0, 0.4]);
              b.box('lit', light, [bw - 0.14, 1.95, 0.9], [x(i), 1.2, 0.4]);
              for (const k of seq(4)) b.box('satin', trim, [0.1, 1.95, 0.1], [x(i) + (k / 3 - 0.5) * (bw - 0.1), 1.2, 0.86]);
              for (const y of [1.15, 2.4, 3.1]) b.box('satin', trim, [bw + (y === 2.4 ? 0 : 0.14), 0.12, 1.06], [x(i), y, 0.4]);
              b.box('shingle', p.roof, [bw + 0.2, 0.14, 1.25], [x(i), 3.3, 0.42], { rot: [14, 0, 0] });
            } else pane(b, [1.35, f ? 1.9 : 2.1], [x(i), f * s + 1.45, 0], { trim, light, people: p.people, shutters: p.shutters, box: p.boxes });
          }
        frontDoor(b, x(door), p.door, trim, p.porch, p.roof);
      });
      // Back and sides, so the house is whole from every direction.
      b.put([0, 0, -d / 2 - 0.02], 180, () => {
        for (const f of seq(p.floors)) for (const i of seq(cols)) if (f || i) pane(b, [1.35, 1.8], [x(i), f * s + 1.45, 0], { trim, light: inside(b, p.lit), people: p.people });
        b.box('satin', trim, [1.7, 3.2, 0.12], [x(0), 0.2, 0]);
        b.box('satin', shade(p.door, 0.8), [1.4, 3, 0.16], [x(0), 0.2, 0]);
      });
      for (const e of sides)
        b.put([e * (w / 2 + 0.02), 0, 0], e * 90, () => {
          for (const f of seq(p.floors)) for (const k of sides) pane(b, [1.15, 1.8], [k * d * 0.24, f * s + 1.45, 0], { trim, light: inside(b, p.lit), people: p.people });
          if (b.low) return;
          b.tube('satin', trim, [0.5, 0.5, 0.1], [0, h + p.roofHeight * 0.42, 0], { rot: [90, 0, 0], seg: 20 });
          b.tube('glaze', '#ffffff', [0.38, 0.38, 0.12], [0, h + p.roofHeight * 0.42, 0.01], { rot: [90, 0, 0], seg: 20 });
        });
      for (const i of seq(p.dormers)) {
        const dx = (i + 0.5 - p.dormers / 2) * (w / p.dormers),
          y = h + p.roofHeight * 0.22;
        b.box(p.wall, p.color, [1.7, 1.5, 2.2], [dx, y, d / 2 - 1.5]);
        pane(b, [1.05, 1.1], [dx, y + 0.25, d / 2 - 0.38], { trim, light: inside(b, p.lit), people: p.people });
        b.put([dx, y + 1.5, d / 2 - 1.5], 90, () => {
          b.gable(p.wall, p.color, [2.2, 0.8, 1.7], [0, 0, 0]);
          for (const k of sides) b.beam('shingle', p.roof, [0, -0.1, k * 1.05], [0, 0.9, 0], 2.6, 0.12);
        });
      }
      b.stand([x(door), 0, d / 2 + 1.8], 0);
    },
  ),
  shop: part(
    'A terraced shop facing +z: a painted front with its name, a striped awning, a dressed window, and flats above',
    { name: text('BAKERY', 22), width: length(8, 4, 20), depth: length(8, 4, 24), floors: count(3, 1, 5), wall: z.enum(['brick', 'plaster', 'stone', 'siding']).default('brick'), color: color('#a85a45'), front: color('#24506b'), ink: color('#f7e9c4'), awning: hex.optional(), goods: z.enum(['bakery', 'books', 'florist', 'clothes', 'boxes']).default('boxes'), roof: color('#565560'), trim: color('#efe9dc'), lit: z.number().min(0).max(1).default(0.6) },
    (b, p) => {
      const { width: w, depth: d, trim, front } = p,
        g = 4.5,
        s = 3.7,
        h = g + (p.floors - 1) * s;
      b.box(p.wall, p.color, [w, h - g + 0.2, d], [0, g - 0.2, 0]);
      b.box(p.wall, p.color, [w, g, d - 1.4], [0, 0, -0.7]);
      for (const x of sides) b.box(p.wall, p.color, [0.3, g, d], [x * (w / 2 - 0.15), 0, 0]);
      roof(b, w - 0.4, d, h + 0.25, 2.6, p.roof, trim, p.wall, p.color);
      b.box('satin', trim, [w + 0.12, 0.35, d + 0.5], [0, h - 0.05, 0], { bevel: 0.06 });
      chimney(b, [-w / 2 + 0.9, h + 2, 0], p.color);
      b.put([0, 0, d / 2], 0, () => {
        const dw = 1.9,
          win = w - dw - 1,
          wx = -w / 2 + 0.35 + win / 2,
          dx = w / 2 - 0.4 - dw / 2,
          tall = g - 1.7;
        for (const x of [-w / 2 + 0.17, dx - dw / 2 - 0.13, w / 2 - 0.17]) {
          b.box('satin', front, [0.34, g - 0.9, 0.34], [x, 0, 0], { bevel: 0.03 });
          b.box('satin', shade(front, 1.15), [0.2, g - 2, 0.05], [x, 0.7, 0.18], { bevel: 0.02 });
          b.box('satin', shade(front, 0.8), [0.44, 0.4, 0.44], [x, 0, 0], { bevel: 0.03 });
        }
        b.box('satin', front, [w + 0.1, 0.95, 0.4], [0, g - 1, 0.02], { bevel: 0.03 });
        b.print({ kind: 'sign', text: p.name, ink: p.ink, paper: front, font: 'serif' }, [Math.min(w - 0.6, 1.4 + p.name.length * 0.62), 0.78], [0, g - 0.52, 0.225]);
        b.box('satin', trim, [w + 0.26, 0.16, 0.62], [0, g - 0.06, 0.08], { bevel: 0.03 });
        b.box('satin', front, [win, 0.75, 0.24], [wx, 0, 0], { bevel: 0.02 });
        for (const k of seq(3)) b.box('satin', shade(front, 1.15), [win / 3 - 0.2, 0.45, 0.06], [wx + (k - 1) * (win / 3), 0.16, 0.11], { bevel: 0.02 });
        // The lit room behind the window.
        b.put([0, 0, -0.75], 0, () => {
          b.box('paint', '#e8c79a', [win, tall, 0.05], [wx, 0.75, -0.6]);
          b.sheet('lit', '#ffc98a', [win, tall], [wx, 0.75 + tall / 2, -0.54]);
          b.box('wood', '#b98a5a', [win, 0.08, 1.3], [wx, 0.66, 0.1]);
          if (!b.low) display(b, p.goods, win, wx);
        });
        b.lamp([wx, 2.6, 0.7], '#ffc080', 5);
        b.sheet('glass', '#dff0f8', [win, tall], [wx, 0.75 + tall / 2, 0.02]);
        for (const k of seq(4)) b.box('satin', front, [0.09, tall, 0.12], [wx + (k / 3 - 0.5) * (win - 0.09), 0.75, 0.02]);
        b.box('satin', front, [win, 0.09, 0.12], [wx, 2.72, 0.02]);
        b.box('satin', shade(front, 0.85), [dw, g - 1, 0.1], [dx, 0, -0.35]);
        b.box('satin', front, [dw - 0.3, 3.1, 0.12], [dx, 0.08, -0.3], { bevel: 0.03 });
        b.box('lit', '#ffc98a', [dw - 0.8, 1.7, 0.14], [dx, 1.15, -0.3]);
        b.box('metal', '#e6c15f', [0.07, 0.6, 0.12], [dx - dw * 0.33, 1.2, -0.2], { bevel: 0.02 });
        b.print({ kind: 'sign', text: 'OPEN', ink: '#ffffff', paper: '#2e7d46', font: 'bold', border: '#ffffff' }, [0.6, 0.3], [dx, 2.35, -0.222]);
        if (p.awning) {
          const n = Math.round(w / 0.62),
            step = (w - 0.2) / n;
          for (const i of seq(n)) {
            const x = (i + 0.5 - n / 2) * step,
              tint = i % 2 ? '#f7f1e3' : p.awning;
            b.beam('fabric', tint, [x, g - 1.02, 0.18], [x, g - 1.5, 1.3], step, 0.05);
            b.box('fabric', tint, [step, 0.26, 0.04], [x, g - 1.72, 1.3]);
          }
        }
        const cols = Math.max(2, Math.round(w / 2.7));
        for (const f of seq(p.floors - 1))
          for (const i of seq(cols)) pane(b, [1.3, 2], [(i + 0.5 - cols / 2) * (w / cols), g + f * s + 0.85, 0.02], { trim, light: inside(b, p.lit), lintel: '#d6cdbb', box: f === 0 && i % 2 === 0 });
      });
      b.put([0, 0, -d / 2 - 0.02], 180, () => {
        for (const f of seq(p.floors)) for (const i of seq(2)) pane(b, [1.3, 1.8], [(i - 0.5) * (w / 2), f * s + 1.6, 0], { trim, light: inside(b, p.lit) });
      });
      for (const e of sides)
        b.put([e * (w / 2 + 0.02), 0, 0], e * 90, () => {
          for (const f of seq(p.floors - 1)) pane(b, [1.2, 1.8], [0, g + f * s + 0.9, 0], { trim, light: inside(b, p.lit) });
        });
      b.stand([w / 2 - 1.4, 0, d / 2 + 1.6], 0);
    },
  ),
  school: part(
    'A long brick school with a clock gable, a sign and wide doors, facing +z',
    { name: text('TOWN SCHOOL', 26), width: length(34, 16, 70), depth: length(12, 6, 30), floors: count(2, 1, 4), color: color('#b3694d'), trim: color('#efe6d2'), door: color('#23463c'), roof: color('#4f505a'), hour, minute },
    (b, p) => {
      const { width: w, depth: d, trim } = p,
        s = 4.3,
        h = p.floors * s + 0.5,
        mid = Math.min(10, w * 0.3);
      b.box('stone', '#c2bbab', [w + 0.2, 0.6, d + 0.2], [0, 0, 0]);
      b.box('brick', p.color, [w, h, d], [0, 0, 0]);
      b.box('satin', trim, [w + 0.3, 0.3, d + 0.3], [0, s + 0.35, 0]);
      roof(b, w, d, h, 3.2, p.roof, trim, 'brick', p.color);
      for (const x of sides) chimney(b, [x * w * 0.38, h + 2.2, 0], p.color);
      const row = (wide: number, y: number, from: number) => {
        const n = Math.max(1, Math.floor(wide / 2.7));
        for (const i of seq(n)) pane(b, [1.7, 2.5], [from + (i + 0.5 - n / 2) * 2.7, y, 0], { trim, light: inside(b, 0.6), lintel: trim });
      };
      const wing = (w - mid) / 2;
      for (const turn of [0, 180])
        b.put([0, 0, 0], turn, () =>
          b.put([0, 0, d / 2 + 0.02], 0, () => {
            for (const f of seq(p.floors)) {
              for (const x of sides) row(wing - 0.6, f * s + 1.35, x * (mid / 2 + wing / 2));
              if (turn) row(mid - 1, f * s + 1.35, 0);
            }
          }),
        );
      for (const e of sides) b.put([e * (w / 2 + 0.02), 0, 0], e * 90, () => seq(p.floors).forEach((f) => row(d - 2, f * s + 1.35, 0)));
      // The front gable carries the clock.
      b.put([0, 0, d / 2 + 0.6], 0, () => {
        b.box('brick', shade(p.color, 1.04), [mid, h + 1.2, 1.6], [0, 0, -0.4]);
        b.put([0, h + 1.2, -2.4], -90, () => {
          b.gable('brick', shade(p.color, 1.04), [5.6, 2.6, mid], [0, 0, 0]);
          for (const k of sides) {
            b.beam('shingle', p.roof, [0, -0.25, k * (mid / 2 + 0.4)], [0, 2.72, 0], 6.1, 0.2);
            b.beam('satin', trim, [2.98, -0.3, k * (mid / 2 + 0.3)], [2.98, 2.62, 0], 0.16, 0.34);
          }
        });
        b.put([0, s + 2.45, 0.42], 0, () => {
          b.tube('satin', trim, [1.12, 1.12, 0.16], [0, 0, 0], { rot: [90, 0, 0], seg: 36 });
          b.print({ kind: 'clock', hour: p.hour, minute: p.minute, ink: '#1f2328', paper: '#fbf9f1', roman: true }, [2, 2], [0, 0, 0.17]);
        });
        b.put([0, 0, 0.42], 0, () => {
          for (const x of sides) pane(b, [1.5, 2.5], [x * (mid / 2 - 1.3), s + 1.35, 0], { trim, light: inside(b, 0.6), lintel: trim });
          b.box('satin', trim, [5.4, 4.05, 0.14], [0, 0.3, 0]);
          for (const x of sides) {
            b.box('satin', p.door, [1.35, 3, 0.2], [x * 0.7, 0.42, 0.02], { bevel: 0.03 });
            b.box('lit', warm, [0.8, 1.2, 0.22], [x * 0.7, 1.9, 0.02]);
            b.box('metal', '#e6c15f', [0.07, 0.6, 0.12], [x * 0.16, 1.3, 0.16]);
            b.box('lit', warm, [0.7, 3, 0.18], [x * 2, 0.42, 0]);
          }
          const wide = Math.max(5.2, p.name.length * 0.42);
          b.box('satin', p.door, [wide + 0.4, 0.86, 0.24], [0, 3.55, 0.02], { bevel: 0.04 });
          b.print({ kind: 'sign', text: p.name, ink: '#f7e9c4', paper: p.door, font: 'serif' }, [wide, 0.68], [0, 3.98, 0.146]);
          for (const i of seq(2)) b.box('stone', '#c9c2b4', [7 - i, 0.2, 1.7 - i * 0.6], [0, i * 0.2, 0.8 - i * 0.3], { bevel: 0.03 });
        });
      });
      b.box('satin', trim, [1.6, 1.4, 1.6], [0, h + 3.1, 0]);
      b.tube('metal', '#5f8577', [0.1, 1.15, 1.4], [0, h + 4.5, 0], { seg: 12 });
      b.stand([0, 0, d / 2 + 3.6], 0);
    },
  ),
  tower: part('A clock tower landmark, seen from all over town', { height: length(24, 8, 60), color: color('#c9b594'), roof: color('#4f7a86'), hour, minute }, (b, p) => {
    const h = p.height,
      w = h * 0.2;
    b.box('stone', p.color, [w, h * 0.72, w], [0, 0, 0]);
    for (const y of [0, h * 0.42, h * 0.7]) b.box('stone', shade(p.color, 1.12), [w * 1.14, h * 0.025, w * 1.14], [0, y, 0]);
    for (const turn of [0, 90, 180, 270])
      b.put([0, 0, 0], turn, () => {
        b.tube('satin', '#f1ede2', [w * 0.38, w * 0.38, 0.2], [0, h * 0.58, w / 2], { rot: [90, 0, 0], seg: 28 });
        b.print({ kind: 'clock', hour: p.hour, minute: p.minute, ink: '#1f2328', paper: '#fbf9f1', roman: true }, [w * 0.7, w * 0.7], [0, h * 0.58, w / 2 + 0.21]);
        for (const y of [0.14, 0.3]) pane(b, [w * 0.2, h * 0.07], [0, h * y, w / 2 + 0.03], { trim: '#f1ede2', light: warm });
      });
    b.tube('shingle', p.roof, [0.05, w * 0.82, h * 0.27], [0, h * 0.725, 0], { seg: 4, rot: [0, 45, 0] });
    b.rod('metal', '#e6c15f', [0, h * 0.99, 0], [0, h * 1.06, 0], 0.06);
  }),
};
