import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { fit } from '../render/captions/Ink';
import { FONT, WEIGHT } from '../render/captions/font';
import type { Box } from '../render/captions/place';
import type { CaptionGroup } from './captions';

// The bubble style: one large lowercase word swollen by its own white outline.
export function WordCaptions({ active, box }: { active: CaptionGroup; box: Box }) {
  const { fps, width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  const label = active.group[0].w.toLowerCase();
  const fontSize = fit(label, height * 0.056, width * 0.68);
  const pop = interpolate(frame - active.start * fps, [0, 3, 5], [0.85, 1.06, 1], {
    extrapolateRight: 'clamp',
  });
  const y = height * ((box.top + box.bottom) / 2);
  return (
    <svg width={width} height={height} style={{ position: 'absolute', pointerEvents: 'none' }}>
      <g
        transform={'translate(' + width / 2 + ' ' + y + ') scale(' + pop + ')'}
        textAnchor="middle"
        fontFamily={FONT}
        fontSize={fontSize}
        fontWeight={WEIGHT}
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
