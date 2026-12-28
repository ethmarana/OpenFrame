import { AbsoluteFill, interpolate, useVideoConfig } from 'remotion';
import { Ink } from '../captions/Ink';
import { INK, toneColor, WHITE } from '../captions/tones';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Old tape over the picture, under all text. Blending is used because it works on
// the finished frame without touching the 3D scene.
export function RewindPicture({ age }: { age: number }) {
  const { height } = useVideoConfig();
  const on = interpolate(age, [-1, 5], [0, 1], clamp);
  const line = height / 240;
  // Two tracking bands climb the picture, as they do when a tape runs backwards.
  const bands = [0, 0.55].map((o) => 1 - ((age / 26 + o) % 1));
  return (
    <AbsoluteFill style={{ opacity: on, overflow: 'hidden' }}>
      <AbsoluteFill style={{ background: '#808080', mixBlendMode: 'saturation', opacity: 0.72 }} />
      <AbsoluteFill style={{ background: '#cdbfa8', mixBlendMode: 'soft-light', opacity: 0.55 }} />
      <AbsoluteFill
        style={{
          background: `repeating-linear-gradient(0deg, rgba(10,10,24,0.2) 0 ${line}px, transparent ${line}px ${line * 2.5}px)`,
        }}
      />
      {bands.map((y, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: (y * 1.16 - 0.08) * height,
            height: (i ? 0.018 : 0.045) * height,
            background: 'linear-gradient(transparent, rgba(255,255,255,0.4) 45%, rgba(255,255,255,0.1) 60%, transparent)',
          }}
        />
      ))}
      <AbsoluteFill style={{ boxShadow: `inset 0 0 ${0.16 * height}px rgba(8,8,20,0.6)` }} />
    </AbsoluteFill>
  );
}

export function RewindLabel({ text, detail, age }: { text: string; detail: string; age: number }) {
  const { width, height } = useVideoConfig();
  const tall = 0.038 * height;
  const slide = interpolate(age, [0, 5], [-0.12, 0], clamp) * width;
  // The arrows step to the left while the tape runs.
  const step = (Math.floor(age / 4) % 3) * 0.05 * tall;
  const arrow = (x: number) => `M${x + 0.62} 0.08 L${x} 0.5 L${x + 0.62} 0.92 Z`;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: tall * 0.45, transform: `translateX(${slide}px)` }}>
      <svg
        width={tall * 1.3}
        height={tall}
        viewBox="0 0 1.3 1"
        style={{ overflow: 'visible', flex: 'none', transform: `translateX(${-step}px)` }}
      >
        <path
          d={arrow(0) + arrow(0.66)}
          fill={WHITE}
          stroke={INK}
          strokeWidth={0.2}
          strokeLinejoin="round"
          paintOrder="stroke"
        />
      </svg>
      <Ink
        runs={[{ text: text.toUpperCase() }, ...(detail ? [{ text: detail.toUpperCase(), color: toneColor.time }] : [])]}
        size={tall}
        width={0.64 * width}
      />
    </div>
  );
}
