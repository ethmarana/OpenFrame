import { useMemo } from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { captionGroups, type Word } from './captions';

export function WordCaptions({
  words,
  line,
  single,
  bubble = false,
  close = false,
}: {
  bubble?: boolean;
  close?: boolean;
  words: Word[];
  line: number;
  single: boolean;
}) {
  const { fps, width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  const t = frame / fps;
  const groups = useMemo(() => captionGroups(words, single), [words, single]);
  const active = groups.find((c) => c.line === line && c.start <= t && t < c.end);
  const fontSize = useMemo(() => {
    if (!active) return 0;
    const size = height * (bubble ? 0.056 : 0.032);
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return size;
    ctx.font = '900 ' + size + 'px Arial, sans-serif';
    const text = active.group
      .map((w) => w.w)
      .join(' ')
      .toUpperCase();
    return Math.min(size, (size * width * 0.68) / ctx.measureText(text).width);
  }, [active, width, height, bubble]);
  if (!active) return null;
  const pop = interpolate(frame - active.start * fps, [0, 3, 5], [0.85, 1.06, 1], {
    extrapolateRight: 'clamp',
  });
  if (bubble) {
    const label = active.group[0].w.toLowerCase();
    return (
      <svg width={width} height={height} style={{ position: 'absolute', pointerEvents: 'none' }}>
        <g
          transform={
            'translate(' + width / 2 + ' ' + height * (close ? 0.69 : 0.61) + ') scale(' + pop + ')'
          }
          textAnchor="middle"
          fontFamily="Arial Rounded MT Bold,Arial,sans-serif"
          fontSize={fontSize}
          fontWeight={900}
          strokeLinejoin="round"
        >
          <text y={fontSize * 0.34} stroke="black" strokeWidth={fontSize * 0.35}>
            {label}
          </text>
          <text y={fontSize * 0.29} stroke="white" fill="white" strokeWidth={fontSize * 0.073}>
            {label}
          </text>
        </g>
      </svg>
    );
  }
  return (
    <div
      style={{
        position: 'absolute',
        top: '71.5%',
        left: '50%',
        transform: 'translate(-50%,-50%) scale(' + pop + ')',
        fontFamily: 'Arial, sans-serif',
        fontWeight: 900,
        fontSize,
        lineHeight: 1.1,
        whiteSpace: 'pre',
        WebkitTextStroke: '0.14em #10101c',
        paintOrder: 'stroke fill',
        textShadow: '0.09em 0.09em 0 #10101c',
      }}
    >
      {active.group.map(({ w, s, e }, i) => (
        <span key={i} style={{ color: s <= t && t < e ? '#ffd21f' : '#fff' }}>
          {(i ? ' ' : '') + w.toUpperCase()}
        </span>
      ))}
    </div>
  );
}
