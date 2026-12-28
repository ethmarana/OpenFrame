import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import type { Snapshot } from '../scene/evaluate';

export function CameraRig({ position, target, fov }: Snapshot['camera']) {
  const camera = useThree((state) => state.camera);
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
