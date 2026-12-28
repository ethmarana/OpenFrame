import type { Part } from './schema.ts';

// Original starter props. Everything stands on y 0. Sizes suit the blocky cast:
// hands are 0.46 wide, hips sit at 0.97, and a teenager is about 2.4 tall.
type Vec = [number, number, number];
type Extra = Partial<Pick<Part, 'turn' | 'finish' | 'round' | 'taper' | 'text' | 'ink'>>;
type PartInput = Pick<Part, 'shape' | 'size' | 'color' | 'at'> & Extra;
const part = (shape: Part['shape'], size: Vec, at: Vec, color: string, more: Extra = {}): PartInput => ({ shape, size, at, color, ...more });
const box = (size: Vec, at: Vec, color: string, more?: Extra) => part('box', size, at, color, more);
const tube = (size: Vec, at: Vec, color: string, more?: Extra) => part('cylinder', size, at, color, more);
const ball = (size: Vec, at: Vec, color: string, more?: Extra) => part('sphere', size, at, color, more);
const ring = (size: Vec, at: Vec, color: string, more?: Extra) => part('torus', size, at, color, more);
const both = (make: (d: number) => PartInput) => [make(-1), make(1)];
const corners = (x: number, z: number, make: (at: [number, number]) => PartInput) =>
  [[-x, z], [x, z], [-x, -z], [x, -z]].map((c) => make(c as [number, number]));

const wood = '#a8703f',
  darkWood = '#80502c',
  steel = '#4b505c';
type Entry = {
  id: string;
  name: string;
  description: string;
  attach: Partial<Record<'grip' | 'seat' | 'top', Vec>>;
  actions: ('hold' | 'sit' | 'place-on' | 'open' | 'wear' | 'read' | 'drink')[];
  parts: PartInput[];
};

export const props: Entry[] = [
  {
    id: 'phone',
    name: 'Phone',
    description: 'Smartphone with a lit screen and a coral case. Fits in a hand.',
    attach: { grip: [0, 0.12, 0] },
    actions: ['hold', 'read'],
    parts: [
      box([0.32, 0.62, 0.05], [0, 0, 0], '#e4604f', { round: 0.45 }),
      box([0.285, 0.575, 0.012], [0, 0.0225, 0.024], '#1d2029', { round: 0.4, finish: 'glossy' }),
      box([0.25, 0.49, 0.006], [0, 0.065, 0.031], '#8fd6f2', { round: 0.2, finish: 'glow' }),
      box([0.17, 0.075, 0.005], [-0.025, 0.41, 0.036], '#ffffff', { round: 0.4, finish: 'glow' }),
      box([0.15, 0.075, 0.005], [0.035, 0.3, 0.036], '#58c98b', { round: 0.4, finish: 'glow' }),
      box([0.17, 0.075, 0.005], [-0.025, 0.19, 0.036], '#ffffff', { round: 0.4, finish: 'glow' }),
      box([0.11, 0.11, 0.02], [-0.07, 0.46, -0.032], '#c34a3b', { round: 0.4 }),
      tube([0.05, 0.02, 0.05], [-0.07, 0.505, -0.046], '#1d2029', { turn: [90, 0, 0], finish: 'glossy' }),
    ],
  },
  {
    id: 'cup',
    name: 'Mug',
    description: 'Ceramic mug of hot chocolate, teal with a cream stripe.',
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
    description: 'Open silver laptop with a bright screen, for a desk or homework scene.',
    attach: { grip: [0, 0, 0], top: [0, 0.05, 0] },
    actions: ['hold', 'place-on', 'open'],
    parts: [
      box([1.0, 0.05, 0.68], [0, 0, 0.05], '#c5cad3', { round: 0.4, finish: 'metal' }),
      ...[0, 1, 2, 3].map((i) => box([0.84, 0.012, 0.07], [0, 0.048, -0.17 + i * 0.09], '#3b3f4a', { round: 0.3 })),
      box([0.28, 0.006, 0.15], [0, 0.049, 0.27], '#aab0bb', { round: 0.2 }),
      box([1.0, 0.66, 0.04], [0, 0.04, -0.35], '#c5cad3', { round: 0.4, turn: [-12, 0, 0], finish: 'metal' }),
      box([0.92, 0.57, 0.01], [0, 0.095, -0.327], '#4d86d9', { round: 0.2, turn: [-12, 0, 0], finish: 'glow' }),
      box([0.5, 0.06, 0.006], [-0.14, 0.5, -0.352], '#e8f1ff', { round: 0.3, turn: [-12, 0, 0], finish: 'glow' }),
      box([0.7, 0.05, 0.006], [-0.04, 0.4, -0.331], '#a9c8f5', { round: 0.3, turn: [-12, 0, 0], finish: 'glow' }),
      box([0.62, 0.05, 0.006], [-0.08, 0.31, -0.312], '#a9c8f5', { round: 0.3, turn: [-12, 0, 0], finish: 'glow' }),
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
];
