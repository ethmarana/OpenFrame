import { Euler, Matrix4, Vector3 } from 'three';
import type { Part } from './schema.ts';

// Original starter props. Everything stands on y 0. Sizes suit the blocky cast:
// hands are 0.46 wide, hips sit at 0.97, and a teenager is about 2.4 tall.
type Vec = [number, number, number];
type Extra = Partial<Pick<Part, 'turn' | 'finish' | 'round' | 'taper' | 'text' | 'ink' | 'points' | 'screen' | 'grows'>>;
type PartInput = Pick<Part, 'shape' | 'size' | 'color' | 'at'> & Extra;
const part = (shape: Part['shape'], size: Vec, at: Vec, color: string, more: Extra = {}): PartInput => ({ shape, size, at, color, ...more });
const box = (size: Vec, at: Vec, color: string, more?: Extra) => part('box', size, at, color, more);
const tube = (size: Vec, at: Vec, color: string, more?: Extra) => part('cylinder', size, at, color, more);
const ball = (size: Vec, at: Vec, color: string, more?: Extra) => part('sphere', size, at, color, more);
const ring = (size: Vec, at: Vec, color: string, more?: Extra) => part('torus', size, at, color, more);
const at4 = (v: Vec) => v.map((n) => +n.toFixed(4)) as Vec;
// Placed by its middle, which is easier for turned parts.
const mid = (shape: Part['shape'], size: Vec, [x, y, z]: Vec, color: string, more?: Extra) =>
  part(shape, size, at4([x, y - size[1] / 2, z]), color, more);
// A disc facing forward.
const disc = (wide: number, deep: number, at: Vec, color: string, more?: Extra) =>
  mid('cylinder', [wide, deep, wide], at, color, { ...more, turn: [90, 0, 0] });
const hoop = (wide: number, tube: number, at: Vec, color: string, more?: Extra) =>
  mid('torus', [wide, tube, wide], at, color, { ...more, turn: [90, 0, 0] });
const around = (n: number, make: (angle: number, i: number) => PartInput) =>
  Array.from({ length: n }, (_, i) => make((i / n) * Math.PI * 2, i));
const both = (make: (d: number) => PartInput) => [make(-1), make(1)];
const corners = (x: number, z: number, make: (at: [number, number]) => PartInput) =>
  [[-x, z], [x, z], [-x, -z], [x, -z]].map((c) => make(c as [number, number]));

// A round bar from one point to another.
const rod = (a: Vec, b: Vec, thick: number, color: string, more?: Extra) => {
  const [x, y, z] = b.map((v, i) => v - a[i]);
  const long = Math.hypot(x, y, z);
  const turn: Vec = [(Math.atan2(z, y) * 180) / Math.PI, 0, (-Math.asin(x / long) * 180) / Math.PI];
  return mid('cylinder', [thick, long, thick], a.map((v, i) => (v + b[i]) / 2) as Vec, color, { ...more, turn: at4(turn) });
};
// An outline seen from the side, in units from a corner, cut out across the width.
const cut = (points: [number, number][], thick: number, [x, y, z]: Vec, color: string, more?: Extra) => {
  const [us, vs] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [u0, v0] = [Math.min(...us), Math.min(...vs)];
  const [w, h] = [Math.max(...us) - u0, Math.max(...vs) - v0];
  const flat = points.map(([u, v]) => [+((u - u0) / w).toFixed(4), +((v - v0) / h).toFixed(4)] as [number, number]);
  return part('profile', at4([w, h, thick]), at4([x, y + v0, z + u0 + w / 2]), color, { ...more, points: flat, turn: [0, -90, 0] });
};
const arc = (cx: number, cy: number, r: number, from: number, to: number, n = 8): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
// A closed chain that lies round the neck: behind it, over the shoulders and down
// to a point on the chest. Heights count from the base of the neck.
const LOW = -0.47;
function chain(links: number, color: string): PartInput[] {
  const half: Vec[] = [[0.22, -0.005, -0.315], [0.36, 0.05, -0.2], [0.4, 0.06, 0], [0.365, 0.05, 0.19], [0.32, -0.02, 0.305], [0.2, -0.22, 0.322]];
  const path = [[0, -0.03, -0.325] as Vec, ...half, [0, -0.38, 0.325] as Vec, ...half.map(([x, y, z]) => [-x, y, z] as Vec).reverse()];
  const n = path.length;
  const at = (t: number) => {
    const i = Math.floor(t),
      u = t - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => path[(i + k + n) % n]);
    return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3)) as Vec;
  };
  // Even steps along the way.
  const fine = Array.from({ length: n * 40 + 1 }, (_, i) => at((i / 40) % n));
  const far = [0];
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + Math.hypot(...fine[i].map((v, k) => v - fine[i - 1][k])));
  const pitch = far.at(-1)! / links;
  const spot = (d: number) => new Vector3(...fine[far.findIndex((v) => v >= (d + far.at(-1)!) % far.at(-1)! - 1e-9)]);
  return Array.from({ length: links }, (_, i) => {
    const p = spot(i * pitch);
    const along = spot((i + 0.5) * pitch).sub(spot((i - 0.5) * pitch)).normalize();
    // Flat against the shoulders on top and against the chest in front; every other link stands on edge.
    const out = new Vector3(p.x * 0.4, p.y > 0.02 ? 1 : 0, p.y > 0.02 ? 0 : Math.sign(p.z)).normalize();
    const side = new Vector3().crossVectors(along, out).normalize();
    const face = i % 2 ? side : new Vector3().crossVectors(side, along);
    const m = new Matrix4().makeBasis(new Vector3().crossVectors(face, along), face, along);
    const e = new Euler().setFromRotationMatrix(m);
    return mid('torus', at4([0.072, 0.026, pitch * 1.42]), [p.x, p.y - LOW, p.z], color, { turn: at4([e.x, e.y, e.z].map((r) => (r * 180) / Math.PI) as Vec), finish: 'metal' });
  });
}

const wood = '#a8703f',
  darkWood = '#80502c',
  steel = '#4b505c';
// Nose toward +z. The fenders carry the wheel arches; the middle is a lower wedge.
function sportsCar(paint: string): PartInput[] {
  const dark = '#17191f';
  const [front, rear] = [1.62, -1.6];
  const fender: [number, number][] = [
    [-2.58, 0.34], ...arc(rear, 0.46, 0.56, 200, -20, 9), ...arc(front, 0.44, 0.54, 200, -20, 9),
    [2.55, 0.28], [2.62, 0.44], [2.4, 0.66], [1.95, 0.9], [1.55, 0.98], [0.95, 0.9], [0.1, 0.84], [-0.9, 0.98], [-1.5, 1.12], [-2.2, 1.08], [-2.62, 0.96],
  ];
  const middle: [number, number][] = [[-2.5, 0.3], [2.55, 0.26], [2.6, 0.42], [2.2, 0.62], [0.95, 0.86], [-1.3, 0.94], [-2.45, 0.98], [-2.6, 0.82]];
  const cabin: [number, number][] = [[-1.75, 0.92], [1.15, 0.84], [0.42, 1.27], [0.12, 1.35], [-0.35, 1.36], [-0.85, 1.28]];
  const roof: [number, number][] = [[-0.95, 1.29], [0.34, 1.29], [0.13, 1.375], [-0.35, 1.385], [-0.8, 1.345]];
  return [
    cut(middle, 1.7, [0, 0, 0], paint, { finish: 'glossy', round: 0.06 }),
    ...both((d) => cut(fender, 0.42, [d * 0.94, 0, 0], paint, { finish: 'glossy', round: 0.25 })),
    cut(cabin, 1.84, [0, 0, 0], '#1b2430', { finish: 'glossy', round: 0.1, taper: 0.74 }),
    cut(roof, 1.3, [0, 0, 0], paint, { finish: 'glossy', round: 0.2 }),
    ...both((d) => rod([d * 0.84, 0.88, 1.02], [d * 0.655, 1.325, 0.24], 0.07, paint, { finish: 'glossy' })),
    ...both((d) => rod([d * 0.85, 0.95, -1.55], [d * 0.64, 1.33, -0.78], 0.1, paint, { finish: 'glossy' })),
    ...[front, rear].flatMap((z) =>
      both((d) => mid('cylinder', [0.9, 0.36, 0.9], [d * 0.98, 0.45, z], '#1b1c20', { turn: [0, 0, 90] })).concat(
        both((d) => mid('cylinder', [0.64, 0.37, 0.64], [d * 0.985, 0.45, z], '#c5cad3', { turn: [0, 0, 90], finish: 'metal' })),
        both((d) => mid('star', [0.62, 0.62, 0.03], [d * 1.17, 0.45, z], '#3a3e48', { turn: [0, 90, 0], finish: 'metal' })),
      ),
    ),
    // Lights, from both ends.
    ...both((d) => mid('box', [0.4, 0.07, 0.3], [d * 0.92, 0.79, 2.21], '#fff6d8', { finish: 'glow', round: 0.3, turn: [30, d * 14, 0] })),
    mid('box', [1.95, 0.09, 0.05], [0, 0.86, -2.615], '#ff3a30', { finish: 'glow', round: 0.3 }),
    mid('box', [1.5, 0.2, 0.06], [0, 0.4, 2.595], dark, { round: 0.3 }),
    box([2.3, 0.06, 0.4], [0, 0.17, 2.42], dark, { round: 0.3 }),
    box([1.9, 0.24, 0.12], [0, 0.26, -2.55], dark, { round: 0.3 }),
    ...both((d) => box([0.16, 0.16, 2.1], [d * 1.06, 0.2, 0], dark, { round: 0.3 })),
    // Air intake behind each door, and mirrors.
    ...both((d) => mid('box', [0.03, 0.2, 0.5], [d * 1.145, 0.68, -0.72], dark, { round: 0.2, turn: [-14, 0, 0] })),
    ...both((d) => mid('box', [0.26, 0.13, 0.15], [d * 1.04, 1.0, 0.72], paint, { finish: 'glossy', round: 0.4 })),
    box([2.2, 0.06, 0.42], [0, 1.38, -2.32], dark, { round: 0.4 }),
    ...both((d) => box([0.07, 0.36, 0.26], [d * 0.7, 1.04, -2.3], dark, { round: 0.3 })),
  ];
}
type Entry = {
  id: string;
  name: string;
  description: string;
  attach: Partial<Record<'grip' | 'seat' | 'top' | 'neck', Vec>>;
  actions: ('hold' | 'sit' | 'place-on' | 'open' | 'wear' | 'read' | 'drink' | 'rock' | 'ride')[];
  parts: PartInput[];
};

