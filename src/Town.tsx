import { ScenicSet } from './Locations';
import { memo } from 'react';
import { Block as B } from './Blocks';
import type { Episode } from './timeline';

function House({
  x,
  z,
  h,
  paint,
  roof,
}: {
  x: number;
  z: number;
  h: number;
  paint: string;
  roof: string;
}) {
  return (
    <group position={[x, 0, z]}>
      <B at={[0, h / 2, 0]} size={[3.3, h, 2.4]} color={paint} />
      <B at={[0, h, 0]} size={[3.55, 0.22, 2.65]} color={roof} />
      <B at={[0, h - 0.19, 0]} size={[3.42, 0.17, 2.52]} color="#ffeacc" />
      <B at={[-0.77, h + 0.36, -0.6]} size={[0.42, 0.56, 0.49]} color={paint} />
      <B at={[0, 0.85, 1.24]} size={[2.48, 1.7, 0.1]} color="#224766" />
      <B at={[0, 0.85, 1.32]} size={[0.1, 1.7, 0.05]} color="#ffdfa8" />
      {[-0.84, 0, 0.84].map((i) => (
        <group key={i} position={[i, h - 1.19, 1.24]}>
          <B at={[0, 0, 0]} size={[0.65, 1.1, 0.13]} color="#ffebbe" />
          <B at={[0, 0, 0.08]} size={[0.51, 0.95, 0.08]} color="#42769b" />
          <B at={[0, 0.1, 0.15]} size={[0.57, 0.068, 0.07]} color="#fff6de" />
          <B at={[0, -0.54, 0.09]} size={[0.77, 0.09, 0.22]} color="#fff0c5" />
        </group>
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <B
          key={i}
          at={[(i - 4) * 0.34, 1.91, 1.49]}
          size={[0.34, 0.18, 0.77]}
          color={i % 2 ? '#fff5d3' : roof}
          turn={[0.32, 0, 0]}
        />
      ))}
    </group>
  );
}

function Tree({ x, z, h }: { x: number; z: number; h: number }) {
  return (
    <group position={[x, 0, z]}>
      <B at={[0, 0.8, 0]} size={[0.22, 1.6, 0.22]} color="#7b4933" />
      <B at={[0, 1.55, 0]} size={[1.39, 0.85, 1.29]} color="#159469" radius={0.13} />
      <B at={[-0.16, 2, 0.04]} size={[1.26, h, 1.12]} color="#55bd63" radius={0.12} />
      <B at={[-0.2, 2 + h / 2, 0]} size={[0.84, 0.59, 0.87]} color="#99d84b" radius={0.11} />
    </group>
  );
}

export const Town = memo(function Town({ scene }: { scene: Episode['scene'] }) {
  if (scene !== 'sunset' && scene !== 'square') return <ScenicSet scene={scene} />;
  const dusk = scene === 'sunset';
  const sky = dusk ? '#ffaf83' : '#77d9fc';
  return (
    <>
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[dusk ? '#ffc2a1' : '#c7f3ff', 7.6, 23]} />
      <hemisphereLight args={[dusk ? '#ffdefa' : '#fffaff', '#ffd5b8', 1.85]} />
      <directionalLight position={[-4, 7, 4]} intensity={2.35} color={dusk ? '#ffca88' : '#fff5df'} />
      <B at={[0, -0.11, -4]} size={[45, 0.18, 39]} color="#91ce5c" />
      <B at={[0, -0.06, -4]} size={[4.3, 0.12, 39]} color="#ffda9f" />
      {[-1, 1].map((s) => (
        <group key={s}>
          <B at={[s * 2.12, 0.05, -4]} size={[0.22, 0.14, 39]} color="#fff1ce" />
          <B at={[s * 1.93, 0.003, -4]} size={[0.13, 0.005, 39]} color="#eaad79" />
        </group>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <B key={i} at={[0, 0.001, 4 - i * 1.15]} size={[4, 0.002, 0.02]} color="#e4b482" />
      ))}
      <House x={-3.05} z={-6.6} h={4.65} paint="#ff945c" roof="#de4741" />
      <House x={3.29} z={-6.2} h={5.1} paint="#ffce54" roof="#149495" />
      <House x={0.22} z={-10.2} h={3.9} paint="#83cccb" roof="#e86359" />
      <Tree x={-2.55} z={-2.1} h={1.2} />
      <Tree x={2.52} z={-3.24} h={1.53} />
      <Tree x={1.37} z={-6.13} h={0.8} />
      <Tree x={-1.52} z={-7.2} h={0.87} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 2.55, 0, -1]}>
          <B at={[0, 0.27, 0]} size={[0.77, 0.55, 8]} color="#46b267" radius={0.09} />
          {Array.from({ length: 10 }, (_, i) => (
            <B
              key={i}
              at={[-s * 0.21, 0.55, i * 0.68 - 3.52]}
              size={[0.17, 0.19, 0.19]}
              color={i % 2 ? '#ffef71' : '#ff8f8b'}
            />
          ))}
        </group>
      ))}
      {[-3.2, 1.88].map((x, i) => (
        <group key={x} position={[x, 5.76 + i, -11]}>
          <B at={[0, 0, 0]} size={[3.33, 0.56, 0.8]} color="#fffdf6" radius={0.23} />
          <B at={[0.26, 0.4, -0.12]} size={[1.69, 0.63, 0.8]} color="#fffdf6" radius={0.23} />
        </group>
      ))}
    </>
  );
});
