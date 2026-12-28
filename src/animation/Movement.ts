import type { FaceExpression } from '../characters/look.ts';
import { smooth, type Beat } from '../timeline.ts';
import { treadmillGait } from './treadmill.ts';
import { walk } from './walk.ts';

// Everything is a function of the requested frame so playback, scrubbing and
// multi-worker export agree. Gestures have a wind-up and settle into a pose.
type Pose = { shot: Pick<Beat['shot'], 'action' | 'frames'>; local: number };
type Layers = {
  gait?: ReturnType<typeof walk>; // replaces the action's own legs
  clock?: number; // keeps breathing and blinking steady when an action starts mid-shot
  hold?: number; // 0..1, left arm raised to carry
  release?: number; // 1..0, lets a gesture settle before it ends
  expression?: FaceExpression;
};
export function pose({ shot: { action, frames }, local }: Pose, layers: Layers = {}) {
  const f = local;
  const { clock = f, hold = 0, release = 1, expression = 'neutral' } = layers;
  const t = clock / 30;
  const ease = (a: number, b: number) => smooth(Math.max(0, Math.min(1, (f - a) / (b - a))));
  const phase = Math.min(1, f / Math.min(84, Math.max(1, frames - 1)));
  const gait =
    layers.gait ??
    (action === 'treadmill' ? treadmillGait(f) : walk(action === 'walk' ? phase : 1));
  const up = release * ease(0, Math.min(9, frames * 0.3));
  const wave = action === 'wave' ? up : 0;
  const point = action === 'point' ? up : 0;
  const dancing = action === 'dance';
  const dance = dancing ? up : 0;
  const look = action === 'look' ? up * Math.sin(3.2 * t) : 0;
  const wish = action === 'wish' ? up : 0;
  const surprise = action === 'react' ? release * ease(0, 5) : 0;
  const hop = action === 'jump' ? Math.min(1, f / Math.min(frames - 1, 35)) : 0;
  const air = Math.min(1, Math.max(0, (hop - 0.17) / 0.64));
  const lift = 4 * air * (1 - air);
  const squat =
    Math.max(0, Math.sin(Math.PI * Math.min(hop / 0.22, 1))) +
    0.8 * Math.sin(Math.PI * Math.max(0, (hop - 0.79) / 0.21));
  const pulse = Math.sin(t * 8);
  const bounce = gait.bounce + 0.09 * dance * Math.abs(pulse) - squat * 0.07;
  const headYaw =
    0.07 * gait.swing + 0.56 * look + 0.5 * point + 0.15 * dance * pulse + 0.036 * Math.sin(t * 2);
  const tilt = 0.05 * Math.sin(t * 2.5) + 0.14 * dance * pulse - 0.09 * wave + 0.085 * look;
  const blink = expression === 'eyes-closed' || wish > 0.62 || (clock % 98 >= 64 && clock % 98 <= 66);
  function arm(s: number) {
    const high = s === 1 ? wave : 0;
    const signal = s === 1 ? point : 0;
    const carry = s === -1 ? hold : 0;
    const swing =
      -s * gait.swing * 0.49 -
      wish * 1.23 -
      0.56 * surprise -
      0.11 * high -
      0.25 * signal -
      0.12 * lift;
    const spread =
      s *
      (0.09 -
        0.62 * wish +
        1.08 * surprise +
        1.9 * lift +
        high * (1.98 + 0.2 * Math.sin(t * 11)) +
        signal * 1.56 +
        dance * (1.1 + s * 0.93 * pulse) +
        0.04 * Math.sin(3 * t));
    return {
      swing: swing + carry * (-1.05 - swing),
      spread: spread * (1 - carry),
      elbow: -0.48 * high - 0.25 * dance - 0.17 * Math.abs(gait.swing) - 0.23 * wish,
    };
  }
  return {
    gait,
    wish,
    point,
    blink,
    bounce,
    headYaw,
    tilt,
    surprise: expression === 'surprised' ? 1 : surprise,
    dance,
    pulse,
    arm,
    altitude: lift * 0.65,
    breath: 0.017 * Math.sin(t * 3.7),
    pitch: wish * 0.16 - 0.11 * surprise - 0.09 * lift - 0.09 * point + 0.04 * Math.sin(2.6 * t),
    pop: surprise * Math.sin(Math.PI * Math.min(1, f / 13)),
  };
}
