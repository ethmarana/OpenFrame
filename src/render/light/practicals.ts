type Vec = [number, number, number];
// A light source that is part of a place: a lamp, a sign, a screen. Power is in
// the same units as the lamp mood (about 5 for a small lamp, 20 for a strong one).
export type Practical = { at: Vec; color: string; power: number };

// How many shine at once. The number is fixed so shaders are never rebuilt.
export const SHINING = 4;

// The practicals nearest the subject. As one drops out of the nearest few it
// fades to nothing first, so a moving subject never makes a light pop.
export function nearest(all: readonly Practical[], subject: Vec): Practical[] {
  const ranked = all
    .map((p) => ({ p, d: Math.hypot(...p.at.map((v, i) => v - subject[i])) }))
    .sort((a, b) => a.d - b.d);
  const next = ranked[SHINING]?.d ?? Infinity;
  return ranked.slice(0, SHINING).map(({ p, d }) => ({
    ...p,
    power: next === Infinity ? p.power : p.power * Math.min(1, Math.max(0, (next - d) / (0.25 * next || 1))),
  }));
}

// A lamp or screen lights the face next to it but never burns it out: it dims until
// the nearest face gets no more than this. Matches the falloff in shaders.ts.
const FACE = 1.1;
export function gentle(p: Practical, faces: readonly Vec[]): Practical {
  const near = Math.min(...faces.map((f) => Math.hypot(...p.at.map((v, i) => v - f[i]))));
  return near === Infinity ? p : { ...p, power: Math.min(p.power, FACE * (near * near + 1)) };
}

// Screens light whoever sits in front of them. `list` is the parts of an object
// standing at `at`; many screens shine as one light, a little in front of them.
type Panel = { at: Vec; size: Vec; screen?: string };
export function glowOf(list: readonly Panel[], at: Vec, facing: number, scale: number): Practical | undefined {
  const lit = list.filter((p) => p.screen);
  const area = lit.reduce((n, p) => n + p.size[0] * p.size[1], 0);
  if (area * scale * scale < 0.12) return undefined;
  const mid = (read: (p: Panel) => number) => (lit.reduce((n, p) => n + read(p) * p.size[0] * p.size[1], 0) / area) * scale;
  const [x, y, z] = [mid((p) => p.at[0]), mid((p) => p.at[1] + p.size[1] / 2), mid((p) => p.at[2] + 0.55)];
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return { at: [at[0] + x * cos + z * sin, at[1] + y, at[2] + z * cos - x * sin], color: '#a9d2ff', power: Math.min(9, 3 + 2.4 * area * scale * scale) };
}

// Sources in the built-in sets, by location.
const warm = '#ffb868';
const street: Practical[] = [
  { at: [-2.05, 3.38, -2.8], color: warm, power: 7 },
  { at: [2.05, 3.38, -4.4], color: warm, power: 7 },
];
export const practicals: Partial<Record<string, Practical[]>> = {
  square: street,
  sunset: street,
  bakery: [{ at: [-0.5, 2.7, -2.4], color: warm, power: 6 }],
};
