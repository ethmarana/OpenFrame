import { clamp } from './rig.ts';

// Shapes over time. All take frames and are zero before they start.
const smooth = (u: number) => u * u * (3 - 2 * u);
export const ramp = (f: number, a: number, b: number) => smooth(clamp((f - a) / (b - a)));
// Up and down again between two frames, starting and ending at rest.
export const bump = (f: number, a: number, b: number) => (f <= a || f >= b ? 0 : Math.sin((Math.PI * (f - a)) / (b - a)) ** 2);
// Arrives fast, overshoots a little and settles: a mass on a spring.
export function spring(f: number, speed = 2.4, damping = 0.6) {
  const t = Math.max(0, f) / 30,
    w = 2 * Math.PI * speed,
    d = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(d * t) + ((damping * w) / d) * Math.sin(d * t));
}
// Values at key frames, eased between them.
export function keys(f: number, list: [frame: number, value: number][]) {
  let [from, a] = list[0];
  for (const [to, b] of list) {
    if (f <= to) return to === from ? b : a + (b - a) * ramp(f, from, to);
    [from, a] = [to, b];
  }
  return a;
}
// A slow swing that rests at both ends instead of passing through them.
export const rest = (x: number, hard = 2.5) => Math.tanh(hard * Math.sin(x)) / Math.tanh(hard);
