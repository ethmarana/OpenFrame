import { useLayoutEffect, useRef } from 'react';
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { rnd, seq } from '../../scenes/shared';

const BOUGHS = 46;
const COUNT = BOUGHS * 44;
// Foliage between the sun and the set. Only its shadow is ever seen, which
// dapples the ground and walls but leaves the middle of the stage clear.
// Built facing +z; the parent turns it to face the key light.
export function Leaves() {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const way = new Vector3(0, 0, 1);
    const m = new Matrix4(),
      turn = new Quaternion();
    seq(COUNT).forEach((i) => {
      // Clumps on boughs, not an even scatter. Low values of b fall on the
      // ground in front of the stage, where dapples show best.
      const bough = i % BOUGHS;
      const spread = 1.5 * Math.sqrt(rnd(i + 2000)),
        around = 6.283 * rnd(i);
      let a = (rnd(bough + 900) - 0.5) * 22 + Math.cos(around) * spread;
      const b = -4 + 15 * rnd(bough + 400) ** 1.5 + Math.sin(around) * spread * 0.8;
      if (Math.abs(a) < 2.6 && b > -0.9 && b < 4.2) a = 99;
      // Few of them up on the walls, where a full canopy reads as spots.
      if (b > 2.2 && rnd(i + 3000) < 0.65) a = 99;
      const size = 0.06 + 0.1 * rnd(i + 5000);
      const at = new Vector3(a, b, 17);
      turn.setFromAxisAngle(way, rnd(i + 70) * 6);
      mesh.current!.setMatrixAt(i, m.compose(at, turn, new Vector3(size * 1.7, size, size)));
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, COUNT]} castShadow frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} />
      <meshBasicMaterial colorWrite={false} depthWrite={false} />
    </instancedMesh>
  );
}
