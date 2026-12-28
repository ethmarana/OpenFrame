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