export const props: Entry[] = [
  {
    id: 'phone',
    name: 'Phone',
    description: 'Smartphone with a working screen and a coral case. Fits in a hand.',
    attach: { grip: [0, 0.12, 0] },
    actions: ['hold', 'read'],
    parts: [
      box([0.32, 0.62, 0.05], [0, 0, 0], '#e4604f', { round: 0.45 }),
      box([0.285, 0.575, 0.012], [0, 0.0225, 0.024], '#1d2029', { round: 0.4, finish: 'glossy' }),
      box([0.25, 0.49, 0.006], [0, 0.065, 0.031], '#1d2029', { round: 0.2, screen: 'messages' }),
      box([0.11, 0.11, 0.02], [-0.07, 0.46, -0.032], '#c34a3b', { round: 0.4 }),
      tube([0.05, 0.02, 0.05], [-0.07, 0.505, -0.046], '#1d2029', { turn: [90, 0, 0], finish: 'glossy' }),
    ],
  },
  {
    id: 'cup',
    name: 'Mug',
    description: 'Ceramic mug of hot chocolate, teal with a cream stripe: cocoa, coffee, tea, warm drink.',
    attach: { grip: [0, 0, 0] },
    actions: ['hold', 'drink', 'place-on'],
    parts: [
      tube([0.3, 0.36, 0.3], [0, 0, 0], '#2f8f96', { taper: 1.08, finish: 'glossy' }),
      tube([0.327, 0.06, 0.327], [0, 0.2, 0], '#f3e6cb', { finish: 'glossy' }),
      ring([0.33, 0.03, 0.33], [0, 0.345, 0], '#2f8f96', { finish: 'glossy' }),
      tube([0.285, 0.008, 0.285], [0, 0.355, 0], '#5b3422', { finish: 'glossy' }),
      ring([0.22, 0.05, 0.24], [0.2, 0.155, 0], '#2f8f96', { turn: [90, 0, 0], finish: 'glossy' }),
      box([0.075, 0.05, 0.075], [-0.04, 0.35, 0.03], '#fbf3e4', { round: 0.3, turn: [0, 20, 0] }),
      box([0.075, 0.05, 0.075], [0.055, 0.35, -0.03], '#fbf3e4', { round: 0.3, turn: [0, 50, 0] }),
    ],
  },
  {
    id: 'note',
    name: 'Handwritten note',
    description: 'Unfolded paper note with handwriting. Its text can be changed.',
    attach: { grip: [0, 0.06, 0] },
    actions: ['hold', 'read', 'place-on'],
    parts: [
      box([0.5, 0.33, 0.012], [0, 0, 0.015], '#f6eed8', { round: 0.1, turn: [5, 0, 0] }),
      box([0.5, 0.33, 0.012], [0, 0.325, 0.015], '#fbf5e4', { round: 0.1, turn: [-5, 0, 0], text: 'Meet me\nafter school', ink: '#2c4a86' }),
      box([0.34, 0.008, 0.004], [-0.04, 0.24, 0.028], '#9aa9c9', { round: 0, turn: [5, 0, 0] }),
      box([0.38, 0.008, 0.004], [-0.02, 0.18, 0.023], '#9aa9c9', { round: 0, turn: [5, 0, 0] }),
      box([0.26, 0.008, 0.004], [-0.08, 0.12, 0.018], '#9aa9c9', { round: 0, turn: [5, 0, 0] }),
    ],
  },
  {
    id: 'book',
    name: 'Book',
    description: 'Thick hardcover storybook, plum with a gold star and a ribbon.',
    attach: { grip: [0, 0.05, 0] },
    actions: ['hold', 'read', 'open', 'place-on'],
    parts: [
      box([0.5, 0.64, 0.03], [0, 0, 0.075], '#7a2f56', { round: 0.3 }),
      box([0.5, 0.64, 0.03], [0, 0, -0.075], '#7a2f56', { round: 0.3 }),
      box([0.05, 0.64, 0.18], [-0.235, 0, 0], '#642345', { round: 0.4 }),
      box([0.44, 0.59, 0.125], [0.005, 0.025, 0], '#f3e8cc', { round: 0.03 }),
      box([0.38, 0.5, 0.006], [0.02, 0.07, 0.09], '#e0b54a', { round: 0, finish: 'metal' }),
      box([0.355, 0.475, 0.006], [0.02, 0.0825, 0.092], '#7a2f56', { round: 0 }),
      box([0.15, 0.15, 0.008], [0.02, 0.29, 0.093], '#e0b54a', { round: 0, finish: 'metal' }),
      box([0.15, 0.15, 0.008], [0.02, 0.29, 0.0935], '#e0b54a', { round: 0, finish: 'metal', turn: [0, 0, 45] }),
      box([0.2, 0.025, 0.006], [0.02, 0.17, 0.093], '#e0b54a', { round: 0, finish: 'metal' }),
      box([0.035, 0.12, 0.008], [0.1, -0.04, 0.02], '#d8503f', { round: 0 }),
    ],
  },
  {
    id: 'open-book',
    name: 'Open book',
    description: 'A book held open for reading, its pages toward the reader and its title toward us. Text sets the title, such as CALCULUS.',
    attach: { grip: [0, 0.05, 0] },
    actions: ['hold', 'read'],
    // The front of anything readable is the side that is read, so the pages are on it.
    parts: [
      ...both((d) => box([0.5, 0.66, 0.03], [d * 0.25, 0, 0.05], '#27508a', { round: 0.3, turn: [0, -d * 16, 0] })),
      box([0.07, 0.66, 0.04], [0, 0, -0.015], '#1d3d6b', { round: 0.4 }),
      ...both((d) => box([0.46, 0.6, 0.05], [d * 0.235, 0.03, 0.088], '#f6eedb', { round: 0.1, turn: [0, -d * 16, 0] })),
      box([0.36, 0.3, 0.006], [0.25, 0.2, 0.0285], '#f3c94c', { round: 0.05, turn: [0, -16, 0] }),
      box([0.4, 0.26, 0.008], [-0.255, 0.24, 0.032], '#f6eedb', { round: 0.05, turn: [0, -164, 0], text: 'CALCULUS', ink: '#1d3d6b' }),
      ...[0, 1, 2, 3, 4].flatMap((i) => both((d) => box([i === 4 ? 0.2 : 0.34, 0.022, 0.006], [d * 0.228, 0.5 - i * 0.095, 0.118], '#8a8272', { round: 0, turn: [0, -d * 16, 0] }))),
    ],
  },
  {
    id: 'backpack',
    name: 'Backpack',
    description: 'School backpack, orange with a navy pocket and leather straps.',
    attach: { grip: [0, 1.02, 0], top: [0, 0.95, 0] },
    actions: ['hold', 'wear', 'open', 'place-on'],
    parts: [
      box([0.78, 0.92, 0.4], [0, 0, 0], '#e2843a', { round: 0.4 }),
      box([0.8, 0.3, 0.43], [0, 0.63, 0.005], '#cf6f29', { round: 0.45 }),
      box([0.6, 0.4, 0.16], [0, 0.07, 0.2], '#2f4468', { round: 0.4 }),
      box([0.5, 0.025, 0.02], [0, 0.37, 0.275], '#e8c56a', { round: 0.3, finish: 'metal' }),
      ...both((d) => box([0.07, 0.42, 0.03], [d * 0.2, 0.38, 0.215], '#7b4c2d', { round: 0.3 })),
      ...both((d) => box([0.1, 0.07, 0.03], [d * 0.2, 0.49, 0.232], '#e8c56a', { round: 0.3, finish: 'metal' })),
      ...both((d) => box([0.13, 0.78, 0.06], [d * 0.22, 0.09, -0.225], '#2f4468', { round: 0.4 })),
      ring([0.26, 0.045, 0.2], [0, 0.92, -0.06], '#2f4468', { turn: [90, 0, 0] }),
    ],
  },
  {
    id: 'chair',
    name: 'Chair',
    description: 'Wooden chair with a red cushion for kitchens, classrooms and offices.',
    attach: { seat: [0, 0.72, 0], top: [0, 0.72, 0] },
    actions: ['sit'],
    parts: [
      box([1.12, 0.1, 1.05], [0, 0.55, 0], wood, { round: 0.3 }),
      box([1.0, 0.09, 0.93], [0, 0.635, 0.01], '#b8433c', { round: 0.45 }),
      ...corners(0.46, 0.43, ([x, z]) => box([0.12, 0.57, 0.12], [x, 0, z], darkWood, { round: 0.2 })),
      ...both((d) => box([0.12, 1.12, 0.11], [d * 0.48, 0.62, -0.47], darkWood, { round: 0.2 })),
      box([1.08, 0.24, 0.09], [0, 1.5, -0.47], wood, { round: 0.35 }),
      box([0.88, 0.13, 0.06], [0, 1.2, -0.47], wood, { round: 0.3 }),
      box([0.88, 0.13, 0.06], [0, 0.95, -0.47], wood, { round: 0.3 }),
      ...both((d) => box([0.07, 0.07, 0.8], [d * 0.46, 0.22, 0], darkWood, { round: 0.2 })),
    ],
  },
  {
    id: 'table',
    name: 'Table',
    description: 'Sturdy wooden table for a kitchen, cafe or classroom. Things can stand on it.',
    attach: { top: [0, 1.12, 0] },
    actions: ['place-on'],
    parts: [
      ...[-1.5, -0.5, 0.5, 1.5].map((i, n) => box([2.3, 0.11, 0.325], [0, 1.01, i * 0.33], n % 2 ? '#b57b48' : wood, { round: 0.18 })),
      ...both((d) => box([2.02, 0.17, 0.07], [0, 0.85, d * 0.5], darkWood, { round: 0.1 })),
      ...both((d) => box([0.07, 0.17, 1.0], [d * 0.98, 0.85, 0], darkWood, { round: 0.1 })),
      ...corners(1.0, 0.52, ([x, z]) => box([0.17, 1.02, 0.17], [x, 0, z], darkWood, { round: 0.15 })),
    ],
  },
  {
    id: 'bench',
    name: 'Park bench',
    description: 'Long park bench with wooden slats and iron sides. Seats two.',
    attach: { seat: [0, 0.69, 0.05], top: [0, 0.69, 0.05] },
    actions: ['sit', 'place-on'],
    parts: [
      ...[-0.36, -0.12, 0.12, 0.36].map((z, i) => box([3.3, 0.08, 0.205], [0, 0.61, z + 0.04], i % 2 ? '#b57440' : '#a86835', { round: 0.3 })),
      ...[0, 1, 2].map((i) => box([3.3, 0.21, 0.08], [0, 0.85 + i * 0.25, -0.42 - i * 0.055], i % 2 ? '#b57440' : '#a86835', { round: 0.3, turn: [-12, 0, 0] })),
      ...both((d) => box([0.1, 0.09, 1.0], [d * 1.42, 0.53, 0], steel, { finish: 'metal', round: 0.3 })),
      ...both((d) => box([0.1, 0.56, 0.1], [d * 1.42, 0, 0.42], steel, { finish: 'metal', round: 0.3 })),
      ...both((d) => box([0.1, 1.62, 0.1], [d * 1.42, 0, -0.47], steel, { finish: 'metal', round: 0.3, turn: [-7, 0, 0] })),
      ...both((d) => box([0.13, 0.07, 0.86], [d * 1.42, 0.98, 0.04], steel, { finish: 'metal', round: 0.4 })),
      ...both((d) => box([0.09, 0.42, 0.09], [d * 1.42, 0.58, 0.41], steel, { finish: 'metal', round: 0.3 })),
      ...both((d) => box([0.2, 0.05, 0.22], [d * 1.42, 0, 0.42], steel, { finish: 'metal', round: 0.3 })),
    ],
  },
  {
    id: 'lamp',
    name: 'Table lamp',
    description: 'Cozy bedside lamp with a glowing cream shade and a blue ceramic base.',
    attach: { grip: [0, 0.35, 0], top: [0, 1.08, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      tube([0.42, 0.05, 0.42], [0, 0, 0], darkWood),
      ball([0.38, 0.4, 0.38], [0, 0.03, 0], '#3f6fa8', { finish: 'glossy' }),
      tube([0.13, 0.1, 0.13], [0, 0.4, 0], '#3f6fa8', { finish: 'glossy' }),
      tube([0.045, 0.16, 0.045], [0, 0.48, 0], '#d9b453', { finish: 'metal' }),
      tube([0.72, 0.44, 0.72], [0, 0.58, 0], '#ffe3a8', { taper: 0.62, finish: 'glow' }),
      ring([0.75, 0.03, 0.75], [0, 0.57, 0], '#d99a55'),
      ring([0.47, 0.03, 0.47], [0, 1.005, 0], '#d99a55'),
      ball([0.06, 0.06, 0.06], [0, 1.02, 0], '#d9b453', { finish: 'metal' }),
    ],
  },
  {
    id: 'flower',
    name: 'Flower',
    description: 'Single pink daisy with a long stem, for giving to someone.',
    attach: { grip: [0, 0.14, 0] },
    actions: ['hold'],
    parts: [
      tube([0.04, 0.68, 0.04], [0, 0, 0], '#4c9a48'),
      ball([0.24, 0.04, 0.11], [0.11, 0.25, 0], '#5bb254', { turn: [0, 0, 32] }),
      ball([0.22, 0.04, 0.1], [-0.1, 0.36, 0], '#4c9a48', { turn: [0, 0, -32] }),
      ...Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        const at = [Math.cos(a) * 0.135, 0.6775 + Math.sin(a) * 0.135, 0.03].map((v) => +v.toFixed(4)) as Vec;
        return ball([0.21, 0.125, 0.05], at, i % 2 ? '#f08bb4' : '#f7a3c5', { turn: [0, 0, i * 40] });
      }),
      ball([0.16, 0.16, 0.09], [0, 0.66, 0.05], '#f4c13c'),
    ],
  },
  {
    id: 'umbrella',
    name: 'Umbrella',
    description: 'Open umbrella, red and cream, held above the head in rain.',
    attach: { grip: [0, 0.12, 0], top: [0, 2.05, 0] },
    actions: ['hold'],
    parts: [
      tube([0.045, 1.9, 0.045], [0, 0.1, 0], steel, { finish: 'metal' }),
      tube([0.09, 0.26, 0.09], [0, 0, 0], darkWood),
      tube([2.0, 0.16, 2.0], [0, 1.52, 0], '#cf3f3c', { taper: 0.86 }),
      tube([1.72, 0.16, 1.72], [0, 1.68, 0], '#f3e4c6', { taper: 0.68 }),
      tube([1.17, 0.13, 1.17], [0, 1.84, 0], '#cf3f3c', { taper: 0.08 }),
      tube([1.9, 0.02, 1.9], [0, 1.512, 0], '#8e2a2c'),
      part('cone', [0.07, 0.16, 0.07], [0, 1.94, 0], '#d9b453', { finish: 'metal' }),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const at = [Math.cos(a), 1.495, Math.sin(a)].map((v) => +v.toFixed(4)) as Vec;
        return ball([0.055, 0.055, 0.055], at, '#d9b453', { finish: 'metal' });
      }),
    ],
  },
  {
    id: 'gift',
    name: 'Gift box',
    description: 'Wrapped present, sky blue with a yellow ribbon and bow.',
    attach: { grip: [0, 0, 0], top: [0, 0.54, 0] },
    actions: ['hold', 'open', 'place-on'],
    parts: [
      box([0.62, 0.42, 0.62], [0, 0, 0], '#4d9fd6', { round: 0.05 }),
      box([0.68, 0.13, 0.68], [0, 0.4, 0], '#62b2e4', { round: 0.15 }),
      box([0.13, 0.425, 0.632], [0, 0, 0], '#f3c83f', { round: 0.03 }),
      box([0.632, 0.425, 0.13], [0, 0, 0], '#f3c83f', { round: 0.03 }),
      box([0.13, 0.14, 0.692], [0, 0.398, 0], '#f3c83f', { round: 0.05 }),
      box([0.692, 0.14, 0.13], [0, 0.398, 0], '#f3c83f', { round: 0.05 }),
      ...both((d) => ring([0.26, 0.09, 0.19], [d * 0.13, 0.58, 0], '#f7d454', { turn: [90, 0, d * 24] })),
      ball([0.12, 0.1, 0.12], [0, 0.54, 0], '#e0b02c'),
    ],
  },
  {
    id: 'laptop',
    name: 'Laptop',
    description: 'Open silver laptop with a working screen: computer, online class, search, homework.',
    attach: { grip: [0, 0, 0], top: [0, 0.05, 0] },
    actions: ['hold', 'place-on', 'open'],
    parts: [
      box([1.0, 0.05, 0.68], [0, 0, 0.05], '#c5cad3', { round: 0.4, finish: 'metal' }),
      ...[0, 1, 2, 3].map((i) => box([0.84, 0.012, 0.07], [0, 0.048, -0.17 + i * 0.09], '#3b3f4a', { round: 0.3 })),
      box([0.28, 0.006, 0.15], [0, 0.049, 0.27], '#aab0bb', { round: 0.2 }),
      box([1.0, 0.66, 0.04], [0, 0.04, -0.35], '#c5cad3', { round: 0.4, turn: [-12, 0, 0], finish: 'metal' }),
      box([0.93, 0.59, 0.01], [0, 0.075, -0.324], '#1d2029', { round: 0.2, turn: [-12, 0, 0], screen: 'page' }),
    ],
  },
  {
    id: 'ball',
    name: 'Basketball',
    description: 'Orange basketball with dark seams.',
    attach: { grip: [0, 0, 0] },
    actions: ['hold'],
    parts: [
      ball([0.5, 0.5, 0.5], [0, 0, 0], '#dd7a2f'),
      ring([0.506, 0.014, 0.506], [0, 0.243, 0], '#3a2620'),
      ring([0.506, 0.014, 0.506], [0, 0.243, 0], '#3a2620', { turn: [90, 0, 0] }),
      ring([0.506, 0.014, 0.506], [0, 0.243, 0], '#3a2620', { turn: [90, 0, 90] }),
    ],
  },
  // Food and drink
  {
    id: 'paper-cup',
    name: 'Paper cup',
    description: 'Takeaway paper cup with a lid: coffee, tea, soda, to-go drink. A name can be written on it.',
    attach: { grip: [0, 0, 0] },
    actions: ['hold', 'drink', 'place-on'],
    parts: [
      tube([0.25, 0.42, 0.25], [0, 0, 0], '#f4efe4', { taper: 1.3 }),
      tube([0.282, 0.17, 0.282], [0, 0.12, 0], '#b98a5c', { taper: 1.115 }),
      box([0.24, 0.13, 0.012], [0, 0.14, 0.152], '#f4efe4', { round: 0.2, text: '♥', ink: '#b8322c' }),
      tube([0.35, 0.045, 0.35], [0, 0.41, 0], '#4a3a35', { finish: 'glossy' }),
      tube([0.31, 0.035, 0.31], [0, 0.45, 0], '#4a3a35', { finish: 'glossy', taper: 0.94 }),
      box([0.07, 0.008, 0.03], [0, 0.483, 0.1], '#241c1a', { round: 0.3 }),
    ],
  },
  {
    id: 'lemonade',
    name: 'Glass of lemonade',
    description: 'Tall glass of cold lemonade with ice, a lemon slice and a straw: juice, iced tea, cold drink.',
    attach: { grip: [0, 0, 0] },
    actions: ['hold', 'drink', 'place-on'],
    parts: [
      tube([0.26, 0.03, 0.26], [0, 0, 0], '#e8f6fb', { finish: 'glossy' }),
      tube([0.262, 0.385, 0.262], [0, 0.03, 0], '#ffc928', { taper: 1.13, finish: 'glossy' }),
      tube([0.294, 0.012, 0.294], [0, 0.41, 0], '#ffe27a', { finish: 'glossy' }),
      box([0.1, 0.1, 0.1], [-0.05, 0.375, 0.04], '#eefaff', { round: 0.25, finish: 'glossy', turn: [12, 25, 8] }),
      box([0.09, 0.09, 0.09], [0.06, 0.38, -0.05], '#eefaff', { round: 0.25, finish: 'glossy', turn: [-10, 50, 14] }),
      // Clear glass only above the drink, which would otherwise look pale.
      tube([0.298, 0.1, 0.298], [0, 0.4, 0], '#e8f8ff', { taper: 1.04, finish: 'glass' }),
      ring([0.316, 0.018, 0.316], [0, 0.49, 0], '#f3fbff', { finish: 'glossy' }),
      disc(0.21, 0.032, [0.135, 0.51, 0.04], '#f6c81e'),
      disc(0.18, 0.036, [0.135, 0.51, 0.04], '#fff0a3'),
      ...[0, 60, 120].map((a) => mid('box', [0.165, 0.01, 0.038], [0.135, 0.51, 0.04], '#f6c81e', { round: 0, turn: [0, 0, a] })),
      mid('cylinder', [0.035, 0.62, 0.035], [-0.06, 0.46, 0], '#e4604f', { turn: [0, 0, 12] }),
    ],
  },
  {
    id: 'water-bottle',
    name: 'Water bottle',
    description: 'Clear plastic bottle of water with a blue label and cap: drink, sports bottle.',
    attach: { grip: [0, 0.06, 0] },
    actions: ['hold', 'drink', 'place-on', 'open'],
    parts: [
      tube([0.23, 0.42, 0.23], [0, 0.01, 0], '#9fdcf5', { finish: 'glossy' }),
      ring([0.24, 0.03, 0.24], [0, 0.0, 0], '#7cc6e6', { finish: 'glossy' }),
      ring([0.24, 0.03, 0.24], [0, 0.39, 0], '#7cc6e6', { finish: 'glossy' }),
      tube([0.236, 0.17, 0.236], [0, 0.13, 0], '#2f6fc0'),
      tube([0.239, 0.035, 0.239], [0, 0.2, 0], '#ffffff'),
      tube([0.23, 0.12, 0.23], [0, 0.42, 0], '#b7e6f8', { taper: 0.42, finish: 'glossy' }),
      tube([0.1, 0.05, 0.1], [0, 0.53, 0], '#b7e6f8', { finish: 'glossy' }),
      tube([0.125, 0.075, 0.125], [0, 0.565, 0], '#2f6fc0'),
    ],
  },
  {
    id: 'lollipop',
    name: 'Lollipop',
    description: 'Big round swirl lollipop on a white stick: candy, sweet, sucker.',
    attach: { grip: [0, 0.1, 0] },
    actions: ['hold'],
    parts: [
      tube([0.04, 0.55, 0.04], [0, 0, 0], '#f6f1e6'),
      // Rounded rings, one inside the other.
      disc(0.38, 0.045, [0, 0.68, 0], '#f0708f'),
      hoop(0.42, 0.085, [0, 0.68, 0], '#f0708f', { finish: 'glossy' }),
      hoop(0.29, 0.08, [0, 0.68, 0], '#fff1dd', { finish: 'glossy' }),
      hoop(0.17, 0.076, [0, 0.68, 0], '#f0708f', { finish: 'glossy' }),
      mid('sphere', [0.07, 0.07, 0.08], [0, 0.68, 0], '#fff1dd', { finish: 'glossy' }),
      box([0.14, 0.05, 0.03], [0, 0.42, 0.02], '#5bb7a6', { round: 0.4, turn: [0, 0, 24] }),
      box([0.14, 0.05, 0.03], [0, 0.42, 0.02], '#5bb7a6', { round: 0.4, turn: [0, 0, -24] }),
    ],
  },
  {
    id: 'ice-cream',
    name: 'Ice cream cone',
    description: 'Waffle cone with strawberry and mint scoops and a cherry: gelato, dessert.',
    attach: { grip: [0, 0.16, 0] },
    actions: ['hold'],
    parts: [
      part('cone', [0.28, 0.42, 0.28], [0, 0, 0], '#d99a4e', { turn: [180, 0, 0] }),
      ...[0.14, 0.23, 0.32].map((y) => ring([0.667 * y + 0.018, 0.016, 0.667 * y + 0.018], [0, y - 0.008, 0], '#b97832')),
      ring([0.31, 0.05, 0.31], [0, 0.39, 0], '#c98a40'),
      ball([0.34, 0.31, 0.34], [0, 0.37, 0], '#f5a3b7'),
      ring([0.33, 0.07, 0.33], [0, 0.4, 0], '#f5a3b7'),
      ball([0.29, 0.27, 0.29], [0.01, 0.6, 0], '#a8dfc4'),
      ring([0.27, 0.06, 0.27], [0.01, 0.62, 0], '#a8dfc4'),
      ...([[-0.08, 0.82, 0.08, 20], [0.09, 0.79, 0.1, 70], [0.03, 0.72, 0.14, 130], [-0.1, 0.73, 0.08, 100], [0.11, 0.7, 0.09, 40]] as const).map(([x, y, z, a]) =>
        mid('box', [0.045, 0.014, 0.014], [x, y, z], '#7a3f2c', { round: 0.3, turn: [0, 0, a] }),
      ),
      ball([0.095, 0.095, 0.095], [0.01, 0.845, 0], '#cc2f3f', { finish: 'glossy' }),
      mid('cylinder', [0.012, 0.09, 0.012], [0.03, 0.965, 0], '#5a7a3a', { turn: [0, 0, -18] }),
    ],
  },
  {
    id: 'pizza',
    name: 'Pizza slice',
    description: 'Slice of pepperoni pizza with melted cheese, held by the crust: fast food, snack.',
    attach: { grip: [0, 0.04, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      part('wedge', [0.56, 0.68, 0.055], [0, 0.05, -0.01], '#d99b4c', { round: 0.4 }),
      part('wedge', [0.5, 0.61, 0.05], [0, 0.08, 0.012], '#f7c84b', { round: 0.45 }),
      mid('cylinder', [0.13, 0.6, 0.13], [0, 0.065, 0], '#c67f38', { turn: [0, 0, 90] }),
      ball([0.13, 0.13, 0.13], [-0.3, 0, 0], '#c67f38'),
      ball([0.13, 0.13, 0.13], [0.3, 0, 0], '#c67f38'),
      ...([[-0.09, 0.2, 0.14], [0.1, 0.27, 0.13], [-0.01, 0.42, 0.12]] as const).flatMap(([x, y, w]) => [
        disc(w, 0.02, [x, y, 0.042], '#a92f28'),
        disc(w * 0.82, 0.022, [x, y, 0.043], '#c8443a'),
      ]),
      ...([[0.02, 0.16, 25], [-0.11, 0.33, -30], [0.05, 0.52, 60]] as const).map(([x, y, a]) =>
        mid('sphere', [0.06, 0.028, 0.02], [x, y, 0.042], '#4d8b3c', { turn: [0, 0, a] }),
      ),
      ball([0.045, 0.1, 0.045], [-0.17, 0.05, 0.035], '#f7c84b'),
      ball([0.04, 0.08, 0.04], [0.14, 0.07, 0.035], '#f7c84b'),
    ],
  },
  {
    id: 'burger',
    name: 'Burger',
    description: 'Cheeseburger with lettuce, tomato and a sesame bun: hamburger, sandwich, lunch. Eaten with two hands.',
    attach: { grip: [0, 0, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      tube([0.42, 0.09, 0.42], [0, 0, 0], '#d4913f', { taper: 1.08 }),
      ring([0.47, 0.05, 0.47], [0, 0.075, 0], '#7dba42'),
      tube([0.46, 0.08, 0.46], [0, 0.1, 0], '#66382a'),
      ring([0.49, 0.07, 0.49], [0, 0.105, 0], '#66382a'),
      box([0.4, 0.02, 0.4], [0, 0.178, 0], '#f6b830', { round: 0.3, turn: [0, 45, 0] }),
      tube([0.43, 0.03, 0.43], [0, 0.195, 0], '#d8412f'),
      ...around(9, (a, i) => mid('sphere', [0.17, 0.035, 0.12], [Math.cos(a) * 0.185, 0.235, Math.sin(a) * 0.185], i % 2 ? '#8dcb4c' : '#74b03c', { turn: [0, (-a * 180) / Math.PI, i % 2 ? 8 : -8] })),
      ball([0.48, 0.3, 0.48], [0, 0.17, 0], '#dc9a46'),
      ...([[0, 0.47, 0.03], [0.1, 0.445, 0.07], [-0.1, 0.445, 0.05], [0.05, 0.44, -0.11], [-0.07, 0.445, -0.09], [0.02, 0.425, 0.155], [-0.14, 0.4, 0.12], [0.16, 0.4, -0.02]] as const).map(([x, y, z]) =>
        mid('sphere', [0.035, 0.018, 0.024], [x, y, z], '#fbeecb', { turn: [-z * 200, 0, -x * 200] }),
      ),
    ],
  },
  {
    id: 'apple',
    name: 'Apple',
    description: 'Shiny red apple with a leaf: fruit, snack, gift for a teacher.',
    attach: { grip: [0, 0, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      ball([0.32, 0.29, 0.32], [0, 0, 0], '#d0342e', { finish: 'glossy' }),
      ring([0.29, 0.15, 0.29], [0, 0.125, 0], '#d0342e', { finish: 'glossy' }),
      mid('cylinder', [0.026, 0.13, 0.026], [0.01, 0.31, 0], '#5b3a26', { turn: [0, 0, -12] }),
      mid('sphere', [0.14, 0.022, 0.07], [0.085, 0.335, 0], '#5fae42', { turn: [0, 0, 24] }),
    ],
  },
  {
    id: 'cake',
    name: 'Birthday cake',
    description: 'Two-layer birthday cake with lit candles: party, celebration, dessert. Carried in two hands.',
    attach: { grip: [0, 0, 0], top: [0, 0.6, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      tube([0.94, 0.035, 0.94], [0, 0, 0], '#e9e4d8', { finish: 'glossy' }),
      tube([0.76, 0.26, 0.76], [0, 0.035, 0], '#f29bb0'),
      ring([0.79, 0.07, 0.79], [0, 0.25, 0], '#fff4e4'),
      ring([0.8, 0.06, 0.8], [0, 0.03, 0], '#fff4e4'),
      tube([0.5, 0.22, 0.5], [0, 0.29, 0], '#fff4e4'),
      ring([0.52, 0.06, 0.52], [0, 0.475, 0], '#f29bb0'),
      ...around(10, (a, i) => mid('sphere', [0.075, 0.075, 0.075], [Math.cos(a) * 0.32, 0.33, Math.sin(a) * 0.32], i % 2 ? '#d8344a' : '#f7d454', { finish: 'glossy' })),
      ...around(5, (a, i) => tube([0.035, 0.16, 0.035], at4([Math.cos(a + 0.3) * 0.15, 0.51, Math.sin(a + 0.3) * 0.15]), ['#4d9fd6', '#f3c83f', '#5fbf8a', '#e4604f', '#9a6bd0'][i])),
      ...around(5, (a) => ball([0.045, 0.085, 0.045], at4([Math.cos(a + 0.3) * 0.15, 0.68, Math.sin(a + 0.3) * 0.15]), '#ffc04a', { finish: 'glow' })),
    ],
  },
  // Money and small treasures
  {
    id: 'money',
    name: 'Money',
    description: 'Thick stack of green banknotes with a paper band: cash, bills, dollars, savings, bribe.',
    attach: { grip: [0, 0.08, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      box([0.62, 0.32, 0.03], [0, 0.0, 0.06], '#7fb77a', { round: 0.15 }),
      ...[-2, -1, 0, 1].map((i) => box([0.62, 0.32, 0.026], at4([i % 2 ? 0.012 : -0.008, i % 2 ? 0.01 : 0, i * 0.028 + 0.028]), i % 2 ? '#e6efd9' : '#8cc186', { round: 0.15 })),
      box([0.55, 0.255, 0.004], [0, 0.0325, 0.075], '#d8ebc8', { round: 0 }),
      box([0.525, 0.23, 0.005], [0, 0.045, 0.0755], '#7fb77a', { round: 0 }),
      disc(0.17, 0.006, [-0.13, 0.16, 0.079], '#d8ebc8'),
      mid('star', [0.11, 0.11, 0.012], [-0.13, 0.16, 0.081], '#4e8a52', { round: 0.1 }),
      box([0.13, 0.33, 0.155], [0.1, -0.005, 0.018], '#f3e6c4', { round: 0.05 }),
      box([0.13, 0.07, 0.158], [0.1, 0.125, 0.018], '#d9a13c', { round: 0.05 }),
    ],
  },
  {
    id: 'coin',
    name: 'Gold coin',
    description: 'Large gold coin with a star: money, treasure, reward, token.',
    attach: { grip: [0, 0.04, 0] },
    actions: ['hold'],
    parts: [
      disc(0.36, 0.05, [0, 0.18, 0], '#e8b53a', { finish: 'metal' }),
      hoop(0.36, 0.06, [0, 0.18, 0], '#f3cb5a', { finish: 'metal' }),
      mid('star', [0.2, 0.2, 0.074], [0, 0.18, 0], '#f7d873', { finish: 'metal', round: 0.15 }),
    ],
  },
  {
    id: 'key',
    name: 'Key',
    description: 'Large old brass key: door key, house key, secret, lock.',
    attach: { grip: [0, 0.1, 0] },
    actions: ['hold'],
    parts: [
      hoop(0.24, 0.055, [0, 0.12, 0], '#d9a93e', { finish: 'metal' }),
      ...[-1, 0, 1].map((d) => mid('sphere', [0.07, 0.07, 0.05], at4([d * 0.12, d ? 0.12 : 0.02, 0]), '#d9a93e', { finish: 'metal' })),
      tube([0.05, 0.4, 0.05], [0, 0.23, 0], '#d9a93e', { finish: 'metal' }),
      tube([0.085, 0.045, 0.085], [0, 0.25, 0], '#c4922d', { finish: 'metal' }),
      box([0.13, 0.05, 0.04], [0.075, 0.56, 0], '#d9a93e', { finish: 'metal', round: 0.2 }),
      box([0.1, 0.045, 0.04], [0.06, 0.475, 0], '#d9a93e', { finish: 'metal', round: 0.2 }),
      box([0.04, 0.12, 0.04], [0.115, 0.48, 0], '#d9a93e', { finish: 'metal', round: 0.2 }),
    ],
  },
  {
    id: 'heart',
    name: 'Heart',
    description: 'Glossy red heart: love, crush, romance, valentine, extra life.',
    attach: { grip: [0, 0.04, 0] },
    actions: ['hold'],
    parts: [
      part('heart', [0.5, 0.46, 0.18], [0, 0, 0], '#e2394f', { finish: 'glossy', round: 0.45 }),
      mid('sphere', [0.09, 0.05, 0.02], [-0.13, 0.35, 0.085], '#ffc4cc', { turn: [0, 0, 38] }),
    ],
  },
  {
    id: 'crown',
    name: 'Crown',
    description: 'Gold crown with jewels: king, queen, prince, princess, royal, winner.',
    attach: { grip: [0, 0, 0], top: [0, 0.4, 0] },
    actions: ['hold', 'wear', 'place-on'],
    parts: [
      tube([0.62, 0.16, 0.62], [0, 0.02, 0], '#e8b53a', { taper: 1.05, finish: 'metal' }),
      tube([0.57, 0.17, 0.57], [0, 0.025, 0], '#a83246', { taper: 1.05 }),
      ring([0.66, 0.05, 0.66], [0, 0, 0], '#f3cb5a', { finish: 'metal' }),
      ring([0.68, 0.035, 0.68], [0, 0.16, 0], '#f3cb5a', { finish: 'metal' }),
      ...around(8, (a) => mid('wedge', [0.25, 0.23, 0.035], [Math.sin(a) * 0.315, 0.285, Math.cos(a) * 0.315], '#e8b53a', { finish: 'metal', round: 0.2, turn: [0, (a * 180) / Math.PI, 0] })),
      ...around(8, (a) => mid('sphere', [0.065, 0.065, 0.065], [Math.sin(a) * 0.315, 0.41, Math.cos(a) * 0.315], '#f7d873', { finish: 'metal' })),
      ...around(8, (a, i) => mid('sphere', [0.085, 0.085, 0.06], [Math.sin(a) * 0.318, 0.1, Math.cos(a) * 0.318], ['#d8344a', '#3f8fd6'][i % 2], { finish: 'glossy', turn: [0, (a * 180) / Math.PI, 0] })),
    ],
  },
  {
    id: 'trophy',
    name: 'Trophy',
    description: 'Gold winner cup on a wooden base with a star: award, prize, champion, first place.',
    attach: { grip: [0, 0.2, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      box([0.36, 0.14, 0.36], [0, 0, 0], darkWood, { round: 0.12 }),
      box([0.2, 0.07, 0.01], [0, 0.035, 0.18], '#f3cb5a', { finish: 'metal', round: 0.2 }),
      tube([0.26, 0.04, 0.26], [0, 0.14, 0], '#e8b53a', { finish: 'metal', taper: 0.7 }),
      tube([0.08, 0.13, 0.08], [0, 0.17, 0], '#e8b53a', { finish: 'metal' }),
      ball([0.12, 0.08, 0.12], [0, 0.2, 0], '#f3cb5a', { finish: 'metal' }),
      ball([0.36, 0.3, 0.36], [0, 0.28, 0], '#e8b53a', { finish: 'metal' }),
      tube([0.35, 0.24, 0.35], [0, 0.43, 0], '#e8b53a', { finish: 'metal', taper: 1.2 }),
      ring([0.45, 0.04, 0.45], [0, 0.65, 0], '#f3cb5a', { finish: 'metal' }),
      tube([0.39, 0.01, 0.39], [0, 0.665, 0], '#a5751f'),
      ...both((d) => hoop(0.25, 0.045, [d * 0.24, 0.52, 0], '#f3cb5a', { finish: 'metal' })),
      mid('star', [0.2, 0.2, 0.06], [0, 0.54, 0.185], '#fff0b8', { finish: 'metal', round: 0.2 }),
    ],
  },
  {
    id: 'balloon',
    name: 'Balloon',
    description: 'Floating red party balloon on a string: birthday, fair, celebration.',
    attach: { grip: [0, 0.06, 0], top: [0, 1.95, 0] },
    actions: ['hold'],
    parts: [
      ball([0.66, 0.78, 0.66], [0, 1.18, 0], '#e2433f', { finish: 'glossy' }),
      part('cone', [0.12, 0.1, 0.12], [0, 1.12, 0], '#c4332f', { finish: 'glossy' }),
      mid('sphere', [0.1, 0.17, 0.03], [-0.16, 1.7, 0.275], '#ffb9b2', { turn: [-32, -28, -24] }),
      tube([0.014, 1.14, 0.014], [0, 0, 0], '#f3ede0'),
      ball([0.05, 0.05, 0.05], [0, 0, 0], '#f3ede0'),
    ],
  },
  // Paper and pictures
  {
    id: 'photo',
    name: 'Photo',
    description: 'Instant photo of a sunny hill with a handwritten caption: picture, polaroid, memory. The caption can be changed.',
    attach: { grip: [0, 0.05, 0] },
    actions: ['hold', 'read', 'place-on'],
    parts: [
      box([0.56, 0.66, 0.018], [0, 0, 0], '#fbf8f0', { round: 0.3 }),
      box([0.48, 0.44, 0.006], [0, 0.18, 0.008], '#8fd3ef', { round: 0 }),
      disc(0.12, 0.004, [0.13, 0.5, 0.012], '#ffe07a'),
      mid('sphere', [0.11, 0.045, 0.004], [-0.12, 0.54, 0.012], '#ffffff'),
      mid('sphere', [0.08, 0.05, 0.004], [-0.08, 0.555, 0.012], '#ffffff'),
      part('wedge', [0.32, 0.2, 0.004], [-0.07, 0.24, 0.0115], '#5fa58c', { round: 0 }),
      part('wedge', [0.26, 0.14, 0.004], [0.1, 0.24, 0.0125], '#4a8f77', { round: 0 }),
      box([0.48, 0.08, 0.005], [0, 0.18, 0.012], '#7cc05a', { round: 0 }),
      ...both((d) => box([0.05, 0.085, 0.004], [d * 0.035, 0.215, 0.0155], d < 0 ? '#e4604f' : '#3f6fa8', { round: 0 })),
      ...both((d) => disc(0.05, 0.004, [d * 0.035, 0.325, 0.0175], '#f0c8a0')),
      box([0.5, 0.13, 0.004], [0, 0.025, 0.0085], '#fbf8f0', { round: 0, text: 'best day ever', ink: '#2c4a86' }),
    ],
  },
  {
    id: 'envelope',
    name: 'Envelope',
    description: 'Sealed letter with a heart seal and a stamp: mail, invitation, love letter, post. The name can be changed.',
    attach: { grip: [0, 0.05, 0] },
    actions: ['hold', 'read', 'open', 'place-on'],
    parts: [
      box([0.66, 0.44, 0.03], [0, 0, 0], '#f2dfb8', { round: 0.3 }),
      part('wedge', [0.64, 0.25, 0.012], [0, 0.185, 0.013], '#e3c994', { round: 0.3, turn: [0, 0, 180] }),
      part('heart', [0.12, 0.11, 0.03], [0, 0.15, 0.02], '#c8303f', { round: 0.35, finish: 'glossy' }),
      box([0.4, 0.12, 0.006], [-0.02, 0.022, 0.0135], '#f2dfb8', { round: 0, text: 'For you', ink: '#5a3324' }),
      box([0.09, 0.11, 0.008], [0.255, 0.315, 0.02], '#fbf8f0', { round: 0.1 }),
      box([0.07, 0.09, 0.008], [0.255, 0.325, 0.022], '#4d9fd6', { round: 0.1 }),
    ],
  },
  {
    id: 'pencil',
    name: 'Pencil',
    description: 'Oversized yellow pencil with a pink eraser: pen, write, draw, homework, exam.',
    attach: { grip: [0, 0.22, 0] },
    actions: ['hold'],
    parts: [
      part('cone', [0.036, 0.06, 0.036], [0, 0, 0], '#3b3640', { turn: [180, 0, 0] }),
      tube([0.034, 0.1, 0.034], [0, 0.055, 0], '#efcfa0', { taper: 2.6 }),
      tube([0.089, 0.46, 0.089], [0, 0.155, 0], '#f3b92f'),
      ...around(3, (a) => mid('box', [0.09, 0.46, 0.024], [0, 0.385, 0], '#e0a01f', { round: 0.1, turn: [0, (a * 90) / Math.PI, 0] })),
      tube([0.096, 0.07, 0.096], [0, 0.61, 0], '#c5cad3', { finish: 'metal' }),
      tube([0.088, 0.07, 0.088], [0, 0.68, 0], '#f08a9c', { taper: 0.92 }),
    ],
  },
  // Gadgets
  {
    id: 'photo-camera',
    name: 'Photo camera',
    description: 'Retro camera with a large lens and a flash: take a picture, photographer, reporter, tourist.',
    attach: { grip: [0, 0.02, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      box([0.6, 0.36, 0.2], [0, 0, 0], '#3a3d49', { round: 0.2 }),
      box([0.605, 0.1, 0.205], [0, 0.27, 0], '#c5cad3', { round: 0.25, finish: 'metal' }),
      box([0.2, 0.09, 0.16], [0, 0.35, 0], '#c5cad3', { round: 0.25, finish: 'metal' }),
      disc(0.29, 0.1, [0, 0.175, 0.13], '#24262e', { finish: 'glossy' }),
      hoop(0.29, 0.035, [0, 0.175, 0.18], '#c5cad3', { finish: 'metal' }),
      disc(0.2, 0.02, [0, 0.175, 0.178], '#2c4f86', { finish: 'glossy' }),
      disc(0.05, 0.01, [-0.045, 0.22, 0.188], '#dff1ff', { finish: 'glossy' }),
      box([0.12, 0.07, 0.02], [0.21, 0.285, 0.098], '#fdf6d8', { round: 0.2, finish: 'glow' }),
      disc(0.05, 0.02, [-0.22, 0.32, 0.105], '#d8412f', { finish: 'glossy' }),
      tube([0.08, 0.035, 0.08], [-0.2, 0.365, 0], '#d8412f', { finish: 'glossy' }),
      tube([0.1, 0.03, 0.1], [0.2, 0.365, 0], '#8d929e', { finish: 'metal' }),
    ],
  },
  {
    id: 'microphone',
    name: 'Microphone',
    description: 'Handheld microphone with a silver mesh head: mic, singing, karaoke, interview, news, speech.',
    attach: { grip: [0, 0.12, 0] },
    actions: ['hold'],
    parts: [
      tube([0.085, 0.42, 0.085], [0, 0, 0], '#30323c', { taper: 1.55 }),
      ring([0.1, 0.025, 0.1], [0, 0, 0], '#c23a55'),
      box([0.03, 0.07, 0.02], [0, 0.27, 0.055], '#e4604f', { round: 0.3, finish: 'glossy' }),
      tube([0.15, 0.04, 0.15], [0, 0.41, 0], '#c5cad3', { finish: 'metal' }),
      ball([0.22, 0.23, 0.22], [0, 0.42, 0], '#a9aeba', { finish: 'metal' }),
      ring([0.232, 0.028, 0.232], [0, 0.52, 0], '#dfe3ea', { finish: 'metal' }),
      mid('torus', [0.226, 0.01, 0.226], [0, 0.535, 0], '#7c818d', { turn: [90, 0, 0] }),
      mid('torus', [0.226, 0.01, 0.226], [0, 0.535, 0], '#7c818d', { turn: [90, 45, 0] }),
      mid('torus', [0.226, 0.01, 0.226], [0, 0.535, 0], '#7c818d', { turn: [90, 90, 0] }),
      mid('torus', [0.226, 0.01, 0.226], [0, 0.535, 0], '#7c818d', { turn: [90, 135, 0] }),
    ],
  },
  {
    id: 'controller',
    name: 'Game controller',
    description: 'Video game controller with sticks and colored buttons: gamepad, console, gaming. Held in two hands.',
    attach: { grip: [0, 0.04, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      box([0.52, 0.25, 0.1], [0, 0.13, 0], '#e9e7ef', { round: 0.45 }),
      ...both((d) => mid('sphere', [0.23, 0.38, 0.15], [d * 0.245, 0.18, 0], '#e9e7ef', { turn: [0, 0, d * 22] })),
      ...both((d) => box([0.14, 0.05, 0.08], [d * 0.18, 0.365, -0.01], '#6d5bb0', { round: 0.4 })),
      ...both((d) => disc(0.1, 0.05, [d * 0.1, 0.19, 0.06], '#3a3d49')),
      ...both((d) => disc(0.075, 0.03, [d * 0.1, 0.19, 0.095], '#565a68')),
      mid('box', [0.11, 0.036, 0.03], [-0.225, 0.29, 0.065], '#3a3d49', { round: 0.3 }),
      mid('box', [0.036, 0.11, 0.03], [-0.225, 0.29, 0.065], '#3a3d49', { round: 0.3 }),
      ...([[0.225, 0.33, '#f3c83f'], [0.225, 0.25, '#5fbf8a'], [0.185, 0.29, '#4d9fd6'], [0.265, 0.29, '#e4604f']] as const).map(([x, y, c]) =>
        disc(0.044, 0.03, [x, y, 0.066], c, { finish: 'glossy' }),
      ),
      mid('star', [0.06, 0.06, 0.015], [0, 0.31, 0.052], '#6d5bb0', { round: 0.2 }),
    ],
  },
  {
    id: 'clock',
    name: 'Alarm clock',
    description: 'Round alarm clock with twin bells, showing seven: wake up, morning, late, time, deadline.',
    attach: { grip: [0, 0.02, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      disc(0.5, 0.17, [0, 0.31, 0], '#3fa39b'),
      hoop(0.51, 0.05, [0, 0.31, 0.08], '#2c7f79'),
      disc(0.42, 0.02, [0, 0.31, 0.082], '#fdf6e6'),
      ...around(12, (a, i) => mid('box', [i % 3 ? 0.012 : 0.022, i % 3 ? 0.03 : 0.05, 0.006], [Math.sin(a) * 0.17, 0.31 + Math.cos(a) * 0.17, 0.095], '#3a3640', { round: 0, turn: [0, 0, (-a * 180) / Math.PI] })),
      mid('box', [0.024, 0.125, 0.008], [Math.sin(3.665) * 0.05, 0.31 + Math.cos(3.665) * 0.05, 0.1], '#3a3640', { round: 0.2, turn: [0, 0, 150] }),
      mid('box', [0.018, 0.17, 0.008], [0, 0.385, 0.104], '#3a3640', { round: 0.2 }),
      disc(0.04, 0.02, [0, 0.31, 0.105], '#e4604f'),
      ...both((d) => mid('sphere', [0.2, 0.14, 0.17], [d * 0.165, 0.565, 0], '#e8b53a', { finish: 'metal', turn: [0, 0, d * -34] })),
      box([0.03, 0.12, 0.03], [0, 0.55, 0], '#c5cad3', { finish: 'metal' }),
      mid('box', [0.09, 0.05, 0.05], [0, 0.665, 0], '#c5cad3', { finish: 'metal', round: 0.3 }),
      ...both((d) => mid('cylinder', [0.05, 0.14, 0.05], [d * 0.17, 0.065, 0], '#2c7f79', { turn: [0, 0, d * 24] })),
    ],
  },
  {
    id: 'magnifier',
    name: 'Magnifying glass',
    description: 'Magnifying glass with a wooden handle: detective, clue, search, inspect, mystery.',
    attach: { grip: [0, 0.12, 0] },
    actions: ['hold'],
    parts: [
      tube([0.075, 0.3, 0.075], [0, 0, 0], '#7b4527', { taper: 0.8 }),
      ball([0.09, 0.06, 0.09], [0, -0.01, 0], '#7b4527'),
      tube([0.05, 0.08, 0.05], [0, 0.29, 0], '#d9a93e', { finish: 'metal' }),
      hoop(0.44, 0.045, [0, 0.57, 0], '#d9a93e', { finish: 'metal' }),
      disc(0.37, 0.014, [0, 0.57, 0], '#cfeefb', { finish: 'glass' }),
      mid('sphere', [0.035, 0.13, 0.008], [-0.1, 0.63, 0.01], '#ffffff', { turn: [0, 0, -32] }),
    ],
  },
  // Things to play with and carry
  {
    id: 'teddy',
    name: 'Teddy bear',
    description: 'Soft brown teddy bear with a red bow: plush toy, stuffed animal, comfort, childhood.',
    attach: { grip: [0, 0.08, 0] },
    actions: ['hold', 'place-on'],
    parts: [
      ball([0.4, 0.42, 0.34], [0, 0.02, 0], '#a9713f'),
      ball([0.27, 0.29, 0.1], [0, 0.07, 0.125], '#dcb27a'),
      ball([0.4, 0.36, 0.35], [0, 0.37, 0.01], '#b27a45'),
      ...both((d) => mid('sphere', [0.15, 0.15, 0.08], [d * 0.155, 0.69, 0], '#a9713f')),
      ...both((d) => mid('sphere', [0.09, 0.09, 0.05], [d * 0.155, 0.69, 0.028], '#dcb27a')),
      ball([0.19, 0.14, 0.12], [0, 0.43, 0.15], '#dcb27a'),
      ball([0.07, 0.05, 0.04], [0, 0.51, 0.195], '#33241f', { finish: 'glossy' }),
      ...both((d) => ball([0.045, 0.055, 0.03], [d * 0.085, 0.565, 0.155], '#1e1719', { finish: 'glossy' })),
      ...both((d) => mid('sphere', [0.15, 0.27, 0.15], [d * 0.22, 0.27, 0.06], '#a9713f', { turn: [-25, 0, d * 34] })),
      ...both((d) => mid('sphere', [0.18, 0.18, 0.3], [d * 0.14, 0.085, 0.15], '#a9713f', { turn: [0, d * 18, 0] })),
      ...both((d) => mid('sphere', [0.11, 0.11, 0.03], [d * 0.185, 0.09, 0.29], '#dcb27a', { turn: [0, d * 18, 0] })),
      ...both((d) => mid('wedge', [0.11, 0.12, 0.05], [d * 0.07, 0.405, 0.19], '#d0342e', { round: 0.3, turn: [0, 0, d * 90] })),
      ball([0.05, 0.05, 0.05], [0, 0.38, 0.195], '#a8262a'),
    ],
  },
  {
    id: 'skateboard',
    name: 'Skateboard',
    description: 'Skateboard on four wheels with a purple deck: ride, skate park, trick, stunt.',
    attach: { grip: [0, 0.1, 0], top: [0, 0.24, 0] },
    actions: ['hold'],
    parts: [
      box([1.0, 0.05, 0.42], [0, 0.18, 0], '#7a55c7', { round: 0.4 }),
      ...both((d) => mid('cylinder', [0.42, 0.05, 0.42], [d * 0.5, 0.205, 0], '#7a55c7')),
      ...both((d) => mid('box', [0.24, 0.05, 0.38], [d * 0.7, 0.245, 0], '#7a55c7', { round: 0.45, turn: [0, 0, d * 22] })),
      box([1.02, 0.008, 0.37], [0, 0.229, 0], '#33323c', { round: 0 }),
      ...both((d) => box([0.12, 0.07, 0.24], [d * 0.44, 0.115, 0], '#c5cad3', { finish: 'metal', round: 0.2 })),
      ...corners(0.44, 0.17, ([x, z]) => mid('cylinder', [0.17, 0.09, 0.17], [x, 0.085, z], '#f3c83f', { turn: [90, 0, 0] })),
      ...corners(0.44, 0.17, ([x, z]) => mid('cylinder', [0.07, 0.096, 0.07], [x, 0.085, z], '#e4604f', { turn: [90, 0, 0] })),
    ],
  },
  {
    id: 'box',
    name: 'Cardboard box',
    description: 'Closed cardboard box with tape and a label: package, parcel, delivery, moving. Carried in two hands. The label can be changed.',
    attach: { grip: [0, 0, 0], top: [0, 0.6, 0] },
    actions: ['hold', 'open', 'place-on'],
    parts: [
      box([0.86, 0.6, 0.66], [0, 0, 0], '#c4935c', { round: 0.03 }),
      box([0.865, 0.012, 0.32], [0, 0.592, 0.168], '#cf9f68', { round: 0.2 }),
      box([0.865, 0.012, 0.32], [0, 0.592, -0.168], '#cf9f68', { round: 0.2 }),
      box([0.872, 0.16, 0.11], [0, 0.45, 0], '#e6cf9d', { round: 0.03 }),
      box([0.87, 0.008, 0.11], [0, 0.602, 0], '#e6cf9d', { round: 0 }),
      box([0.42, 0.24, 0.008], [0.12, 0.12, 0.329], '#fbf5e6', { round: 0.2, text: 'FRAGILE', ink: '#b8322c' }),
      ...both((d) => box([0.03, 0.12, 0.008], [-0.27 + d * 0.035, 0.14, 0.329], '#7b5532', { round: 0 })),
      ...both((d) => part('wedge', [0.065, 0.06, 0.008], [-0.27 + d * 0.035, 0.25, 0.329], '#7b5532', { round: 0 })),
    ],
  },
  {
    id: 'shopping-bag',
    name: 'Shopping bag',
    description: 'Pink paper shopping bag with rope handles and a star: store, mall, groceries, present.',
    attach: { grip: [0, 0.84, 0], top: [0, 0.62, 0] },
    actions: ['hold', 'open', 'place-on'],
    parts: [
      box([0.58, 0.64, 0.27], [0, 0, 0], '#ee8fa6', { round: 0.03 }),
      box([0.585, 0.07, 0.275], [0, 0.575, 0], '#d9718b', { round: 0.05 }),
      box([0.54, 0.01, 0.23], [0, 0.637, 0], '#8e3f55', { round: 0 }),
      mid('star', [0.26, 0.26, 0.02], [0, 0.31, 0.138], '#fff4e4', { round: 0.3 }),
      ...both((d) => mid('torus', [0.27, 0.026, 0.42], [0, 0.65, d * 0.1], '#fff4e4', { turn: [90, 0, 0] })),
      ...[-1, 1].map((d) => mid('wedge', [0.17, 0.2, 0.08], [d * 0.1, 0.665, 0], '#a8dfe6', { round: 0.1, turn: [0, 20 * d, 8 * d] })),
    ],
  },
  {
    id: 'monitor',
    name: 'Monitor',
    description: 'Computer monitor on a stand, with a working screen, for a table or desk: desktop computer, display.',
    attach: { top: [0, 1.06, 0] },
    actions: [],
    parts: [
      box([0.52, 0.04, 0.34], [0, 0, 0], '#2a2e38', { round: 0.4 }),
      box([0.1, 0.34, 0.07], [0, 0.03, -0.06], '#2a2e38', { round: 0.2 }),
      box([1.4, 0.84, 0.08], [0, 0.22, 0], '#23262f', { round: 0.3 }),
      box([1.32, 0.745, 0.012], [0, 0.275, 0.037], '#11141b', { round: 0.1, screen: 'chart' }),
      box([0.04, 0.012, 0.01], [0.6, 0.238, 0.038], '#58e08c', { finish: 'glow', round: 0 }),
    ],
  },
  {
    id: 'tv',
    name: 'Television',
    description: 'Wide television on a low wooden cabinet, with a working screen, for a living room or classroom.',
    attach: { top: [0, 2.2, -0.05] },
    actions: [],
    parts: [
      box([2.7, 0.5, 0.62], [0, 0.12, 0], wood, { round: 0.1 }),
      ...corners(1.2, 0.2, ([x, z]) => tube([0.09, 0.14, 0.09], [x, 0, z], darkWood)),
      ...both((d) => box([1.24, 0.38, 0.03], [d * 0.65, 0.18, 0.305], '#b57b48', { round: 0.2 })),
      ...both((d) => ball([0.06, 0.06, 0.05], [d * 0.12, 0.34, 0.335], '#e0b54a', { finish: 'metal' })),
      box([0.9, 0.035, 0.36], [0, 0.62, 0], '#23262f', { round: 0.3 }),
      box([0.22, 0.12, 0.08], [0, 0.65, -0.03], '#23262f', { round: 0.2 }),
      box([2.4, 1.42, 0.08], [0, 0.76, 0], '#191c23', { round: 0.25 }),
      box([2.32, 1.31, 0.012], [0, 0.825, 0.037], '#11141b', { round: 0.1, screen: 'page' }),
    ],
  },
  {
    id: 'trading-desk',
    name: 'Trading desk',
    description: 'Large desk with six monitors of live candlestick charts, keyboard and mouse: trader, quant, gamer, coder.',
    attach: { top: [0, 1.12, 0.42] },
    actions: ['place-on'],
    parts: [
      // The middle screen below comes first, so it is the one that can show something else.
      ...[0, -1, 1].flatMap((x) =>
        [1.27, 2.01].flatMap((y) => {
          const turn: Vec = [0, -x * 17, 0];
          const at = (deep: number): Vec => [x * 1.17 + Math.sin((-x * 17 * Math.PI) / 180) * deep, y, -0.3 + Math.abs(x) * 0.15 + deep];
          return [
            box([1.08, 0.615, 0.012], at4([at(0.034)[0], y + 0.04, at(0.034)[2]]), '#11141b', { round: 0.1, turn, screen: 'chart' }),
            box([1.14, 0.7, 0.06], at4(at(0)), '#23262f', { round: 0.3, turn }),
          ];
        }),
      ),
      box([3.7, 0.1, 1.45], [0, 1.02, 0], '#5a4030', { round: 0.25 }),
      ...both((d) => box([0.1, 1.02, 1.25], [d * 1.68, 0, 0], '#2c303a', { round: 0.2 })),
      box([3.3, 0.5, 0.05], [0, 0.42, -0.5], '#2c303a', { round: 0.1 }),
      tube([0.5, 0.04, 0.4], [0, 1.115, -0.46], '#2c303a'),
      tube([0.1, 1.5, 0.1], [0, 1.12, -0.46], '#3b404c', { finish: 'metal' }),
      ...[1.6, 2.34].map((y) => box([2.4, 0.08, 0.06], [0, y, -0.42], '#3b404c', { round: 0.2, finish: 'metal' })),
      box([1.0, 0.045, 0.34], [0, 1.12, 0.42], '#2a2e38', { round: 0.3 }),
      ...[0, 1, 2].map((i) => box([0.92, 0.015, 0.07], [0, 1.16, 0.32 + i * 0.1], i === 1 ? '#6b7486' : '#555d6e', { round: 0.2 })),
      box([0.42, 0.012, 0.36], [0.82, 1.12, 0.42], '#39404e', { round: 0.3 }),
      ball([0.13, 0.08, 0.2], [0.82, 1.125, 0.42], '#e9ebf0', { finish: 'glossy' }),
      tube([0.2, 0.25, 0.2], [-0.9, 1.12, 0.42], '#d9634e', { taper: 1.08, finish: 'glossy' }),
      tube([0.18, 0.01, 0.18], [-0.9, 1.362, 0.42], '#4a2c1c'),
    ],
  },
  {
    id: 'cash-stacks',
    name: 'Stacks of cash',
    description: 'Big pile of banded green banknotes, for a floor or table: fortune, jackpot, rich, savings, heist.',
    attach: { top: [0, 0.62, 0] },
    actions: ['place-on'],
    parts: [
      ...[
        [-0.56, 0, 0.2, 4], [0, 0, 0.26, -3], [0.57, 0, 0.18, 5], [-0.5, 0, -0.22, -5], [0.06, 0, -0.18, 2], [0.6, 0, -0.24, -2],
        [-0.33, 0.155, 0.16, -4], [0.26, 0.155, 0.2, 3], [-0.2, 0.155, -0.2, 6], [0.4, 0.155, -0.18, -6],
        [-0.05, 0.31, 0.1, 8], [0.2, 0.31, -0.2, -4], [0.06, 0.465, -0.02, -14],
      ].flatMap(([x, y, z, a], i) => [
        box([0.52, 0.152, 0.25], [x, y, z], ['#86bd80', '#79b174', '#91c58a'][i % 3], { round: 0.12, turn: [0, a, 0] }),
        box([0.12, 0.158, 0.257], [x, y - 0.001 * (y > 0 ? 1 : 0), z], i % 4 === 3 ? '#e8c15a' : '#f3ead0', { round: 0.06, turn: [0, a, 0] }),
      ]),
      box([0.4, 0.006, 0.17], [0.06, 0.6155, -0.02], '#d8ebc8', { round: 0, turn: [0, -14, 0] }),
      ...[[-0.95, 0.35, 30], [0.98, 0.3, -24], [0.2, 0.55, 12]].map(([x, z, a]) => box([0.5, 0.012, 0.22], [x, 0, z], '#9fce97', { round: 0, turn: [0, a, 0] })),
      ...[[-0.95, 0.35, 30], [0.98, 0.3, -24], [0.2, 0.55, 12]].map(([x, z]) => tube([0.12, 0.006, 0.12], [x, 0.011, z], '#5f9c5f')),
    ],
  },
  {
    id: 'sports-car',
    name: 'Sports car',
    description: 'Low red luxury sports car with a rear wing, for a street or driveway. Parked, nose forward: rich, fast, supercar.',
    attach: { top: [0, 1.36, -0.1] },
    actions: [],
    parts: sportsCar('#d3222c'),
  },
  {
    id: 'fuel-pump',
    name: 'Fuel pump',
    description: 'Gas station pump with a big number, a running price display, hose and nozzle. Text sets its number.',
    attach: { top: [0, 2.54, 0] },
    actions: [],
    parts: [
      box([1.5, 0.16, 1.0], [0, 0, 0], '#c9c6bd', { round: 0.2 }),
      box([1.04, 1.5, 0.62], [0, 0.14, 0], '#d8362f', { round: 0.12, finish: 'glossy' }),
      box([0.86, 0.72, 0.03], [0, 0.26, 0.302], '#b52a26', { round: 0.3 }),
      ...both((d) => box([0.13, 0.75, 0.5], [d * 0.44, 1.6, 0], '#e9e6dd', { round: 0.2 })),
      box([1.0, 0.76, 0.52], [0, 1.58, 0], '#f4f1e8', { round: 0.1, finish: 'glossy' }),
      box([0.8, 0.48, 0.02], [0, 1.74, 0.255], '#161b22', { round: 0.1, screen: 'meter' }),
      ...[0, 1, 2].map((i) => box([0.2, 0.1, 0.03], [-0.27 + i * 0.27, 1.61, 0.255], ['#5fae57', '#e9b93e', '#3f7fae'][i], { round: 0.3 })),
      box([1.12, 0.24, 0.66], [0, 2.3, 0], '#d8362f', { round: 0.2, finish: 'glossy' }),
      box([0.5, 0.5, 0.14], [0, 1.0, 0.27], '#f7d04a', { round: 0.3 }),
      box([0.42, 0.42, 0.02], [0, 1.04, 0.337], '#ffffff', { round: 0.1, text: '4', ink: '#1d2029' }),
      // A cradle on the side holds the nozzle, and the hose hangs in a loop.
      box([0.16, 0.42, 0.3], [0.58, 1.12, 0.02], '#2a2e38', { round: 0.2 }),
      box([0.12, 0.14, 0.34], [0.7, 1.4, 0.06], '#2f8f55', { round: 0.4 }),
      box([0.09, 0.32, 0.1], [0.7, 1.16, -0.02], '#2f8f55', { round: 0.4 }),
      rod([0.7, 1.46, 0.2], [0.7, 1.34, 0.42], 0.05, '#c9ced6', { finish: 'metal' }),
      ...(() => {
        const way: Vec[] = [[0.7, 1.18, -0.04], [0.74, 0.8, -0.1], [0.82, 0.46, -0.14], [0.95, 0.34, -0.17], [1.07, 0.48, -0.19], [1.08, 1.0, -0.19], [1.0, 1.7, -0.18], [0.82, 2.14, -0.16], [0.52, 2.3, -0.14]];
        return [...way.slice(1).map((p, i) => rod(way[i], p, 0.075, '#23262d')), ...way.slice(1, -1).map((p) => mid('sphere', [0.075, 0.075, 0.075], p, '#23262d'))];
      })(),
    ],
  },
  {
    id: 'gold-chain',
    name: 'Gold chain',
    description: 'Thick linked gold chain with a round pendant, worn round the neck: jewelry, rich, flashy, bling.',
    attach: { neck: [0, -LOW, 0], grip: [0, -LOW - 0.38, 0.3] },
    actions: ['wear', 'hold'],
    parts: [
      ...chain(38, '#f0b92e'),
      mid('cylinder', [0.15, 0.03, 0.15], [0, -0.455 - LOW + 0.06, 0.335], '#f5c338', { turn: [90, 0, 0], finish: 'metal' }),
    ],
  },
  {
    id: 'curb_gold',
    name: 'Gold curb chain',
    description: 'Plain gold curb chain without a pendant, worn round the neck.',
    attach: { neck: [0, -LOW - 0.05, 0], grip: [0, -LOW - 0.43, 0.3] },
    actions: ['wear', 'hold'],
    // Without a pendant it is less tall, so it is lowered to stand on the ground.
    parts: chain(38, '#e8a92c').map((p) => ({ ...p, at: [p.at[0], p.at[1] - 0.05, p.at[2]] as Vec })),
  },
  {
    id: 'emerald_coin',
    name: 'Emerald coin chain',
    description: 'Gold chain with a green emerald coin pendant, worn round the neck: rich, heirloom.',
    attach: { neck: [0, -LOW, 0], grip: [0, -LOW - 0.38, 0.3] },
    actions: ['wear', 'hold'],
    parts: [
      ...chain(38, '#f0b92e'),
      mid('cylinder', [0.21, 0.035, 0.21], [0, -0.465 - LOW + 0.06, 0.335], '#f5c338', { turn: [90, 0, 0], finish: 'metal' }),
      mid('box', [0.09, 0.09, 0.03], [0, -0.465 - LOW + 0.06, 0.356], '#128a5c', { turn: [0, 0, 45], finish: 'metal' }),
    ],
  },
  {
    id: 'rocking-chair',
    name: 'Rocking chair',
    description: 'Wooden rocking chair with a cushion. Whoever sits in it rocks gently: grandmother, porch, nursery.',
    attach: { seat: [0, 0.74, 0.02], top: [0, 0.74, 0.02] },
    actions: ['sit', 'rock'],
    parts: [
      ...both((d) =>
        cut(
          [...Array.from({ length: 13 }, (_, i): [number, number] => [-1.2 + i * 0.19, 0.115 * (-1.2 + i * 0.19) ** 2]), ...Array.from({ length: 13 }, (_, i): [number, number] => [1.08 - i * 0.19, 0.115 * (1.08 - i * 0.19) ** 2 + 0.1])],
          0.11, [d * 0.5, 0, 0], darkWood, { round: 0.2 },
        ),
      ),
      ...both((d) => rod([d * 0.5, 0.1, 0.42], [d * 0.48, 0.84, 0.44], 0.1, darkWood)),
      ...both((d) => rod([d * 0.5, 0.1, -0.44], [d * 0.48, 0.62, -0.44], 0.1, darkWood)),
      box([1.1, 0.09, 1.02], [0, 0.56, 0], wood, { round: 0.3 }),
      box([0.98, 0.1, 0.9], [0, 0.64, 0.03], '#5f8f8a', { round: 0.45 }),
      ...both((d) => rod([d * 0.48, 0.6, -0.45], [d * 0.48, 2.05, -0.7], 0.1, darkWood)),
      ...[-0.3, -0.1, 0.1, 0.3].map((x) => rod([x, 0.62, -0.46], [x, 1.85, -0.67], 0.055, wood)),
      mid('box', [1.1, 0.3, 0.09], [0, 1.95, -0.685], wood, { round: 0.4, turn: [-10, 0, 0] }),
      mid('box', [1.0, 0.1, 0.07], [0, 1.2, -0.555], wood, { round: 0.3, turn: [-10, 0, 0] }),
      // Low enough to pass under the thick arms of whoever knits in it.
      ...both((d) => box([0.17, 0.07, 1.08], [d * 0.5, 0.83, -0.02], wood, { round: 0.4 })),
      ...both((d) => rod([d * 0.5, 0.24, -0.42], [d * 0.5, 0.24, 0.42], 0.06, darkWood)),
      rod([-0.5, 0.3, 0.42], [0.5, 0.3, 0.42], 0.06, darkWood),
    ],
  },
  {
    id: 'knitting',
    name: 'Knitting',
    description: 'Two needles with a striped scarf that gets longer as someone knits, and a ball of yarn. Held in both hands, sitting.',
    attach: { grip: [0, 0.98, 0], top: [0, 1.2, 0] },
    actions: ['hold'],
    parts: [
      rod([-0.34, 0.95, -0.02], [0.17, 1.2, 0.08], 0.03, '#d9b98a'),
      rod([0.34, 0.95, 0.02], [-0.17, 1.2, 0.05], 0.03, '#d9b98a'),
      ...both((d) => mid('sphere', [0.07, 0.07, 0.07], [d * 0.35, 0.945, -0.01], '#a5432f')),
      box([0.44, 0.045, 0.06], [0, 1.09, 0.06], '#f0a7b6', { round: 0.45 }),
      box([0.42, 0.28, 0.05], [0, 0.82, 0.07], '#d9637c', { round: 0.3 }),
      ...[0.88, 0.99].map((y) => box([0.424, 0.045, 0.054], [0, y, 0.07], '#f6ead2', { round: 0.2 })),
      box([0.42, 0.05, 0.4], [0, 0.8, 0.25], '#d9637c', { round: 0.3 }),
      ...[0.18, 0.3].map((z) => box([0.424, 0.054, 0.05], [0, 0.798, z], '#f6ead2', { round: 0.2 })),
      box([0.42, 0.84, 0.05], [0, 0.008, 0.44], '#d9637c', { round: 0.3, grows: true }),
      ball([0.27, 0.27, 0.27], [-0.36, 0.72, 0.1], '#d9637c'),
      ...[[20, 0], [70, 30], [100, -40], [50, 80]].map(([a, b]) => mid('torus', [0.275, 0.022, 0.275], [-0.36, 0.855, 0.1], '#e88197', { turn: [a, 0, b] })),
      rod([-0.3, 0.97, 0.1], [-0.16, 1.12, 0.06], 0.014, '#d9637c'),
    ],
  },
];
