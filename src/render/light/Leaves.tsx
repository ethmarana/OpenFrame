import { useLayoutEffect, useRef } from 'react';
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { rnd, seq } from '../../scenes/shared';

const BOUGHS = 46;
const COUNT = BOUGHS * 44;
// Foliage between the sun and the set. Only its shadow is ever seen, which
// dapples the ground and walls but leaves the middle of the stage clear.
export function Leaves({ from }: { from: [number, number, number] }) {
  const mesh = useRef<InstancedMesh>(null);
  const [x, y, z] = from;
  useLayoutEffect(() => {
    const way = new Vector3(x, y, z).normalize();
    const right = new Vector3(0, 1, 0).cross(way).normalize();
    const up = way.clone().cross(right);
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
      const size = 0.06 + 0.1 * rnd(i + 5000);
      const at = way.clone().multiplyScalar(17).addScaledVector(right, a).addScaledVector(up, b);
      turn.setFromAxisAngle(way, rnd(i + 70) * 6);
      mesh.current!.setMatrixAt(i, m.compose(at, turn, new Vector3(size * 1.7, size, size)));
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
  }, [x, y, z]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, COUNT]} castShadow frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} />
      <meshBasicMaterial colorWrite={false} depthWrite={false} />
    </instancedMesh>
  );
}
