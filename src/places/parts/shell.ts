import { z } from 'zod';
import type { Builder, Layer, Vec } from '../builder.ts';
import { shade } from '../builder.ts';
import { color, count, flag, length, part, seq, sides } from './define.ts';

// Floors, walls, openings, ceilings and stairs.
export const floors = ['boards', 'tile', 'terrazzo', 'carpet', 'concrete', 'asphalt', 'paving', 'cobble', 'grass', 'paint'] as const;
export const walls = ['plaster', 'paper', 'brick', 'stone', 'siding', 'tile', 'boards', 'paint'] as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const opening = z.object({
  kind: z.enum(['window', 'door', 'glass-door', 'arch']),
  x: z.number().min(-40).max(40), // from the middle of the wall, to the right seen from inside
  w: length(2.4, 0.4, 20),
  h: length(2.4, 0.4, 8),
  y: z.number().min(0).max(16).optional(), // height of the sill
  frame: color('#f4efe4'),
  color: color('#7a4a2b'),
  open: z.number().min(0).max(110).default(0), // degrees a door stands open
  bars: count(2, 1, 6),
  curtains: hex.optional(),
  blind: hex.optional(),
});
export type Opening = z.infer<typeof opening>;

const thick = 0.24,
  OUT = 34; // how far a room carries on past a hidden wall
