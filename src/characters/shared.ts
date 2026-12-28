import type { Episode } from '../timeline';
import type { pose } from '../animation/Movement';
export const ink = '#23162d',
  snow = '#fff0cc',
  dark = '#1d3050';
export const sides = [-1, 1];
export type Cast = Episode['actor'];
export type Motion = ReturnType<typeof pose>;
