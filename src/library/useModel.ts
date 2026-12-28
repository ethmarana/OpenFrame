import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import { Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Loads a GLB or GLTF once and gives each user of it a copy. It suspends until
// the file is ready; ThreeCanvas holds the frame back while anything suspends.
export function useModel(url: string): Object3D {
  const { scene } = useLoader(GLTFLoader, url);
  return useMemo(() => {
    const copy = clone(scene);
    copy.updateMatrixWorld(true);
    copy.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      // Moved limbs leave the bounds the file was saved with.
      o.frustumCulled = false;
    });
    return copy;
  }, [scene]);
}