export function drawDoor(b: Builder, o: Opening, y: number) {
  const { w, h } = o;
  const leaf = () => {
    b.box('wood', o.color, [w - 0.08, h - 0.05, 0.12], [w / 2, 0.02, 0], { bevel: 0.02 });
    if (o.kind === 'glass-door') {
      b.box('glaze', '#ffffff', [w * 0.62, h * 0.5, 0.14], [w / 2, h * 0.38, 0]);
    } else
      for (const s of sides)
        for (const [at, tall] of [
          [0.1, 0.36],
          [0.54, 0.37],
        ])
          b.box('wood', shade(o.color, 0.88), [w * 0.34, h * tall, 0.15], [w / 2 + s * w * 0.21, h * at, 0], { bevel: 0.03 });
    b.ball('metal', '#e2bd62', [0.075, 0.075, 0.19], [w * 0.87, h * 0.46, 0], { detail: 1 });
  };
  b.put([-w / 2, y, 0], -o.open, leaf);
}
function drawOpening(b: Builder, o: Opening, y: number) {
  const { w, h } = o,
    t = 0.17;
  // Casing on both faces of the wall.
  const trim = (at: Vec, size: Vec) => b.box('satin', o.frame, size, at, { bevel: 0.025 });
  const deep = thick + 0.14;
  for (const s of sides) trim([s * (w / 2 + t / 2 - 0.03), y, 0], [t, h, deep]);
  trim([0, y + h - 0.03, 0], [w + t * 2 + 0.12, t + 0.04, deep + 0.06]);
  if (o.kind === 'window') {
    // A deep sill would stick out through the curtains.
    trim([0, y - 0.12, o.curtains ? 0 : 0.08], [w + t * 2 + 0.16, 0.12, deep + (o.curtains ? 0.02 : 0.26)]);
    const cols = o.bars,
      rows = Math.max(1, Math.round((h / w) * cols));
    b.sheet('glass', '#dff3ff', [w, h], [0, y + h / 2, 0]);
    for (let i = 0; i <= cols; i++) b.box('satin', o.frame, [i % cols ? 0.06 : 0.12, h, 0.1], [(i / cols - 0.5) * w, y, 0]);
    for (let i = 0; i <= rows; i++) b.box('satin', o.frame, [w, i % rows ? 0.06 : 0.12, 0.1], [0, y + (i / rows) * h - 0.04, 0]);
    if (o.curtains) {
      b.rod('metal', '#6b5238', [-w / 2 - 0.65, y + h + 0.32, 0.3], [w / 2 + 0.65, y + h + 0.32, 0.3], 0.045);
      for (const s of sides) drapes(b, o.curtains, s * (w / 2 + 0.12), 0.72, y + h + 0.3, Math.max(0.15, y - 0.75));
    }
    if (o.blind)
      for (const i of seq(9)) b.box('satin', o.blind, [w + 0.1, 0.035, 0.16], [0, y + h - 0.1 - i * 0.12, 0.2], { rot: [28, 0, 0] });
  } else if (o.kind !== 'arch') drawDoor(b, o, y);
}
// Hanging cloth in soft folds.
export function drapes(b: Builder, tint: string, x: number, w: number, top: number, bottom: number) {
  const n = 5;
  for (const i of seq(n)) {
    const r = (w / n) * 0.62;
    b.tube('fabric', shade(tint, i % 2 ? 0.93 : 1), [r * 0.8, r, top - bottom], [x + ((i + 0.5) / n - 0.5) * w, bottom, 0.3 + (i % 2) * 0.05], { seg: 10 });
  }
}
type Finish = {
  finish: (typeof walls)[number];
  color: string;
  wainscot?: string;
  wainscotFinish?: (typeof walls)[number];
  wainscotHeight?: number;
  skirting?: string;
  cornice?: string;
};
// A wall along x with its room side facing +z.
export function drawWall(b: Builder, w: number, h: number, look: Finish, openings: Opening[]) {
  const list = [...openings].sort((p, q) => p.x - q.x);
  const panel = (x0: number, x1: number, y0: number, y1: number) => {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
    const line = look.wainscot ? (look.wainscotHeight ?? 1.9) : 0;
    const piece = (from: number, to: number, finish: Finish['finish'], tint: string) =>
      to - from > 0.01 && b.box(finish, tint, [x1 - x0, to - from, thick], [(x0 + x1) / 2, from, 0]);
    if (line > y0) piece(y0, Math.min(y1, line), look.wainscotFinish ?? look.finish, look.wainscot!);
    piece(Math.max(y0, line), y1, look.finish, look.color);
    if (line > y0 && line < y1) b.box('satin', shade(look.wainscot!, 0.85), [x1 - x0, 0.1, thick + 0.1], [(x0 + x1) / 2, line - 0.05, 0]);
    if (look.skirting && y0 < 0.01) b.box('satin', look.skirting, [x1 - x0, 0.28, thick + 0.1], [(x0 + x1) / 2, 0, 0], { bevel: 0.03 });
  };
  let x = -w / 2;
  for (const o of list) {
    const y = o.y ?? (o.kind === 'window' ? 1.5 : 0);
    panel(x, o.x - o.w / 2, 0, h);
    panel(o.x - o.w / 2, o.x + o.w / 2, 0, y);
    panel(o.x - o.w / 2, o.x + o.w / 2, y + o.h, h);
    b.put([o.x, 0, 0], 0, () => drawOpening(b, o, y));
    x = o.x + o.w / 2;
  }
  panel(x, w / 2, 0, h);
  if (look.cornice) b.box('satin', look.cornice, [w, 0.22, thick + 0.26], [0, h - 0.22, 0], { bevel: 0.06 });
}
const finish = {
  finish: z.enum(walls).default('plaster'),
  color: color('#e8dfc9'),
  wainscot: color('#ffffff').optional(),
  wainscotFinish: z.enum(walls).optional(),
  wainscotHeight: length(1.9, 0.3, 5).optional(),
  skirting: color('#f4efe4').optional(),
  cornice: color('#f4efe4').optional(),
};
export const shell = {
  room: part(
    'A closed room: floor, four walls with windows and doors, and a ceiling. Walls hide while the camera is behind them',
    {
      size: z.tuple([z.number().min(4).max(60), z.number().min(2.8).max(20), z.number().min(4).max(60)]).default([13, 5.4, 12]),
      ...finish,
      floor: z.enum(floors).default('boards'),
      floorColor: color('#a5713f'),
      ceiling: z.enum(['plain', 'panels', 'beams', 'none']).default('plain'),
      ceilingColor: color('#f3eee2'),
      north: z.array(opening).default([]),
      south: z.array(opening).default([]),
      east: z.array(opening).default([]),
      west: z.array(opening).default([]),
      // Colors for single walls, such as one accent wall.
      accents: z.partialRecord(z.enum(['north', 'south', 'east', 'west']), z.string().regex(/^#[0-9a-fA-F]{6}$/)).default({}),
    },
    (b, p) => {
      const [w, h, d] = p.size;
      b.shell = true;
      const gap = d / Math.max(2, Math.round(d / 2.6));
      const ceiling = ([wide, deep]: [number, number], [x, z]: [number, number]) => {
        b.sheet(p.ceiling === 'panels' ? 'ceiling' : 'plaster', p.ceilingColor, [wide, deep], [x, h, z], [90, 0, 0]);
        if (p.ceiling !== 'beams') return;
        // Beams keep their distance from one stretch of ceiling to the next.
        const first = Math.ceil((z - deep / 2 + d / 2) / gap - 0.5 + 1e-6);
        for (let i = first; (i + 0.5) * gap - d / 2 < z + deep / 2; i++) b.box('wood', '#6e4527', [wide, 0.3, 0.32], [x, h - 0.3, (i + 0.5) * gap - d / 2], { bevel: 0.03 });
      };
      // Floor and ceiling out past the room. The ceiling is only seen from below.
      const tile = (size: [number, number], [x, z]: [number, number]) => {
        b.floor(p.floor, p.floorColor, size, [x, 0, z]);
        if (p.ceiling !== 'none') ceiling(size, [x, z]);
      };
      b.floor(p.floor, p.floorColor, [w, d], [0, 0, 0]);
      const spots: [Layer, Vec, number, number][] = [
        ['north', [0, 0, -d / 2 - thick / 2], 0, w],
        ['south', [0, 0, d / 2 + thick / 2], 180, w],
        ['east', [w / 2 + thick / 2, 0, 0], -90, d],
        ['west', [-w / 2 - thick / 2, 0, 0], 90, d],
      ];
      for (const [side, at, turn, long] of spots) {
        b.layer = side;
        const name = side as 'north';
        b.wall(side, at, [Math.sin((turn * Math.PI) / 180), 0, Math.cos((turn * Math.PI) / 180)]);
        b.put(at, turn, () => {
          drawWall(b, long + thick * 2, h, { ...p, color: p.accents[name] ?? p.color }, p[name]);
          // Darkness gathered where surfaces meet.
          const z = thick / 2 + 0.012;
          b.sheet('corner', '#8a8a8a', [long, 1.1], [0, 0.55, z], [0, 0, 0], [0, 0, 1, 1]);
          b.sheet('corner', '#a0a0a0', [long, 1], [0, h - 0.5, z], [0, 0, 180], [0, 0, 1, 1]);
          for (const s of sides) b.sheet('corner', '#8a8a8a', [h, 0.9], [s * (long / 2 - 0.45), h / 2, z + 0.002], [0, 0, s * 90], [0, 0, 1, 1]);
        });
      }
      for (const [side, at, turn, long] of spots) {
        b.layer = side;
        b.put(at, turn, () => b.sheet('corner', '#9a9a9a', [long, 1.3], [0, 0.011, thick / 2 + 0.65], [-90, 0, 180], [0, 0, 1, 1]));
        b.layer = ('beyond_' + side) as Layer;
        const [dx, dz] = [Math.sign(Math.round(at[0])) * (w / 2 + OUT / 2), Math.sign(Math.round(at[2])) * (d / 2 + OUT / 2)];
        tile(dx ? [OUT, d] : [w, OUT], [dx, dz]);
        // The walls on either side carry on past it.
        for (const [next, from, angle] of spots) {
          if (Boolean(from[0]) === Boolean(at[0])) continue;
          b.layer = `beyond_${side}_${next}` as Layer;
          b.put([from[0] || dx + Math.sign(dx) * thick, 0, from[2] || dz + Math.sign(dz) * thick], angle, () =>
            drawWall(b, OUT, h, { ...p, color: p.accents[next as 'north'] ?? p.color }, []),
          );
        }
      }
      for (const [across, z] of [['north', -1], ['south', 1]] as const)
        for (const [along, x] of [['east', 1], ['west', -1]] as const) {
          b.layer = `corner_${across}_${along}`;
          tile([OUT, OUT], [(x * (w + OUT)) / 2, (z * (d + OUT)) / 2]);
        }
      if (p.ceiling === 'none') return;
      b.layer = 'top';
      b.wall('top', [0, h, 0], [0, -1, 0]);
      ceiling([w, d], [0, 0]);
    },
  ),
  wall: part(
    'A free-standing wall with optional windows and doors',
    { length: length(6), height: length(5.4, 0.3, 20), ...finish, openings: z.array(opening).default([]) },
    (b, p) => drawWall(b, p.length, p.height, p, p.openings),
  ),
  floor: part(
    'A flat area of any floor or ground material, optionally raised with an edge',
    { surface: z.enum(floors).default('boards'), color: color('#ffffff'), size: z.tuple([length(6, 0.2, 400), length(6, 0.2, 400)]).default([6, 6]), raise: z.number().min(0).max(4).default(0), edge: color('#b9b6ad') },
    (b, p) => {
      b.shell = true;
      if (p.raise > 0) {
        b.box('concrete', p.edge, [p.size[0], p.raise, p.size[1]], [0, -0.01, 0]);
        b.floor(p.surface, p.color, [p.size[0] - 0.3, p.size[1] - 0.3], [0, p.raise, 0]);
      } else b.floor(p.surface, p.color, [p.size[0], p.size[1]], [0, 0.004, 0]);
    },
  ),
  stairs: part(
    'A straight flight of stairs rising toward -z, with railings',
    { width: length(2.6, 1, 10), rise: length(5, 0.5, 14), steps: count(13, 2, 40), color: color('#8a5a35'), riser: color('#efe7d8'), rail: color('#6b4327'), rails: z.enum(['both', 'left', 'right', 'none']).default('both'), solid: flag(true) },
    (b, p) => {
      const run = 0.56,
        up = p.rise / p.steps,
        long = p.steps * run;
      for (const i of seq(p.steps)) {
        const z = -i * run - run / 2,
          y = i * up;
        b.box('paint', p.riser, [p.width - 0.06, p.solid ? y + up - 0.07 : up - 0.07, run], [0, p.solid ? 0 : y, z]);
        b.box('wood', p.color, [p.width, 0.09, run + 0.1], [0, y + up - 0.08, z + 0.05], { bevel: 0.03 });
        b.box('carpet', '#8d3d46', [p.width * 0.56, 0.03, run + 0.08], [0, y + up, z + 0.05]);
      }
      for (const s of sides) {
        if (p.rails === 'none' || (p.rails === 'left' && s > 0) || (p.rails === 'right' && s < 0)) continue;
        const x = s * (p.width / 2 - 0.08);
        for (const i of seq(p.steps)) for (const k of [0.25, 0.75]) b.box('satin', p.riser, [0.09, 1.38, 0.09], [x, i * up + up, -(i + k) * run]);
        b.beam('wood', p.rail, [x, up + 1.4, 0.05], [x, p.rise + 1.4, -long + run], 0.2, 0.14, 0.04);
        for (const [y, z] of [
          [0, 0.05],
          [p.rise, -long + 0.1],
        ]) {
          b.box('wood', p.rail, [0.27, 1.9, 0.27], [x, y, z], { bevel: 0.03 });
          b.ball('wood', p.rail, [0.17, 0.17, 0.17], [x, y + 2, z], { detail: 2 });
        }
      }
      b.stand([0, up * 3, -run * 2.5], 0, 'stand');
    },
  ),
  column: part('A square or round column', { height: length(5.4, 0.5, 20), size: length(0.6, 0.1, 4), color: color('#efe7d8'), round: flag(false) }, (b, p) => {
    if (p.round) b.tube('paint', p.color, [p.size / 2, p.size / 2, p.height], [0, 0, 0], { seg: 20 });
    else b.box('paint', p.color, [p.size, p.height, p.size], [0, 0, 0], { bevel: 0.04 });
    for (const y of [0, p.height - 0.25]) b.box('paint', p.color, [p.size * 1.35, 0.25, p.size * 1.35], [0, y, 0], { bevel: 0.05 });
  }),
  curtain: part('A pair of long curtains on a rail', { width: length(3.6, 1, 20), height: length(4, 1, 12), color: color('#b9566b') }, (b, p) => {
    b.rod('metal', '#6b5238', [-p.width / 2 - 0.4, p.height, 0.3], [p.width / 2 + 0.4, p.height, 0.3], 0.05);
    for (const s of sides) drapes(b, p.color, s * (p.width / 2 - 0.4), 0.95, p.height, 0.05);
  }),
};
