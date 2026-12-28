import { Matrix4, Vector3 } from 'three';
import type { Snapshot } from '../../scene/evaluate.ts';
import { headOf } from '../camera.ts';
import { headingOf, keyHeading, towardLamps } from './direction.ts';
import type { Setup } from './moods.ts';
import { nearest, type Practical } from './practicals.ts';

const up = new Vector3(0, 1, 0);

// What the picture is about: faces, or the thing an insert shows.
export function pointsOf({ beat, camera, subjects, actors }: Snapshot) {
  const eye = new Vector3(...camera.position);
  const look = new Vector3(...camera.target).sub(eye).normalize();
  const people = subjects.filter((s) => actors.some((a) => a.id === s.id));
  const points =
    beat.shot.camera.type === 'insert'
      ? []
      : people
          .map((s) => ({ at: new Vector3(...headOf(s).center), scale: s.scale }))
          // Not whoever the camera looks through.
          .filter(({ at, scale }) => at.clone().sub(eye).dot(look) > 0.5 * Math.min(1, scale))
          .map(({ at }) => at);
  if (!points.length) points.push(new Vector3(...camera.target));
  const middle = points.reduce((v, p) => v.add(p), new Vector3()).multiplyScalar(1 / points.length);
  return { points, middle, eye, look };
}

// The camera's own axes, level with the ground. Leaning on the camera's top
// edge as well keeps them steady even when it looks straight down.
export function levelAxes({ camera }: Snapshot) {
  const turn = new Matrix4().lookAt(new Vector3(...camera.position), new Vector3(...camera.target), up);
  const [, top, back] = [0, 1, 2].map((i) => new Vector3().setFromMatrixColumn(turn, i));
  back.addScaledVector(top, -Math.sign(back.y)).setY(0).normalize();
  return { back, side: up.clone().cross(back) };
}

// Direction toward the key light. Given the first frame of a shot, it holds for
// the whole shot, so shadows never sweep the ground while the camera moves.
export function aimKey(first: Snapshot, setup: Setup, sources: readonly Practical[]) {
  const { x, y, z } = pointsOf(first).middle;
  const { back } = levelAxes(first);
  const [fx, fy, fz] = setup.key.lamps ? towardLamps(nearest(sources, [x, y, z]), [x, y, z], setup.key.from) : setup.key.from;
  const heading = (keyHeading(headingOf(fx, fz), headingOf(back.x, back.z)) * Math.PI) / 180;
  const ground = Math.hypot(fx, fz);
  return new Vector3(Math.sin(heading) * ground, fy, Math.cos(heading) * ground).normalize();
}
