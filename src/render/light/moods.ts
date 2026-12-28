import type { Mood, SceneShot } from '../../scene/schema.ts';

type RGB = string;
type Vec = [number, number, number];
// One complete light setup. Directions point toward the light. The key belongs
// to the place, so it stays put between shots. Fill and rim follow the camera,
// as they would on a film set: x is right, y is up and z is toward the camera.
export type Setup = {
  sky: { high: RGB; low: RGB; cloud: number; stars: number; disc: RGB | null; sun?: boolean };
  key: { from: Vec; color: RGB; power: number; soft: number; leaves: boolean; lamps?: boolean }; // `lamps` lets nearby lamps aim it
  ambient: { sky: RGB; ground: RGB; power: number };
  fill: { from: Vec; color: RGB; power: number };
  rim: { from: Vec; color: RGB; power: number };
  // A warm or cold source beside the subject. `reach` is how far its pool of
  // light spreads before the set falls away into shadow; 0 lights everything.
  lamp: { at: Vec; color: RGB; power: number; reach: number; dark: number };
  fog: { color: RGB; near: number; far: number }; // measured from behind the subject
  windows: number; // how strongly lit windows and street lamps glow
  neon: number; // brightness of signs and city lights
  drain: number; // how much color the scenery loses; characters keep theirs
  ink: number; // brightness of drawn faces, which ignore the lights
  exposure: number;
  bloom: number;
  veil: { color: RGB; power: number }; // hazy light spilling in from the key side
  blur: number; // depth of field
  ao: number;
  footing?: number; // darkness of the ground right at the feet
  grade: { shadow: RGB; light: RGB; saturation: number; soften: number; contrast: number; vignette: number };
};

