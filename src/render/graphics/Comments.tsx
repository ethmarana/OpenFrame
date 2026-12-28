import { interpolate, useVideoConfig } from 'remotion';
import { fit } from '../captions/Ink';
import { FONT, WEIGHT } from '../captions/font';
import { COMMENTS, commentHeight, wrap } from '../captions/place';
import { INK, toneColor, WHITE } from '../captions/tones';

const faces = [toneColor.romance, toneColor.time, toneColor.quote, toneColor.object, '#8fe37a', '#b9a2ff'];
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const ENTER = 7; // frames for a card to arrive and push the others up

// Social comments that stack as they arrive. The oldest leaves when a fourth comes.
export function Comments({ cards }: { cards: { g: { text: string; detail: string }; age: number }[] }) {
  const { width, height } = useVideoConfig();
  const wide = COMMENTS.width * width;
  // Cards arrive in time order, whatever order the project lists them in.
  const order = [...cards].sort((a, b) => b.age - a.age);
  const here = order.map(({ age }) => interpolate(age, [0, ENTER], [0, 1], { ...clamp, easing: (t) => 1 - (1 - t) ** 3 }));
  let y = 0;
  return order.map(({ g, age }, i) => {
    const name = g.detail.replace(/^@/, '').trim() || 'viewer';
    const hue = [...name].reduce((n, c) => n + c.codePointAt(0)!, 0) % faces.length;
    const leaving = here[i + COMMENTS.shown] ?? 0;
    const top = y;
    const tall = commentHeight(g.text) * height;
    y += (tall + COMMENTS.gap * height) * (1 - leaving);
    if (age < 0 || leaving === 1) return null;
    const lines = wrap(g.text, COMMENTS.letters);
    const face = 0.046 * height;
    const pad = 0.013 * height;
    const longest = lines.reduce((a, b) => (b.length > a.length ? b : a), '');
    const size = fit(longest, 0.0225 * height, wide - face - pad * 4);
    return (
      <div
        key={i}
        style={{
          position: 'absolute',
          top,
          width: wide,
          height: tall,
          boxSizing: 'border-box',
          padding: `0 ${pad}px`,
          display: 'flex',
          alignItems: 'center',
          gap: pad,
          borderRadius: 0.018 * height,
          background: INK + 'e8',
          boxShadow: `0 ${0.004 * height}px ${0.012 * height}px rgba(0,0,0,0.45)`,
          fontFamily: FONT,
          fontWeight: WEIGHT,
          color: WHITE,
          opacity: here[i] * (1 - leaving),
          transform: `translateY(${(1 - here[i]) * 0.03 * height}px) scale(${0.92 + 0.08 * here[i]})`,
        }}
      >
        <div
          style={{
            width: face,
            height: face,
            flex: 'none',
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            background: faces[hue],
            color: INK,
            fontSize: face * 0.52,
          }}
        >
          {[...name][0].toUpperCase()}
        </div>
        <div style={{ lineHeight: 0.026 * height + 'px', whiteSpace: 'nowrap', overflow: 'hidden' }}>
          <div
            style={{
              color: '#b9bccb',
              fontSize: fit('@' + name, 0.0165 * height, wide - face - pad * 4),
              lineHeight: 0.021 * height + 'px',
            }}
          >
            {'@' + name}
          </div>
          {lines.map((l, k) => (
            <div key={k} style={{ fontSize: size }}>
              {l}
            </div>
          ))}
        </div>
      </div>
    );
  });
}
