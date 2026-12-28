import type { Episode } from '../timeline.ts';
import type { pose } from '../animation/Movement.ts';
export const ink = '#23162d',
  snow = '#fff0cc',
  dark = '#1d3050';
export const sides = [-1, 1];
export type Cast = Episode['actor'];
export type Motion = ReturnType<typeof pose>;
export const rnd = (i: number) => {
  const n = Math.sin(i * 532.345 + 5.9) * 9494;
  return n - Math.floor(n);
};
