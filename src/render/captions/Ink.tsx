import { INK, WHITE } from './tones';
import { FONT, WEIGHT } from './font';

let context: CanvasRenderingContext2D | null | undefined;
export function measure(text: string, size: number) {
  context ??= document.createElement('canvas').getContext('2d');
  if (!context) return text.length * size * 0.65;
  context.font = WEIGHT + ' ' + size + 'px ' + FONT;
  return context.measureText(text).width;
}
export const fit = (text: string, size: number, width: number) =>
  Math.min(size, (size * width) / Math.max(1, measure(text, size)));

export type Run = { text: string; color?: string };
// Outlined display lettering: the one text style behind captions and graphics.
// SVG gives round outline corners, which stroked HTML text does not.
export function Ink({
  runs,
  size,
  width = Infinity,
  outline = 0.2,
  rim,
}: {
  runs: Run[];
  size: number; // pixels
  width?: number; // shrink to fit
  outline?: number; // whole stroke, in letter heights
  rim?: string; // a second outline outside the dark one
}) {
  const text = runs.map((r) => r.text).join(' ');
  const s = fit(text, size, width);
  const wide = measure(text, s);
  const base = {
    x: wide / 2,
    textAnchor: 'middle' as const,
    fontFamily: FONT,
    fontWeight: WEIGHT,
    fontSize: s,
    strokeLinejoin: 'round' as const,
    style: { whiteSpace: 'pre' as const },
  };
  const y = s * 0.9;
  return (
    <svg width={wide} height={s * 1.1} style={{ display: 'block', overflow: 'visible', flex: 'none' }}>
      {rim && (
        <text {...base} y={y} fill={rim} stroke={rim} strokeWidth={s * (outline + 0.16)}>
          {text}
        </text>
      )}
      {/* The drop below the letters keeps them solid on white; the blur, on busy pictures. */}
      <g style={{ filter: `drop-shadow(0 ${s * 0.05}px ${s * 0.09}px rgba(0,0,0,0.6))` }}>
        <text {...base} y={y + s * 0.045} fill={INK} stroke={INK} strokeWidth={s * outline}>
          {text}
        </text>
        <text {...base} y={y} fill={INK} stroke={INK} strokeWidth={s * outline}>
          {text}
        </text>
      </g>
      <text {...base} y={y}>
        {runs.map((r, i) => (
          <tspan key={i} fill={r.color ?? WHITE}>
            {(i ? ' ' : '') + r.text}
          </tspan>
        ))}
      </text>
    </svg>
  );
}
