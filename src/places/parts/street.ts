import { z } from 'zod';
import { shade } from '../builder.ts';
import { color, count, flag, length, part, seq, sides, text } from './define.ts';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const DROP = 0.14; // how far a road lies below its pavement
export const street = {
  road: part(
    'A road along x with kerbs, pavements and lane lines. The pavement is at y = 0 and the road a small step below. `gaps` opens the kerb where another road joins, as [x, width, side]',
    { length: length(60, 2, 400), width: length(8, 3, 24), pavement: length(3, 0, 12), line: z.enum(['dashes', 'none']).default('dashes'), gaps: z.array(z.tuple([z.number(), z.number(), z.enum(['north', 'south', 'both'])])).max(8).default([]) },
    (b, p) => {
      b.shell = true;
      b.floor('asphalt', '#7d858d', [p.length, p.width], [0, -DROP, 0]);
      for (const s of sides) {
        const open = p.gaps.filter((g) => g[2] === 'both' || (g[2] === 'north') === s < 0).sort((q, r) => q[0] - r[0]);
        let x = -p.length / 2;
        const run = (to: number) => {
          const w = to - x,
            mid = (x + to) / 2;
          if (w > 0.05) {
            b.box('concrete', '#c4c1b8', [w, 0.24, 0.32], [mid, 0.02 - 0.24, s * (p.width / 2 + 0.16)], { bevel: 0.04 });
            if (p.pavement) b.floor('paving', '#c2bcb0', [w, p.pavement], [mid, 0.004, s * (p.width / 2 + 0.3 + p.pavement / 2)]);
            b.floor('concrete', '#8d9197', [w, 0.34], [mid, 0.006 - DROP, s * (p.width / 2 - 0.17)]);
          }
        };
        for (const [at, wide] of open) {
          run(at - wide / 2);
          x = at + wide / 2;
        }
        run(p.length / 2);
      }
      if (p.line === 'none') return;
      for (const i of seq(Math.floor(p.length / 4))) {
        const x = (i + 0.5) * 4 - p.length / 2;
        if (!p.gaps.some((g) => Math.abs(x - g[0]) < g[1] / 2 + 1)) b.floor('concrete', '#f1f0e8', [1.9, 0.16], [x, 0.012 - DROP, 0]);
      }
    },
  ),
  crossing: part('A striped pedestrian crossing over a road that runs along x, walked along z', { width: length(4.6, 2, 12), across: length(8, 3, 24) }, (b, p) => {
    b.shell = true;
    const n = Math.round(p.across / 1.36);
    for (const i of seq(n)) b.floor('concrete', '#fbfaf4', [p.width, 0.72], [0, 0.016 - DROP, (i + 0.5 - n / 2) * (p.across / n)]);
    for (const s of sides)
      for (const k of seq(2))
        for (const i of seq(Math.floor(p.across / 0.9))) b.floor('concrete', '#f1f0e8', [0.12, 0.5], [s * (p.width / 2 + 0.55 + k * 0.4), 0.014 - DROP, (i + 0.5) * 0.9 - p.across / 2]);
  }),
  path: part('A flat path along z', { width: length(2.6, 0.6, 12), length: length(20, 1, 120), surface: z.enum(['paving', 'cobble', 'concrete', 'boards']).default('paving'), color: color('#c2bcb0'), edge: flag(true) }, (b, p) => {
    b.shell = true;
    b.floor(p.surface, p.color, [p.width, p.length], [0, 0.01, 0]);
    if (p.edge) for (const s of sides) b.box('concrete', '#c9c5ba', [0.16, 0.09, p.length], [s * (p.width / 2 + 0.06), -0.03, 0]);
  }),
  beacon: part('A striped crossing pole with a glowing amber globe', { height: length(4, 2, 8) }, (b, p) => {
    b.contact([0.7, 0.7]);
    for (const i of seq(8)) b.tube('satin', i % 2 ? '#f4f4ef' : '#1c1f22', [0.1, 0.1, p.height / 8], [0, (i * p.height) / 8, 0], { seg: 14 });
    b.ball('lit', '#ffb300', [0.36, 0.36, 0.36], [0, p.height + 0.3, 0]);
    b.lamp([0, p.height + 0.3, 0.4], '#ffbf40', 4);
  }),
  street_lamp: part('An old street lamp with a glass lantern', { height: length(5.4, 2, 12), color: color('#22282b'), arms: z.int().min(1).max(2).default(1) }, (b, p) => {
    b.contact([0.9, 0.9]);
    const h = p.height;
    b.tube('metal', p.color, [0.2, 0.3, 0.5], [0, 0, 0], { seg: 12 });
    b.tube('metal', p.color, [0.13, 0.2, 0.7], [0, 0.5, 0], { seg: 12 });
    b.tube('metal', p.color, [0.07, 0.1, h - 1.1], [0, 1.1, 0], { seg: 12 });
    for (const y of [1.2, h - 0.35]) b.tube('metal', p.color, [0.15, 0.15, 0.1], [0, y, 0], { seg: 12 });
    b.box('metal', p.color, [0.9, 0.06, 0.06], [0, h - 0.7, 0]);
    for (const x of p.arms === 2 ? [-0.8, 0.8] : [0]) {
      if (x) b.beam('metal', p.color, [0, h - 0.5, 0], [x, h, 0], 0.07);
      b.tube('metal', p.color, [0.2, 0.1, 0.12], [x, h, 0], { seg: 8 });
      b.tube('lit', '#ffc46e', [0.27, 0.15, 0.62], [x, h + 0.12, 0], { seg: 4 });
      for (const k of seq(4)) {
        const [s, c] = [Math.sin(k * 1.571), Math.cos(k * 1.571)];
        b.rod('metal', p.color, [x + s * 0.16, h + 0.12, c * 0.16], [x + s * 0.29, h + 0.74, c * 0.29], 0.025, 0.025, 4);
      }
      b.tube('metal', p.color, [0.05, 0.38, 0.28], [x, h + 0.74, 0], { seg: 4 });
      b.ball('metal', p.color, [0.07, 0.09, 0.07], [x, h + 1.06, 0], { detail: 1 });
      b.lamp([x, h + 0.35, 0.2], '#ffb868', 9);
    }
  }),
  bench: part('A park bench with iron ends, seats for two', { width: length(4.6, 1.6, 10), color: color('#a5703c') }, (b, p) => {
    const w = p.width,
      iron = '#22262a';
    b.contact([w + 0.4, 1.9]);
    for (const s of w > 5 ? [-1, 0, 1] : sides) {
      const x = s * (w / 2 - 0.28);
      b.beam('metal', iron, [x, 0, 0.5], [x, 0.76, 0.42], 0.1);
      b.beam('metal', iron, [x, 0, -0.62], [x, 0.76, -0.4], 0.1);
      b.beam('metal', iron, [x, 0.72, -0.44], [x, 2.05, -0.78], 0.1);
      b.beam('metal', iron, [x, 0.7, -0.5], [x, 0.7, 0.55], 0.1);
      b.beam('metal', iron, [x, 1.24, -0.56], [x, 1.24, 0.5], 0.1, 0.07);
      b.beam('metal', iron, [x, 0.72, 0.48], [x, 1.24, 0.46], 0.08);
    }
    for (const i of seq(4)) b.box('wood', shade(p.color, 0.94 + (i % 2) * 0.08), [w, 0.09, 0.22], [0, 0.75, -0.34 + i * 0.26], { bevel: 0.025 });
    for (const i of seq(3)) b.box('wood', shade(p.color, 0.94 + (i % 2) * 0.08), [w, 0.27, 0.08], [0, 1.0 + i * 0.36, -0.53 - i * 0.09], { rot: [-14, 0, 0], bevel: 0.025 });
    for (const s of sides) b.stand([s * w * 0.22, 0.86, 0.05], 0, 'sit', b.name && b.name + (s > 0 ? '_right' : '_left'));
    b.rest([0, 0.86, 0], [w * 0.3, 0.8]);
  }),
  fence: part(
    'A fence along x: iron railings, white pickets, a brick wall, or a low brick wall with railings',
    { length: length(10, 1, 200), style: z.enum(['iron', 'picket', 'brick', 'brick-iron']).default('iron'), height: length(2.4, 0.4, 6), color: hex.optional(), brick: color('#a5563f'), piers: length(6, 0, 40) },
    (b, p) => {
      const w = p.length,
        h = p.height;
      if (p.style === 'picket') {
        const n = Math.round(w / 0.36),
          tint = p.color ?? '#f6f3ea';
        for (const y of [h * 0.25, h * 0.68]) b.box('satin', tint, [w, 0.12, 0.07], [0, y, -0.05]);
        for (const i of seq(n)) {
          const x = (i + 0.5 - n / 2) * (w / n);
          b.box('satin', tint, [0.22, h * 0.88, 0.06], [x, 0, 0]);
          if (!b.low) b.tube('satin', tint, [0.001, 0.12, h * 0.1], [x, h * 0.88, 0], { seg: 4 });
        }
        return;
      }
      const wall = p.style === 'brick' ? h : p.style === 'brick-iron' ? 0.75 : 0;
      if (wall) {
        b.box('brick', p.brick, [w, wall, 0.36], [0, 0, 0]);
        b.box('stone', '#cfc8b8', [w, 0.13, 0.5], [0, wall, 0], { bevel: 0.03 });
      }
      if (p.piers && p.style !== 'iron') {
        const n = Math.max(1, Math.round(w / p.piers));
        for (const i of seq(n + 1)) {
          const x = (i / n - 0.5) * w;
          b.box('brick', p.brick, [0.75, h * 1.04, 0.75], [x, 0, 0]);
          b.box('stone', '#cfc8b8', [0.95, 0.16, 0.95], [x, h * 1.04, 0], { bevel: 0.04 });
        }
      }
      if (p.style === 'brick') return;
      const tint = p.color ?? '#1d2124',
        y = wall ? wall + 0.13 : 0.12,
        n = Math.round(w / (b.low ? 0.8 : 0.4));
      for (const k of [y + 0.12, h - 0.35]) b.box('metal', tint, [w, 0.08, 0.07], [0, k, 0]);
      for (const i of seq(n)) {
        const x = (i + 0.5 - n / 2) * (w / n);
        b.box('metal', tint, [0.055, h - y, 0.055], [x, y, 0]);
        if (!b.low) b.tube('metal', tint, [0.001, 0.07, 0.2], [x, h, 0], { seg: 4 });
      }
    },
  ),
  gate: part('An iron gateway with brick piers and a name arch, standing open, crossed along z', { width: length(4, 2, 12), text: text('PARK', 18), height: length(3.4, 2, 8), brick: color('#a5563f') }, (b, p) => {
    const iron = '#1d2124';
    for (const s of sides) {
      const x = s * (p.width / 2 + 0.45);
      b.contact([1.5, 1.5], [x, 0, 0]);
      b.box('brick', p.brick, [0.9, p.height, 0.9], [x, 0, 0]);
      b.box('stone', '#cfc8b8', [1.15, 0.2, 1.15], [x, p.height, 0], { bevel: 0.05 });
      b.ball('stone', '#cfc8b8', [0.32, 0.32, 0.32], [x, p.height + 0.48, 0]);
      b.put([s * (p.width / 2 - 0.02), 0, 0.1], s > 0 ? -80 : -100, () => {
        const g = p.width / 2 - 0.1;
        for (const y of [0.2, 1.2, p.height - 0.7]) b.box('metal', iron, [g, 0.08, 0.07], [g / 2, y, 0]);
        for (const i of seq(Math.round(g / 0.3) + 1)) b.box('metal', iron, [0.055, p.height - 0.5, 0.055], [Math.min(g, i * 0.3), 0.12, 0]);
      });
    }
    b.box('metal', iron, [p.width, 0.9, 0.08], [0, p.height + 0.1, 0]);
    for (const s of sides) b.print({ kind: 'sign', text: p.text, ink: '#e6c15f', paper: iron, font: 'serif' }, [p.width - 0.2, 0.74], [0, p.height + 0.55, s * 0.05], [0, s > 0 ? 0 : 180, 0]);
  }),
  car: part('A parked car, nose toward +x', { color: color('#c8443c'), style: z.enum(['small', 'van', 'saloon']).default('small') }, (b, p) => {
    const van = p.style === 'van',
      w = { small: 4.6, saloon: 5.6, van: 6 }[p.style],
      d = 2.3;
    b.contact([w + 0.7, d + 0.7], [0, 0, 0], 0.85);
    b.box('satin', p.color, [w, 0.85, d], [0, 0.42, 0], { bevel: 0.2 });
    const cabin = van ? w * 0.94 : w * 0.56,
      cx = van ? -0.08 : -w * 0.06,
      top = van ? 1.75 : 0.88;
    b.box('glaze', '#ffffff', [cabin, top, d - 0.32], [cx, 1.2, 0], { bevel: 0.24 });
    b.box('satin', p.color, [cabin - 0.34, 0.13, d - 0.42], [cx, 1.2 + top - 0.08, 0], { bevel: 0.05 });
    if (van) b.box('satin', p.color, [cabin * 0.66, top - 0.02, d - 0.24], [cx - cabin * 0.17, 1.22, 0], { bevel: 0.16 });
    for (const x of [-0.5, 0.02, 0.5]) b.box('satin', p.color, [0.13, top - 0.05, d - 0.26], [cx + x * (cabin - 0.42), 1.2, 0]);
    b.box('satin', shade(p.color, 0.6), [w * 0.98, 0.16, d + 0.03], [0, 0.36, 0]);
    for (const x of sides) {
      b.box('satin', '#d8dbdd', [0.2, 0.24, d - 0.08], [x * (w / 2 - 0.05), 0.42, 0], { bevel: 0.06 });
      b.box('paint', '#f7f3da', [0.03, 0.26, 0.86], [x * (w / 2 + 0.05), 0.47, 0]);
      for (const s of sides) {
        b.box(x > 0 ? 'lit' : 'satin', x > 0 ? '#fff2cc' : '#c22f2a', [0.12, 0.24, 0.42], [x * (w / 2 - 0.03), 0.84, s * 0.78], { bevel: 0.04 });
        const [wx, wz] = [x * w * 0.31, s * (d / 2 - 0.13)];
        b.tube('paint', '#1a1c1f', [0.46, 0.46, 0.34], [wx, 0.46, wz - 0.17], { rot: [90, 0, 0], seg: 22 });
        b.tube('metal', '#c3c8cc', [0.27, 0.27, 0.36], [wx, 0.46, wz - 0.18], { rot: [90, 0, 0], seg: 14 });
      }
    }
    for (const s of sides) {
      b.box('satin', p.color, [0.2, 0.2, 0.26], [cx + cabin * 0.36, 1.26, s * (d / 2 + 0.04)], { bevel: 0.05 });
      b.box('metal', '#c3c8cc', [0.32, 0.06, 0.05], [cx - 0.1, 0.98, s * (d / 2 + 0.01)]);
    }
  }),
  bollard: part('A short iron bollard', { color: color('#22282b'), height: length(1.3, 0.4, 3) }, (b, p) => {
    b.contact([0.6, 0.6]);
    b.tube('metal', p.color, [0.13, 0.17, p.height], [0, 0, 0], { seg: 12 });
    b.tube('metal', p.color, [0.19, 0.19, 0.09], [0, p.height * 0.72, 0], { seg: 12 });
    b.ball('metal', p.color, [0.17, 0.17, 0.17], [0, p.height, 0]);
  }),
  post_box: part('A round red letter box', { color: color('#c5302b') }, (b, p) => {
    b.contact([1.2, 1.2]);
    b.tube('satin', '#1c1f22', [0.5, 0.5, 0.25], [0, 0, 0], { seg: 22 });
    b.tube('satin', p.color, [0.44, 0.44, 1.9], [0, 0.25, 0], { seg: 22 });
    b.tube('satin', p.color, [0.3, 0.54, 0.24], [0, 2.15, 0], { seg: 22 });
    b.box('paint', '#15181a', [0.5, 0.08, 0.1], [0, 1.85, 0.4]);
    b.box('paint', '#fbf9f1', [0.34, 0.42, 0.04], [0, 1.25, 0.43]);
  }),
  pond: part('A round pond with a stone rim', { radius: length(4, 1, 20) }, (b, p) => {
    b.tube('stone', '#c2bbab', [p.radius + 0.35, p.radius + 0.4, 0.28], [0, 0, 0], { seg: 40 });
    b.tube('glaze', '#ffffff', [p.radius, p.radius, 0.02], [0, 0.275, 0], { seg: 40 });
    for (const i of seq(7)) b.tube('leaf', '#5b9a4c', [0.35, 0.35, 0.02], [Math.sin(i * 2.1) * p.radius * 0.65, 0.3, Math.cos(i * 2.1) * p.radius * 0.6], { seg: 10 });
  }),
  market_stall: part('A market stall with a striped canopy and crates of goods', { color: color('#3f8a63'), goods: z.enum(['fruit', 'flowers']).default('fruit') }, (b, p) => {
    b.contact([4, 2.4]);
    b.box('wood', '#8a5a35', [3.4, 0.14, 1.5], [0, 1.25, 0], { bevel: 0.03 });
    b.box('fabric', p.color, [3.4, 1.15, 0.05], [0, 0.1, 0.72]);
    for (const x of sides) for (const s of sides) b.box('wood', '#6b4327', [0.12, 3.5, 0.12], [x * 1.62, 0, s * 0.68]);
    for (const i of seq(7)) for (const s of sides) b.beam('fabric', i % 2 ? '#f7f1e3' : p.color, [(i - 3) * 0.54, 3.35, s * 1.15], [(i - 3) * 0.54, 4, 0], 0.54, 0.05);
    for (const i of seq(4)) {
      const x = (i - 1.5) * 0.82,
        tint = (p.goods === 'fruit' ? ['#d4392f', '#e9a531', '#7fae3b', '#b06fc4'] : ['#f0759a', '#f7d154', '#ffffff', '#b06fc4'])[i];
      b.box('wood', '#b98450', [0.74, 0.28, 0.9], [x, 1.39, 0.12], { bevel: 0.02 });
      for (const k of seq(9)) b.ball('satin', tint, [0.13, 0.12, 0.13], [x + ((k % 3) - 1) * 0.22, 1.72 + (k % 2) * 0.06, 0.12 + (Math.floor(k / 3) - 1) * 0.27], { detail: 1 });
    }
    b.rest([0, 1.4, 0.5], [3, 0.4]);
  }),
  fuel_canopy: part(
    'A gas station canopy on columns with bright ceiling lights and a name band. Cars drive through along x',
    { width: length(13, 5, 30), depth: length(8, 3, 20), height: length(5.4, 3.5, 9), color: color('#d8362f'), name: text('FUEL STOP', 22) },
    (b, p) => {
      const { width: w, depth: d, height: h } = p;
      for (const x of sides) for (const s of sides) {
        b.box('concrete', '#c9c6bd', [0.8, 0.3, 0.8], [x * w * 0.34, 0, s * d * 0.3], { bevel: 0.05 });
        b.box('satin', '#f1efe8', [0.42, h, 0.42], [x * w * 0.34, 0, s * d * 0.3], { bevel: 0.04 });
      }
      b.box('satin', '#f4f2ec', [w, 0.75, d], [0, h, 0], { bevel: 0.05 });
      for (const s of sides) {
        b.box('satin', p.color, [w + 0.08, 0.36, 0.08], [0, h + 0.2, s * (d / 2 + 0.02)]);
        b.box('satin', p.color, [0.08, 0.36, d + 0.08], [s * (w / 2 + 0.02), h + 0.2, 0]);
      }
      b.print({ kind: 'sign', text: p.name, ink: '#ffffff', paper: p.color, font: 'bold' }, [Math.min(w * 0.6, 1 + p.name.length * 0.5), 0.62], [0, h + 0.38, d / 2 + 0.07]);
      for (const x of [-0.3, 0, 0.3]) for (const s of sides) {
        b.box('lit', '#fff3d6', [1.7, 0.06, 0.6], [x * w, h - 0.05, s * d * 0.2]);
        b.lamp([x * w, h - 0.4, s * d * 0.2], '#fff0d0', 6);
      }
    },
  ),
  fuel_pump: part('A gas pump with a number, hose and nozzle, facing +z, on a raised island', { color: color('#d8362f'), number: count(4, 1, 99) }, (b, p) => {
    b.contact([2.6, 1.7]);
    b.box('concrete', '#c9c6bd', [2.4, 0.16, 1.3], [0, 0, 0], { bevel: 0.05 });
    b.box('satin', p.color, [1.04, 1.5, 0.62], [0, 0.14, 0], { bevel: 0.05 });
    b.box('satin', '#f4f1e8', [1, 0.76, 0.54], [0, 1.6, 0], { bevel: 0.04 });
    b.box('satin', p.color, [1.12, 0.24, 0.66], [0, 2.34, 0], { bevel: 0.05 });
    for (const s of sides)
      b.put([0, 0, 0], s > 0 ? 0 : 180, () => {
        b.box('paint', '#161b22', [0.8, 0.44, 0.03], [0, 1.82, 0.27]);
        b.print({ kind: 'lines', lines: ['$ 33.71', '9.660'], ink: '#1c2a1e', paper: '#c7d8b4', font: 'neat' }, [0.74, 0.38], [0, 2.04, 0.29], undefined, 'screen');
        for (const i of seq(3)) b.box('satin', ['#5fae57', '#e9b93e', '#3f7fae'][i], [0.2, 0.09, 0.04], [(i - 1) * 0.27, 1.68, 0.27]);
        b.print({ kind: 'round', text: String(p.number), ink: '#1d2029', paper: '#ffffff', border: '#f7d04a' }, [0.52, 0.52], [0, 1.2, 0.325]);
      });
    b.box('satin', '#2a2e38', [0.16, 0.42, 0.3], [0.58, 1.12, 0], { bevel: 0.02 });
    b.box('satin', '#2f8f55', [0.12, 0.14, 0.36], [0.7, 1.42, 0.06], { bevel: 0.03 });
    b.box('satin', '#2f8f55', [0.09, 0.32, 0.1], [0.7, 1.16, -0.02], { bevel: 0.02 });
    const way: [number, number, number][] = [[0.7, 1.18, -0.02], [0.75, 0.7, -0.06], [0.88, 0.36, -0.1], [1.02, 0.46, -0.12], [1.06, 1.1, -0.12], [0.98, 1.8, -0.1], [0.78, 2.24, -0.08], [0.5, 2.42, -0.06]];
    for (const [i, q] of way.slice(1).entries()) b.rod('satin', '#23262d', way[i], q, 0.04, 0.04, 8);
  }),
  price_sign: part('A tall gas station sign with a name and fuel prices, facing +z', { color: color('#d8362f'), name: text('FUEL STOP', 14), height: length(6.4, 3, 12) }, (b, p) => {
    const h = p.height;
    b.contact([2.6, 1.2]);
    for (const s of sides) b.box('satin', '#4b505c', [0.2, h - 0.2, 0.24], [s * 1.05, 0, 0]);
    b.box('satin', '#f4f2ec', [2.6, 3.4, 0.36], [0, h - 3.4, 0], { bevel: 0.05 });
    for (const s of sides)
      b.put([0, 0, 0], s > 0 ? 0 : 180, () => {
        b.print({ kind: 'sign', text: p.name, ink: '#ffffff', paper: p.color, font: 'bold' }, [2.4, 0.95], [0, h - 0.62, 0.19]);
        for (const [i, [name, cost]] of [['REGULAR', '3.49'], ['PLUS', '3.79'], ['DIESEL', '3.99']].entries())
          b.print({ kind: 'sign', text: name + '  ' + cost, ink: '#ffe08a', paper: '#1d232c', font: 'bold' }, [2.3, 0.62], [0, h - 1.5 - i * 0.7, 0.19], undefined, 'screen');
      });
  }),
  scaffold: part('Scaffolding along x in front of a half-built brick wall, with planks and a ladder', { length: length(10, 4, 30), floors: count(2, 1, 4), color: color('#b5684a') }, (b, p) => {
    const [w, s] = [p.length, 2.3],
      n = Math.max(2, Math.round(w / 2.5));
    // The wall steps down toward one end, where it is still being laid.
    for (const i of seq(n * 2)) {
      const tall = p.floors * s * (i < n ? 1 : 1 - ((i - n + 1) / n) * 0.6);
      b.box('brick', p.color, [w / (n * 2) + 0.01, tall, 0.5], [((i + 0.5) / (n * 2) - 0.5) * w, 0, -1.6]);
    }
    for (const i of seq(n + 1)) for (const z of [0, -1.1]) b.tube('metal', '#aeb4bb', [0.06, 0.06, p.floors * s + 1.1], [(i / n - 0.5) * w, 0, z], { seg: 8 });
    for (const f of seq(p.floors)) {
      const y = (f + 1) * s;
      for (const z of [0, -1.1]) for (const up of [0, 1]) if (up === 0 || z === 0) b.rod('metal', '#aeb4bb', [-w / 2, y + up - 0.08, z], [w / 2, y + up - 0.08, z], 0.05, 0.05, 6);
      for (const k of seq(3)) b.box('wood', '#c39a62', [w, 0.07, 0.34], [0, y, -0.18 - k * 0.37]);
      for (const i of seq(n)) if ((i + f) % 2) b.rod('metal', '#aeb4bb', [(i / n - 0.5) * w, y - s, 0.02], [((i + 1) / n - 0.5) * w, y - 0.1, 0.02], 0.04, 0.04, 6);
    }
    for (const e of sides) b.beam('wood', '#d9b06a', [w * 0.3 + e * 0.28, 0, 1], [w * 0.3 + e * 0.28, s + 0.7, 0.12], 0.09, 0.09);
    for (const k of seq(8)) {
      const u = (k + 0.7) / 8.4;
      b.box('wood', '#d9b06a', [0.56, 0.06, 0.08], [w * 0.3, u * (s + 0.7), 1 - 0.88 * u]);
    }
  }),
  site_stuff: part('Building materials: a stack of bricks, cement bags, a wheelbarrow or traffic cones', { kind: z.enum(['bricks', 'bags', 'barrow', 'cones']).default('bricks') }, (b, p) => {
    b.contact([2, 1.6]);
    if (p.kind === 'bricks') {
      b.box('wood', '#b98a5a', [1.7, 0.16, 1.1], [0, 0, 0]);
      for (const y of seq(4)) for (const i of seq(4)) for (const k of sides) b.box('satin', b.rand.pick(['#b5593f', '#a94f38', '#c26a4c']), [0.38, 0.2, 0.48], [(i - 1.5) * 0.4 + (y % 2) * 0.02, 0.16 + y * 0.215, k * 0.25], { bevel: 0.015 });
      for (const i of seq(2)) b.box('satin', '#b5593f', [0.38, 0.2, 0.48], [-0.4 + i * 0.6, 1.02, 0.1], { rot: [0, 14 + i * 30, 0], bevel: 0.015 });
    } else if (p.kind === 'bags') {
      for (const [x, y, a] of [[-0.5, 0, 4], [0.5, 0, -6], [0, 0.3, 8]]) b.box('fabric', '#d9d2c2', [0.95, 0.3, 0.7], [x, y, 0], { rot: [0, a, 0], bevel: 0.12 });
    } else if (p.kind === 'barrow') {
      b.box('satin', '#3f7f5b', [1.1, 0.42, 0.8], [0, 0.42, 0], { bevel: 0.1 });
      b.box('paint', '#9c9a93', [0.9, 0.06, 0.62], [0, 0.82, 0], { bevel: 0.02 });
      b.tube('paint', '#1b1c20', [0.28, 0.28, 0.16], [0.75, 0.28, -0.08], { rot: [90, 0, 0], seg: 18 });
      for (const s of sides) {
        b.rod('wood', '#b98a5a', [0.75, 0.3, s * 0.16], [-1.15, 0.72, s * 0.34], 0.045, 0.045, 6);
        b.rod('metal', '#4b505c', [-0.35, 0.45, s * 0.3], [-0.42, 0, s * 0.32], 0.04, 0.04, 6);
      }
    } else
      for (const i of seq(3)) {
        const [x, z] = [(i - 1) * 0.8, (i % 2) * 0.25];
        b.box('satin', '#23262d', [0.5, 0.06, 0.5], [x, 0, z], { bevel: 0.02 });
        b.tube('satin', '#f26a1b', [0.04, 0.19, 0.78], [x, 0.06, z], { seg: 16 });
        b.tube('satin', '#f6f3ea', [0.092, 0.13, 0.2], [x, 0.4, z], { seg: 16 });
      }
  }),
};
