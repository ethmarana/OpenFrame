import { AbsoluteFill, interpolate, useVideoConfig } from 'remotion';
import { fit, Ink } from '../captions/Ink';
import { FONT, WEIGHT } from '../captions/font';
import { wrap } from '../captions/place';
import { INK, toneColor, toneText, WHITE } from '../captions/tones';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const arrive = (age: number, at: number) => ({
  opacity: interpolate(age, [at - 1, at + 2], [0, 1], clamp),
  transform: `scale(${interpolate(age, [at, at + 3, at + 6], [0.8, 1.05, 1], clamp)})`,
});

// Darkens the picture so the question reads over anything.
export const EndShade = ({ age }: { age: number }) => (
  <AbsoluteFill
    style={{
      opacity: interpolate(age, [-1, 6], [0, 1], clamp),
      background:
        'linear-gradient(rgba(10,10,20,0.86), rgba(10,10,20,0.62) 40%, rgba(10,10,20,0.5) 52%, rgba(10,10,20,0.86) 78%)',
    }}
  />
);

export function EndCard({ question, detail, age }: { question: string; detail: string; age: number }) {
  const { width, height } = useVideoConfig();
  const wide = 0.84 * width;
  const choices = detail.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 2);
  const colored = toneText(question);
  let used = 0;
  const lines = wrap(question, 15).map((l) => {
    const n = l.split(' ').length;
    return colored.slice(used, (used += n));
  });
  const size = Math.min(0.056, 0.17 / Math.max(1, lines.length)) * height;
  const pill = 0.056 * height;
  const letters = ['A', 'B'];
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ paddingTop: 0.03 * height, ...arrive(age, 0) }}>
        {lines.map((runs, i) => (
          <div key={i} style={{ display: 'grid', justifyContent: 'center' }}>
            <Ink runs={runs} size={size} width={wide} />
          </div>
        ))}
      </div>
      <div style={{ marginTop: 'auto', display: 'grid', gap: 0.013 * height, justifyItems: 'stretch' }}>
        {choices.map((c, i) => {
          const label = c.toUpperCase();
          const room = 0.6 * width - (choices.length > 1 ? pill : 0);
          return (
            <div
              key={i}
              style={{
                ...arrive(age, 6 + i * 4),
                height: pill,
                minWidth: 0.5 * width,
                boxSizing: 'border-box',
                padding: `0 ${pill * 0.5}px 0 ${pill * (choices.length > 1 ? 0.14 : 0.5)}px`,
                display: 'flex',
                alignItems: 'center',
                gap: pill * 0.28,
                borderRadius: pill,
                border: `${0.0032 * height}px solid ${INK}`,
                background: i ? toneColor.object : toneColor.time,
                boxShadow: `0 ${0.0045 * height}px 0 ${INK}`,
                color: INK,
                fontFamily: FONT,
                fontWeight: WEIGHT,
                fontSize: fit(label, 0.031 * height, room),
                whiteSpace: 'nowrap',
              }}
            >
              {choices.length > 1 && (
                <span
                  style={{
                    width: pill * 0.72,
                    height: pill * 0.72,
                    flex: 'none',
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: '50%',
                    background: INK,
                    color: WHITE,
                    fontSize: pill * 0.44,
                  }}
                >
                  {letters[i]}
                </span>
              )}
              <span style={{ flex: 1, textAlign: 'center' }}>{label}</span>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 0.016 * height, ...arrive(age, 16) }}>
        <Ink
          runs={[
            { text: choices.length > 1 ? 'A OR B?' : 'YOUR TURN:', color: toneColor.quote },
            { text: 'COMMENT BELOW' },
          ]}
          size={0.032 * height}
          width={wide}
        />
      </div>
    </div>
  );
}
