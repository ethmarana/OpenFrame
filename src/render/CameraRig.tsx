import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Fog, PerspectiveCamera } from 'three';
import type { Snapshot } from '../scene/evaluate';

const haze = new WeakMap<Fog, [number, number]>();
export function CameraRig({ position, target, extra, fov }: Snapshot['camera']) {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  // Each set tunes its fog for one character. Move it back with the camera so
  // wider groups stay as clear. Runs every frame because sets change at cuts.
  useLayoutEffect(() => {
    if (!(scene.fog instanceof Fog)) return;
    const [near, far] = haze.get(scene.fog) ?? [scene.fog.near, scene.fog.far];
    haze.set(scene.fog, [near, far]);
    scene.fog.near = near + extra;
    scene.fog.far = far + extra;
  });
  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.lookAt(...target);
    if (camera instanceof PerspectiveCamera && camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }, [camera, fov, ...position, ...target]);
  return null;
}
