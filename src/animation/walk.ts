// Five steps over 2.4 units. Foot positions are absolute while planted.
export function walk(u: number) {
  const marks = [0, 0.6, 1.2, 1.8, 2.4, 2.4];
  const step = Math.min(4, Math.floor(u * 5));
  const phase = u * 5 - step;
  const blend = phase * phase * (3 - 2 * phase);
  const planted = marks[step];
  const from = marks[Math.max(0, step-1)];
  const to = marks[step+1];
  const moving = from + blend * (to-from);
  const center = (from + phase*(to-from) + planted) / 2;
  const side = step % 2 === 0 ? 1 : -1;
  const lift = Math.sin(Math.PI*phase);
  const foot = (s: number) => ({
    z: (s === side ? moving : planted) - center,
    y: s === side ? lift * 0.137 : 0,
  });
  return {
    z: center - 2.4,
    bounce: lift*0.041,
    swing: (foot(-1).z-foot(1).z) / 0.6,
    foot,
  };
}
