import { AbsoluteFill, interpolate, useVideoConfig } from 'remotion';
import { earnings } from '../animation/treadmill';
import type { Snapshot } from '../scene/evaluate';
import { fit, Ink } from './captions/Ink';
import { FONT, WEIGHT } from './captions/font';
import { wrap, type Layout } from './captions/place';
import { INK, toneColor, WHITE } from './captions/tones';

// Labels, the money counter and the full-line caption.
export function Overlay({
  beat,
  classic,
  labelAt,
  place,
}: {
  beat: Snapshot['beat'];
  classic: boolean;
  labelAt?: number;
  place: Layout;
}) {
  const { width, height } = useVideoConfig();
  const { shot, local } = beat;
  const cash = shot.labelStyle === 'counter' ? earnings(shot.label, local) : null;
  const reveal = shot.labelStyle === 'reveal';
  const age = local - (labelAt ?? 0);
  const pop = interpolate(age, [0, 3, 6], [0.8, 1.06, 1], { extrapolateRight: 'clamp' });
  const at = (box: Layout['label'], scale: number) =>
    ({
      position: 'absolute',
      left: ((box.left + box.right) / 2) * width,
      top: ((box.top + box.bottom) / 2) * height,
      transform: `translate(-50%, -50%) scale(${scale})`,
    }) as const;
  // Full lines are for silent videos: calmer than the spoken captions.
  const lines = wrap(shot.caption, 24);
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a), '');
  const top = place.caption.top < 0.5;
  return (
    <AbsoluteFill style={{ fontFamily: FONT, fontWeight: WEIGHT, textAlign: 'center' }}>
      {cash && age >= 0 && (
        <>
          <div style={at({ ...place.label, bottom: place.label.bottom + 0.04 }, 1 + 0.036 * Math.sin(cash.phase * Math.PI))}>
            <Ink runs={[{ text: cash.amount, color: '#4dff86' }]} size={0.07 * height} width={0.76 * width} />
          </div>
          {shot.camera.type === 'wide' &&
            [0, 1, 2].map((i) => {
              const rise = cash.phase + i,
                step = cash.steps - i;
              if (step <= 0) return null;
              return (
                <div
                  key={step}
                  style={{
                    position: 'absolute',
                    left: (step % 2 ? 53 : 68) + '%',
                    top: 78 - rise * 5.3 + '%',
                    opacity: Math.min(1, 3 - rise),
                    transform: `translate(-50%,-50%) scale(${0.86 + 0.18 * Math.sin(rise * Math.PI)})`,
                  }}
                >
                  <Ink runs={[{ text: '+$1', color: '#4dff86' }]} size={0.05 * height} />
                </div>
              );
            })}
        </>
      )}
      {!cash && shot.label && age >= 0 && (
        <div
          style={{
            ...at(place.label, pop),
            padding: `${0.007 * height}px ${0.022 * height}px`,
            borderRadius: 0.03 * height,
            border: `${0.0032 * height}px solid ${INK}`,
            boxShadow: `0 ${0.0045 * height}px 0 ${INK}, 0 ${0.01 * height}px ${0.02 * height}px rgba(0,0,0,0.4)`,
            background: reveal ? toneColor.quote : WHITE,
            color: INK,
            whiteSpace: 'nowrap',
            lineHeight: 1.15,
            fontSize: fit(shot.label.toUpperCase(), 0.034 * height, 0.68 * width),
          }}
        >
          {shot.label.toUpperCase()}
        </div>
      )}
      {classic && shot.caption && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            ...(top ? { top: '20%' } : { bottom: '22%' }),
            transform: 'translateX(-50%)',
            padding: `${0.01 * height}px ${0.018 * height}px`,
            borderRadius: 0.018 * height,
            background: INK + 'e8',
            color: WHITE,
            whiteSpace: 'nowrap',
            lineHeight: 1.22,
            fontSize: fit(longest, 0.029 * height, 0.76 * width),
          }}
        >
          {lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}
    </AbsoluteFill>
  );
}
