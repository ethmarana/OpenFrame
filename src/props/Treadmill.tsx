import { Block as B } from '../Blocks';
import { STEP_FRAMES, STRIDE } from '../animation/treadmill';
export function Treadmill({ frame }: { frame: number }) {
  const pitch = STRIDE / 2;
  return (
    <>
      <B at={[0, 0.09, 0]} size={[1.84, 0.18, 3.22]} radius={0.045} color="#222533" />
      {Array.from({ length: 11 }, (_, i) => (
        <B
          key={i}
          at={[0, 0.185, 1.54 - pitch * i - (((frame * STRIDE) / STEP_FRAMES) % pitch)]}
          size={[1.55, 0.01, 0.015]}
          color="#515569"
        />
      ))}
      {[-1, 1].map((s) => (
        <group key={s}>
          <B at={[0.844 * s, 0.192, 0]} size={[0.103, 0.064, 3.13]} color="#babccb" />
          <B at={[0.844 * s, 1.04, 1.06]} size={[0.107, 1.8, 0.125]} color="#dddde1" />
        </group>
      ))}
      <B at={[0, 1.939, 1.06]} size={[1.84, 0.394, 0.222]} radius={0.045} color="#252832" />
      <B at={[0, 1.939, 1.175]} size={[1.14, 0.253, 0.025]} color="#09191c" />
      {[-1, 1].map((s) => (
        <B
          key={s}
          at={[s * 0.74, 1.94, 1.18]}
          size={[0.13, 0.115, 0.034]}
          color={s > 0 ? '#2deb78' : '#ff4e30'}
          radius={0.016}
        />
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh
          key={i}
          position={[(i - 4) * 0.118, 1.868 + 0.06 * ((frame / STEP_FRAMES + i / 9) % 1), 1.193]}
        >
          <boxGeometry args={[0.078, 0.057 + 0.117 * ((frame / STEP_FRAMES + i / 9) % 1), 0.01]} />
          <meshBasicMaterial color="#50ff82" />
        </mesh>
      ))}
    </>
  );
}
