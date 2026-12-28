import { interpolate, useVideoConfig } from 'remotion';
import type { CaptionGroup } from '../../audio/captions';
import type { Tone } from '../../scene/schema';
import { Ink } from './Ink';
import { CAPTION, type Box } from './place';
import { toneColor } from './tones';

// The phrase being spoken, key words colored by meaning.
export function Phrase({
  active,
  tones,
  frame,
  box,
}: {
  active: CaptionGroup;
  tones: (Tone | undefined)[];
  frame: number; // of the whole video, like the word times
  box: Box;
}) {
  const { width, height, fps } = useVideoConfig();
  const age = frame - Math.ceil(active.start * fps - 1e-4);
  const pop = interpolate(age, [0, 2, 4], [0.86, 1.05, 1], { extrapolateRight: 'clamp' });
  const runs = active.group.flatMap(({ w }, i) => {
    const tone = tones[i];
    return /[\p{L}\p{N}]/u.test(w) ? [{ text: w.toUpperCase(), color: tone && toneColor[tone] }] : [];
  });
  if (!runs.length) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: ((box.left + box.right) / 2) * width,
        top: ((box.top + box.bottom) / 2) * height,
        transform: `translate(-50%, -50%) scale(${pop})`,
      }}
    >
      <Ink runs={runs} size={CAPTION.size * height} width={CAPTION.width * width} />
    </div>
  );
}
