import { AbsoluteFill } from 'remotion';
import type { Snapshot } from '../scene/evaluate';

// Lights and post-processing that live inside the canvas.
export function Light(_: { snapshot: Snapshot; frame: number }) {
  return null;
}

const tint = { natural: null, warm: '#ffd9a8', cool: '#b4cdff', dim: '#6f749c' };
// Color applied over the finished picture, below captions and labels.
export function Grade({ snapshot }: { snapshot: Snapshot }) {
  const { flash, beat } = snapshot;
  const shade = beat.shot.mood ? null : tint[beat.shot.lighting];
  return (
    <>
      {shade && <AbsoluteFill style={{ backgroundColor: shade, mixBlendMode: 'multiply' }} />}
      {flash > 0 && <AbsoluteFill style={{ backgroundColor: 'white', opacity: 0.85 * flash }} />}
    </>
  );
}
