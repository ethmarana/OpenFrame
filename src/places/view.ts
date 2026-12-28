import type { CompiledScene } from '../scene/compile.ts';
import { evaluate } from '../scene/evaluate.ts';
import type { ShotView } from './Place.tsx';

// Where the camera goes during a shot and how tall its tallest character gets.
export function viewOf(story: CompiledScene, line: number): ShotView {
  const { shots } = story.project,
    start = shots.slice(0, line).reduce((n, s) => n + s.frames, 0),
    last = shots[line].frames - 1;
  const moments = [0, 0.25, 0.5, 0.75, 1].map((u) => evaluate(story, start + Math.round(u * last)));
  return {
    eyes: moments.map((m) => m.camera.position),
    tallest: Math.max(1, ...moments.flatMap((m) => m.actors.map((a) => a.scale))),
  };
}
