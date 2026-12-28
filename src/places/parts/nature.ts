import { z } from 'zod';
import { shade, type Vec } from '../builder.ts';
import { color, count, flag, length, part, seq, sides } from './define.ts';

const palettes = {
  green: ['#5d9f45', '#4c8a3f', '#7bb654'],
  fresh: ['#6fb58a', '#58a07a', '#93cba0'],
  dark: ['#3d7348', '#33633f', '#518a55'],
  blossom: ['#fbb9dd', '#f4a3d2', '#ffd3ea'],
  autumn: ['#e0902f', '#c96a28', '#efb23f'],
};
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const nature = {
  tree: part(
    'A tree. kind: round, tall, wide (spreading, good as a park centerpiece), pine or bare',
    { kind: z.enum(['round', 'tall', 'wide', 'pine', 'bare']).default('round'), leaves: z.enum(['green', 'fresh', 'dark', 'blossom', 'autumn']).default('green'), height: length(8, 1, 30), bark: color('#6b4a38') },
    (b, p) => {
      const h = p.height,
        tints = palettes[p.leaves],
        r = b.rand;
      if (!b.low) b.contact([h * 0.3, h * 0.3], [0, 0, 0], 0.7);
      if (p.kind === 'pine') {
        b.tube('bark', p.bark, [h * 0.02, h * 0.04, h * 0.3], [0, 0, 0], { seg: 8 });
        const n = b.low ? 3 : 5;
        for (const i of seq(n)) {
          const k = i / n;
          b.tube('leaf', shade(tints[i % 3], 0.85 + k * 0.2), [h * 0.05 * (1 - k), h * 0.24 * (1 - k * 0.75), h * 0.34], [0, h * (0.16 + k * 0.66), 0], { seg: b.low ? 6 : 11 });
        }
        return;
      }
      const wide = p.kind === 'wide',
        tall = p.kind === 'tall',
        trunk = h * (wide ? 0.27 : tall ? 0.34 : 0.4),
        girth = h * (wide ? 0.04 : 0.032),
        lean = r.between(-0.03, 0.03) * h;
      b.rod('bark', p.bark, [0, -0.1, 0], [lean, trunk, 0], girth * 1.25, girth * 0.82, 10);
      if (!b.low)
        for (const i of seq(6)) {
          const [s, c] = [Math.sin(i * 1.05 + 0.4) * girth * 2.7, Math.cos(i * 1.05 + 0.4) * girth * 2.7];
          b.rod('bark', p.bark, [0, girth * 1.4, 0], [s, -0.08, c], girth * 0.55, girth * 0.22, 6);
        }
      // Main boughs, then twigs, then foliage around their ends.
      const tips: Vec[] = [];
      for (const i of seq(b.far ? 1 : b.low ? 3 : wide ? 8 : 5)) {
        const a = i * 2.4 + r.between(-0.3, 0.3),
          out = h * (wide ? r.between(0.26, 0.44) : tall ? r.between(0.08, 0.14) : r.between(0.13, 0.21)),
          rise = h * (wide ? r.between(0.2, 0.5) : r.between(0.28, 0.44));
        const elbow: Vec = [lean + Math.sin(a) * out * 0.45, trunk + rise * 0.42, Math.cos(a) * out * 0.45],
          tip: Vec = [lean + Math.sin(a) * out, trunk + rise, Math.cos(a) * out];
        b.rod('bark', p.bark, [lean, trunk - girth * (i % 3) * 0.6, 0], elbow, girth * 0.62, girth * 0.42, 7);
        b.rod('bark', p.bark, elbow, tip, girth * 0.42, girth * 0.12, 6);
        tips.push(tip);
        if (b.low) continue;
        for (const s of sides) {
          const t: Vec = [elbow[0] + Math.sin(a + s * 0.9) * out * 0.65, elbow[1] + rise * r.between(0.2, 0.42), elbow[2] + Math.cos(a + s * 0.9) * out * 0.65];
          b.rod('bark', p.bark, elbow, t, girth * 0.26, girth * 0.08, 5);
          tips.push(t);
        }
      }
      if (p.kind === 'bare') return;
      if (!wide || b.low) tips.push([lean, h * 0.88, 0], [lean, h * 0.68, 0]);
      const size = h * (wide ? 0.085 : tall ? 0.115 : 0.12) * (b.low ? 1.75 : 1),
        cards = p.leaves === 'blossom' ? 'petals' : 'foliage';
      for (const [i, tip] of tips.entries())
        for (const k of seq(b.low ? 1 : wide ? 3 : 2)) {
          const s = size * r.between(0.78, 1.2) * (k ? 0.72 : 1),
            jump = () => r.between(-1, 1) * size * 1.25;
          const at: Vec = k ? [tip[0] + jump(), tip[1] + r.between(-0.45, 0.9) * size, tip[2] + jump()] : tip,
            tint = tints[(i + k) % 3];
          if (b.low) {
            b.ball('leaf', tint, [s * 1.12, s * 0.86, s * 1.12], at, { detail: 1, dent: 0.14, dark: 0.3 });
            // A few large tufts break up the outline from afar.
            if (!b.far)
              for (const c of seq(wide ? 14 : 9)) {
                const y = 1 - (1.7 * (c + 0.5)) / (wide ? 14 : 9),
                  a = c * 2.4 + i,
                  q = Math.sqrt(1 - y * y);
                const n: Vec = [Math.sin(a) * q, y, Math.cos(a) * q];
                b.card(cards, shade(tint, 0.78 + 0.14 * (y + 1)), s * 1.15, [at[0] + n[0] * s * 1.1, at[1] + n[1] * s * 0.86, at[2] + n[2] * s * 1.1], n, c * 77);
              }
            continue;
          }
          // Clusters of leaves or blossom around a small dark heart. They lean up
          // toward the light, so the canopy stays bright from below.
          b.ball('leaf', shade(tint, 0.8), [s * 0.72, s * 0.5, s * 0.72], at, { detail: 1, dent: 0.16, dark: 0.1 });
          for (const _ of seq(wide ? 24 : 30)) {
            const y = r.between(-0.9, 1),
              a = r() * Math.PI * 2,
              q = Math.sqrt(1 - y * y),
              out = r.between(0.55, 1.15);
            const n: Vec = [Math.sin(a) * q, y, Math.cos(a) * q];
            const spot: Vec = [at[0] + n[0] * s * 1.2 * out, at[1] + n[1] * s * 0.85 * out, at[2] + n[2] * s * 1.2 * out];
            b.card(cards, shade(tint, 0.74 + 0.13 * (y + 1) * out + r() * 0.08), s * r.between(0.62, 1), spot, n, r() * 360);
          }
        }
    },
  ),
  bush: part('A round garden bush, optionally flowering', { size: length(1.4, 0.3, 6), color: color('#4c8a3f'), flowers: hex.optional() }, (b, p) => {
    b.contact([p.size * 1.7, p.size * 1.5]);
    for (const i of seq(b.low ? 1 : 4)) {
      const s = (p.size / 2) * (i ? 0.72 : 1);
      b.ball('leaf', shade(p.color, 0.92 + i * 0.05), [s, s * 0.9, s], [i ? Math.sin(i * 2.1) * p.size * 0.36 : 0, s * 0.7, i ? Math.cos(i * 2.1) * p.size * 0.3 : 0], { dent: 0.12, dark: 0.45 });
    }
    if (p.flowers && !b.low)
      for (const i of seq(16)) {
        const a = i * 2.4,
          k = i / 16;
        b.ball('paint', p.flowers, [0.075, 0.075, 0.075], [Math.sin(a) * p.size * (0.72 - k * 0.45), p.size * (0.25 + k * 0.52), Math.cos(a) * p.size * (0.66 - k * 0.42)], { detail: 0 });
      }
  }),
  hedge: part('A clipped hedge along x', { length: length(6, 0.5, 60), height: length(1.3, 0.3, 6), depth: length(0.9, 0.3, 4), color: color('#3f7a3f') }, (b, p) => {
    b.contact([p.length + 0.5, p.depth + 0.7]);
    b.box('leaf', p.color, [p.length, p.height, p.depth], [0, 0, 0], { bevel: 0.16 });
    if (b.low) return;
    const list = [],
      d = () => b.rand.between(-0.1, 0.1);
    for (const i of seq(Math.round(p.length * 42))) {
      const top = i % 3 === 0,
        s = b.rand.chance(0.5) ? 1 : -1,
        x = b.rand.between(-0.5, 0.5) * p.length;
      const o: Vec = top ? [x, p.height, b.rand.between(-0.5, 0.5) * p.depth] : [x, b.rand.between(0.05, 0.98) * p.height, (s * p.depth) / 2];
      list.push({
        points: [[o[0] + d(), o[1] + d(), o[2] + d()], [o[0] + d(), o[1] + d(), o[2] + d()], [o[0] + d(), o[1] + 0.08, o[2] + (top ? d() : s * 0.07)]] as Vec[],
        normal: (top ? [0, 1, 0] : [0, 0.5, s]) as Vec,
        color: shade(p.color, b.rand.between(0.85, 1.15)),
      });
    }
    b.shards(list);
  }),
  flowers: part('A flower bed, or a planter box full of flowers when `box` has a color', { size: z.tuple([length(3, 0.3, 20), length(0.9, 0.2, 10)]).default([3, 0.9]), box: hex.optional(), colors: z.array(hex).min(1).max(5).default(['#f0759a', '#f7d154', '#ffffff', '#b06fc4']) }, (b, p) => {
    const [w, d] = p.size,
      y = p.box ? 0.5 : 0.08;
    if (p.box) {
      b.contact([w + 0.4, d + 0.4]);
      b.box('wood', p.box, [w, y, d], [0, 0, 0], { bevel: 0.03 });
    }
    b.box('carpet', '#4a3325', [w - 0.12, 0.05, d - 0.12], [0, y - 0.02, 0]);
    const n = Math.min(120, Math.round(w * d * 13)),
      blades = [];
    for (const i of seq(b.low ? Math.ceil(n / 5) : n)) {
      const x = b.rand.between(-0.5, 0.5) * (w - 0.2),
        at = b.rand.between(-0.5, 0.5) * (d - 0.2),
        h = b.rand.between(0.22, 0.45);
      b.ball('paint', p.colors[i % p.colors.length], [0.1, 0.06, 0.1], [x, y + h, at], { detail: 0 });
      if (b.low) continue;
      for (const s of sides) blades.push({ points: [[x - 0.05, y, at], [x + 0.05, y, at + 0.03], [x + s * 0.12, y + h * 0.95, at + s * 0.06]] as Vec[], normal: [0, 1, 0.3] as Vec, color: i % 2 ? '#4c8a3f' : '#6aa552' });
    }
    b.shards(blades);
  }),
  scatter: part(
    'Grass blades, petals or fallen leaves spread over an area. `clear` keeps strips free, each as [x, z, width, depth]',
    { kind: z.enum(['grass', 'petals', 'leaves']).default('grass'), size: z.tuple([length(20, 1, 80), length(20, 1, 80)]).default([20, 20]), density: length(8, 0.1, 40), colors: z.array(hex).max(5).optional(), clear: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])).max(8).default([]) },
    (b, p) => {
      if (b.low) return;
      const tints = p.colors ?? { grass: ['#6fae48', '#5c9a3e', '#86bf58'], petals: ['#f3bcd8', '#ffd9ea', '#e8a3c8'], leaves: ['#e0902f', '#c96a28', '#efc14a'] }[p.kind];
      const [w, d] = p.size,
        list = [];
      for (const i of seq(Math.min(9000, Math.round(w * d * p.density)))) {
        const x = b.rand.between(-0.5, 0.5) * w,
          at = b.rand.between(-0.5, 0.5) * d,
          a = b.rand() * 6.28,
          [s, c] = [Math.sin(a), Math.cos(a)],
          k = b.rand();
        if (p.clear.some(([cx, cz, cw, cd]) => Math.abs(x - cx) < cw / 2 && Math.abs(at - cz) < cd / 2)) continue;
        if (p.kind === 'grass') {
          const h = 0.07 + k * 0.1;
          list.push({ points: [[x - c * 0.028, 0, at - s * 0.028], [x + c * 0.028, 0, at + s * 0.028], [x + s * 0.06, h, at + c * 0.06]] as Vec[], normal: [0, 1, 0] as Vec, color: tints[i % tints.length] });
        } else {
          const r = p.kind === 'petals' ? 0.075 + k * 0.04 : 0.11 + k * 0.08,
            y = 0.02 + k * 0.03;
          list.push({ points: [[x - c * r, y, at - s * r], [x + s * r * 0.6, y + 0.02, at - c * r * 0.6], [x + c * r, y, at + s * r], [x - s * r * 0.6, y + 0.03, at + c * r * 0.6]] as Vec[], normal: [0, 1, 0] as Vec, color: tints[i % tints.length] });
        }
      }
      b.shards(list);
    },
  ),
  hills: part('Distant rolling hills with trees, spread along x', { width: length(120, 10, 500), height: length(14, 2, 80), depth: length(30, 5, 120), color: color('#7fb069'), count: count(6, 1, 20), trees: flag(true) }, (b, p) => {
    for (const i of seq(p.count)) {
      const x = ((i + 0.5) / p.count - 0.5) * p.width + b.rand.between(-0.2, 0.2) * (p.width / p.count),
        h = p.height * b.rand.between(0.6, 1),
        w = (p.width / p.count) * b.rand.between(0.85, 1.25),
        at = b.rand.between(-0.3, 0.3) * p.depth;
      b.ball('leaf', shade(p.color, b.rand.between(0.9, 1.08)), [w, h, p.depth], [x, 0, at], { detail: 3, dent: 0.05, dark: 0.15 });
      if (!p.trees) continue;
      for (const k of seq(6)) {
        const u = b.rand.between(-0.65, 0.65),
          v = b.rand.between(0.1, 0.6),
          y = h * Math.sqrt(Math.max(0, 1 - u * u - v * v)) - 0.4,
          s = b.rand.between(1.4, 2.6);
        b.ball('leaf', k % 2 ? '#4f8a4b' : '#5d9a55', [s, s * 1.15, s], [x + u * w, y + s * 0.7, at + v * p.depth], { detail: 0, dent: 0.1, dark: 0.4 });
      }
    }
  }),
  clouds: part('Puffy clouds spread along x. `at` sets their height', { width: length(120, 5, 600), count: count(6, 1, 30), size: length(7, 0.5, 40), color: color('#ffffff') }, (b, p) => {
    for (const i of seq(p.count)) {
      const x = ((i + 0.5) / p.count - 0.5) * p.width + b.rand.between(-0.3, 0.3) * (p.width / p.count),
        y = b.rand.between(-0.6, 1.2) * p.size,
        s = p.size * b.rand.between(0.6, 1.15);
      for (const [k, [dx, dy, r]] of [[0, 0.12, 0.42], [-0.45, 0, 0.3], [0.46, 0.02, 0.33], [0.2, 0.25, 0.3], [-0.8, -0.06, 0.18], [0.84, -0.05, 0.2]].entries())
        b.ball('paint', p.color, [s * r * 1.15, s * r * 0.8, s * r], [x + dx * s, y + dy * s, (k % 2) * s * 0.15], { detail: 2, dent: 0.06, dark: 0.12 });
    }
  }),
};