// Walls close by pass a lamp's light around, so a dark room still reads as a room.
const room = (s: Setup): Setup => ({ ...s, ambient: { ...s.ambient, power: 2.2 * s.ambient.power }, lamp: { ...s.lamp, dark: 0.34 } });
let lampRoom: Setup | undefined;
export const setupOf = (mood: keyof typeof setups, indoor = false): Setup => (indoor && mood === 'lamp' ? (lampRoom ??= room(setups.lamp)) : setups[mood]);
export const setups: Record<Mood, Setup> = {
  sunny: {
    sky: { high: '#0f7fc4', low: '#8fd8e6', cloud: 0.62, stars: 0, disc: null },
    key: { from: [-5.8, 5, 4], color: '#fff0d8', power: 5.9, soft: 1.8, leaves: true },
    ambient: { sky: '#8fcdf2', ground: '#a99a86', power: 1.15 },
    fill: { from: [0.5, 0.4, 1], color: '#e2ecff', power: 0.75 },
    rim: { from: [0.8, 0.7, -1], color: '#fff0cf', power: 1.7 },
    lamp: { at: [0, 3, 2], color: '#ffffff', power: 0, reach: 0, dark: 0 },
    fog: { color: '#9fd6e4', near: 4.5, far: 38 },
    windows: 0.35,
    neon: 1,
    drain: 0,
    ink: 0.92,
    exposure: 0.82,
    bloom: 0.42,
    veil: { color: '#d8ecff', power: 0.2 },
    blur: 1,
    ao: 2.6,
    footing: 0.8,
    grade: { shadow: '#062430', light: '#fffaf0', saturation: 1.08, soften: 0.12, contrast: 1.13, vignette: 0.3 },
  },
  golden: {
    sky: { high: '#4a5fa8', low: '#ffb36b', cloud: 0.75, stars: 0, disc: '#ffd48a', sun: true },
    key: { from: [-7, 3.6, 4.2], color: '#ffc794', power: 5.8, soft: 3.2, leaves: true },
    ambient: { sky: '#a9a0dc', ground: '#b87a54', power: 1.15 },
    fill: { from: [0.6, 0.3, 1], color: '#ffe0cc', power: 0.8 },
    rim: { from: [0.8, 0.5, -1], color: '#ffb45e', power: 3.4 },
    lamp: { at: [0, 3, 2], color: '#ffffff', power: 0, reach: 0, dark: 0 },
    fog: { color: '#f2a36c', near: 1.5, far: 30 },
    windows: 1,
    neon: 1.3,
    drain: 0,
    ink: 0.85,
    exposure: 0.8,
    bloom: 0.62,
    veil: { color: '#ffb56a', power: 0.42 },
    blur: 1.15,
    ao: 1,
    grade: { shadow: '#2a1030', light: '#fff0d6', saturation: 0.95, soften: 0.34, contrast: 1.07, vignette: 0.38 },
  },
  lamp: {
    sky: { high: '#0a1130', low: '#3b2b4a', cloud: 0.25, stars: 0.6, disc: null },
    key: { from: [-4.5, 4.6, 4.4], color: '#ffc794', power: 4.6, soft: 4, leaves: false, lamps: true },
    ambient: { sky: '#4c5890', ground: '#5c4038', power: 0.7 },
    fill: { from: [0.7, 0.2, 1], color: '#ffd9c0', power: 0.55 },
    rim: { from: [1.5, 0.6, -0.8], color: '#6f9bff', power: 10 },
    lamp: { at: [-2.6, 3.2, 1.9], color: '#ffc58c', power: 27, reach: 4.2, dark: 0.05 },
    fog: { color: '#1c1320', near: 2, far: 26 },
    windows: 1.7,
    neon: 1.5,
    drain: 0,
    ink: 0.72,
    exposure: 0.84,
    bloom: 0.62,
    veil: { color: '#ff9c4a', power: 0.1 },
    blur: 1.3,
    ao: 1.15,
    grade: { shadow: '#160510', light: '#ffe9c8', saturation: 0.92, soften: 0.36, contrast: 1.08, vignette: 0.7 },
  },
  moonlight: {
    sky: { high: '#02040e', low: '#0b1632', cloud: 0.3, stars: 1, disc: '#dfe9ff' },
    key: { from: [-4.5, 6.4, 4.4], color: '#b3c8fa', power: 2.6, soft: 2.2, leaves: true },
    ambient: { sky: '#5670b0', ground: '#141a38', power: 0.5 },
    fill: { from: [0.4, 0.4, 1], color: '#c3d0ff', power: 0.55 },
    rim: { from: [0.8, 0.8, -1], color: '#a9c8ff', power: 3 },
    lamp: { at: [0, 3.4, 1.3], color: '#a9c1ff', power: 6, reach: 3.7, dark: 0.1 },
    fog: { color: '#0a1430', near: 2, far: 32 },
    windows: 1.2,
    neon: 1.5,
    drain: 0.25,
    ink: 0.7,
    exposure: 0.95,
    bloom: 0.7,
    veil: { color: '#6f93e8', power: 0.06 },
    blur: 1.1,
    ao: 1.3,
    grade: { shadow: '#030a20', light: '#eef3ff', saturation: 0.98, soften: 0.4, contrast: 1.1, vignette: 0.62 },
  },
  overcast: {
    sky: { high: '#6f8796', low: '#c4d0d2', cloud: 1, stars: 0, disc: null },
    key: { from: [-2.6, 8, 4], color: '#dfeaf2', power: 2.2, soft: 7, leaves: false },
    ambient: { sky: '#b4c8d6', ground: '#5d6260', power: 1.75 },
    fill: { from: [0.4, 0.3, 1], color: '#dbe7ef', power: 0.4 },
    rim: { from: [0.6, 0.9, -1], color: '#e4f1fa', power: 1.5 },
    lamp: { at: [0, 3, 2], color: '#ffffff', power: 0, reach: 0, dark: 0 },
    fog: { color: '#b3c1c6', near: 1, far: 19 },
    windows: 0.9,
    neon: 1.1,
    drain: 0.35,
    ink: 0.85,
    exposure: 0.86,
    bloom: 0.36,
    veil: { color: '#d7e2e8', power: 0.12 },
    blur: 1,
    ao: 1.25,
    grade: { shadow: '#0b1a24', light: '#f4f8fa', saturation: 0.86, soften: 0.12, contrast: 1.05, vignette: 0.36 },
  },
  corridor: {
    sky: { high: '#ffffff', low: '#e9f4f4', cloud: 0, stars: 0, disc: null },
    key: { from: [-1.6, 7, 3.4], color: '#fff8ec', power: 3.3, soft: 6, leaves: false },
    ambient: { sky: '#eaf6fa', ground: '#b9b2a8', power: 1.75 },
    fill: { from: [0.2, 0.3, 1], color: '#ffffff', power: 0.5 },
    rim: { from: [0.3, 1.2, -1], color: '#f2fbff', power: 1.9 },
    lamp: { at: [0, 3, 2], color: '#ffffff', power: 0, reach: 0, dark: 0 },
    fog: { color: '#f4faf9', near: 1.5, far: 14 },
    windows: 0.7,
    neon: 1.4,
    drain: 0.3,
    ink: 0.95,
    exposure: 0.92,
    bloom: 0.95,
    veil: { color: '#ffffff', power: 0.07 },
    blur: 1.2,
    ao: 1.2,
    grade: { shadow: '#04222a', light: '#fffdf8', saturation: 1.02, soften: 0.12, contrast: 1.08, vignette: 0.26 },
  },
  void: {
    sky: { high: '#4b4c51', low: '#6d6e73', cloud: 0.3, stars: 0, disc: '#b4b5ba' },
    key: { from: [-4.4, 6, 4.6], color: '#fff6ea', power: 3.7, soft: 3, leaves: false },
    ambient: { sky: '#8f9198', ground: '#4c4a4c', power: 1.0 },
    fill: { from: [0.4, 0.2, 1], color: '#e8e8f0', power: 0.32 },
    rim: { from: [0.8, 0.8, -1], color: '#ffffff', power: 2.6 },
    lamp: { at: [0, 3.2, 2], color: '#fff3df', power: 6, reach: 7.5, dark: 0.45 },
    fog: { color: '#66676c', near: 0.8, far: 12 },
    windows: 0,
    neon: 0.45,
    drain: 1,
    ink: 0.85,
    exposure: 0.86,
    bloom: 0.55,
    veil: { color: '#c9cad2', power: 0.14 },
    blur: 1.1,
    ao: 1.25,
    grade: { shadow: '#0a0a0e', light: '#ffffff', saturation: 0.94, soften: 0.1, contrast: 1.08, vignette: 0.55 },
  },
};

const night = new Set<SceneShot['location']>(['roof']);
// Places without trees get no leaf shadows.
export const treeless = new Set<SceneShot['location']>(['roof', 'harbor', 'town_above']);
// Shots without a mood get one from where they are and the older `lighting` value.
export function moodOf({ mood, location, lighting }: Pick<SceneShot, 'mood' | 'location' | 'lighting'>, own?: Mood): Mood {
  if (mood) return mood;
  if (own && lighting === 'natural') return own; // the place's usual light
  const dark = night.has(location);
  if (lighting === 'dim') return 'moonlight';
  if (lighting === 'warm') return dark ? 'lamp' : 'golden';
  if (lighting === 'cool') return dark ? 'moonlight' : 'overcast';
  return dark ? 'moonlight' : location === 'sunset' ? 'golden' : 'sunny';
}
