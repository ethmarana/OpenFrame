export const strides = (length: number) => Math.max(1, Math.round(length / 0.6));
// Even strides plus a closing step. Foot positions are absolute while planted.
// `pace` may reshape time inside a step, for instance to pause on it.
export function walk(u: number, length = 2.4, n = strides(length), pace = (p: number) => p) {
  const marks = Array.from({ length: n + 2 }, (_, i) => (length * Math.min(i, n)) / n);
  const step = Math.min(n, Math.floor(u * (n + 1)));
  const phase = pace(u * (n + 1) - step);
  const blend = phase * phase * (3 - 2 * phase);
  const planted = marks[step];
  const from = marks[Math.max(0, step - 1)];
  const to = marks[step + 1];
  const moving = from + blend * (to - from);
  const center = (from + phase * (to - from) + planted) / 2;
  const side = step % 2 === 0 ? 1 : -1;
  const lift = Math.sin(Math.PI * phase);
  const foot = (s: number) => ({
    z: (s === side ? moving : planted) - center,
    y: s === side ? lift * 0.137 : 0,
  });
  return {
    z: center - length,
    bounce: lift * 0.041,
    swing: (foot(-1).z - foot(1).z) / (length / n),
    foot,
  };
}
