// The planted foot travels with the belt. Each contact triggers the counter and audio.
export const STEP_FRAMES = 13;
export const STRIDE = 0.56;
export function treadmillGait(frame: number) {
  const step = Math.floor(frame / STEP_FRAMES),
    u = (frame % STEP_FRAMES) / STEP_FRAMES;
  const side = step % 2 ? -1 : 1;
  const lift = Math.sin(Math.PI * u);
  const foot = (s: number) =>
    s === side
      ? { z: STRIDE * (0.5 - u), y: 0 }
      : { z: STRIDE * (u - 0.5 - Math.sin(2 * Math.PI * u) / Math.PI), y: 0.145 * lift * lift };
  return { z: 0, bounce: 0.04 * lift * lift, swing: (foot(-1).z - foot(1).z) / STRIDE, foot };
}
export function earnings(label: string, frame: number) {
  if (!/^\$\d[\d,]*$/.test(label)) return null;
  const steps = Math.floor(frame / STEP_FRAMES);
  const amount = Number(label.slice(1).replaceAll(',', '')) + steps;
  return {
    steps,
    amount: '$' + amount.toLocaleString('en-US'),
    phase: (frame % STEP_FRAMES) / STEP_FRAMES,
  };
}
