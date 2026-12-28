import { useEffect, useMemo, type ReactNode } from 'react';
import { CatmullRomCurve3, Vector2, Vector3 } from 'three';
import { Block as B } from '../Blocks';
import { fabric, outline, shade } from './cloth';
import { DinoHat } from './Dino';
import { arch } from './hair';
import { sides } from './shared';
import type { Look } from './look';

type Vec = [number, number, number];
const Shape = ({ points, depth, at, turn, color }: { points: [number, number][]; depth: number; at: Vec; turn?: Vec; color: string }) => {
  const shape = useMemo(() => outline(points), [points]);
  return (
    <mesh castShadow receiveShadow position={at} rotation={turn}>
      <extrudeGeometry args={[shape, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }]} />
      <meshStandardMaterial color={color} roughness={0.55} />
    </mesh>
  );
};
const Lathe = ({ points, color, map, children, ...rest }: { points: [number, number][]; color: string; map?: ReturnType<typeof fabric>; position?: Vec; scale?: Vec | number; rotation?: Vec; children?: ReactNode }) => {
  const curve = useMemo(() => points.map(([x, y]) => new Vector2(x, y)), [points]);
  return (
    <group {...rest}>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[curve, 48]} />
        <meshStandardMaterial color={map ? '#ffffff' : color} map={map} roughness={0.85} side={2} />
      </mesh>
      {children}
    </group>
  );
};
// Lower and wider than a sphere, like stretched cloth.
const domed = (r: number, h: number, power = 0.55): [number, number][] =>
  Array.from({ length: 13 }, (_, i) => {
    const t = (i / 12) * (Math.PI / 2);
    return [Math.max(0.0001, r * Math.pow(Math.cos(t), power)), h * Math.pow(Math.sin(t), 0.9)];
  });
const starPoints: [number, number][] = Array.from({ length: 10 }, (_, i) => {
  const a = (i * Math.PI) / 5 + Math.PI / 2,
    r = i % 2 ? 0.045 : 0.1;
  return [Math.cos(a) * r, Math.sin(a) * r];
});
const curves = {
  cap: domed(0.7, 0.36),
  beanie: domed(0.705, 0.44, 0.62),
  police: [[0.67, 0], [0.67, 0.16], [0.86, 0.3], [0.87, 0.345], [0.82, 0.38], [0.5, 0.43], [0.0001, 0.44]] as [number, number][],
  sunhat: [[1.12, -0.04], [1.1, 0], [0.92, 0.035], [0.72, 0.03], [0.7, 0.18], [0.64, 0.3], [0.5, 0.35], [0.0001, 0.37]] as [number, number][],
};
const band = new CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => new Vector3(...arch(i / 24, 0.12, 0.02 + 0.115 * Math.min(1, 6 * Math.min(i, 24 - i) / 24)))));
const loop: [number, number][] = [[0, 0.03], [0.1, 0.13], [0.24, 0.16], [0.3, 0.08], [0.3, -0.08], [0.24, -0.16], [0.1, -0.13], [0, -0.03]];

export function Bow({ color, scale = 1 }: { color: string; scale?: number }) {
  const mirror = useMemo(() => loop.map(([x, y]) => [-x, y] as [number, number]).reverse(), []);
  return (
    <group scale={scale}>
      <Shape points={loop} depth={0.06} at={[0.03, 0, -0.03]} turn={[0, -0.25, 0]} color={color} />
      <Shape points={mirror} depth={0.06} at={[-0.03, 0, -0.03]} turn={[0, 0.25, 0]} color={color} />
      <B at={[0, 0, 0.02]} size={[0.12, 0.14, 0.12]} radius={0.035} color={shade(color, 0.72)} />
    </group>
  );
}

export function Headwear({ hat }: { hat: NonNullable<Look['headwear']> }) {
  const { kind, color, trim } = hat;
  const knit = useMemo(() => (kind === 'beanie' ? fabric(color, 'knit', trim) : null), [kind, color, trim]);
  useEffect(() => () => knit?.dispose(), [knit]);
  if (kind === 'dino') return <DinoHat />;
  if (kind === 'cap')
    return (
      <Lathe points={curves.cap} color={color} position={[0, 0.29, -0.01]} rotation={[-0.06, 0, 0]}>
        <mesh castShadow position={[0, 0.03, 0.52]} rotation={[0.16, 0, 0]} scale={[0.57, 0.035, 0.52]}>
          <sphereGeometry args={[1, 32, 12]} />
          <meshStandardMaterial color={trim} roughness={0.85} />
        </mesh>
        <mesh castShadow position={[0, 0.365, 0]}>
          <sphereGeometry args={[0.05, 12, 8]} />
          <meshStandardMaterial color={trim} />
        </mesh>
        <mesh position={[0, 0.035, 0]}>
          <cylinderGeometry args={[0.706, 0.706, 0.05, 48, 1, true]} />
          <meshStandardMaterial color={shade(color, 0.7)} roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.17, 0.655]} rotation={[-0.3, 0, 0]} scale={[0.15, 0.115, 0.03]}>
          <sphereGeometry args={[1, 24, 12]} />
          <meshStandardMaterial color={trim} roughness={0.8} />
        </mesh>
      </Lathe>
    );
  if (kind === 'beanie')
    return (
      <Lathe points={curves.beanie} color={color} map={knit!} position={[0, 0.25, -0.02]}>
        <mesh castShadow receiveShadow position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.735, 0.725, 0.2, 48]} />
          <meshStandardMaterial color={shade(color, 0.82)} roughness={0.95} />
        </mesh>
        {Array.from({ length: 40 }, (_, i) => {
          const a = (i / 40) * Math.PI * 2;
          return <B key={i} at={[Math.sin(a) * 0.73, 0.03, Math.cos(a) * 0.73]} turn={[0, a, 0]} size={[0.06, 0.2, 0.04]} color={color} />;
        })}
        <mesh castShadow position={[0, 0.5, 0]}>
          <icosahedronGeometry args={[0.14, 2]} />
          <meshStandardMaterial color={trim} roughness={1} flatShading />
        </mesh>
      </Lathe>
    );
  if (kind === 'police')
    return (
      <Lathe points={curves.police} color={color} position={[0, 0.3, -0.02]} rotation={[-0.09, 0, 0]}>
        <mesh position={[0, 0.075, 0]}>
          <cylinderGeometry args={[0.682, 0.682, 0.12, 48, 1, true]} />
          <meshStandardMaterial color={shade(color, 0.45)} roughness={0.4} />
        </mesh>
        <mesh castShadow position={[0, 0.0, 0.53]} rotation={[0.32, 0, 0]} scale={[0.56, 0.03, 0.34]}>
          <sphereGeometry args={[1, 32, 12]} />
          <meshStandardMaterial color="#1b1c22" roughness={0.22} />
        </mesh>
        <Shape points={starPoints} depth={0.03} at={[0, 0.2, 0.735]} turn={[0.45, 0, 0]} color={trim} />
      </Lathe>
    );
  if (kind === 'sunhat')
    return (
      <Lathe points={curves.sunhat} color={color} position={[0, 0.3, 0]} rotation={[-0.1, 0, 0]}>
        <mesh position={[0, 0.11, 0]}>
          <cylinderGeometry args={[0.7, 0.715, 0.12, 48, 1, true]} />
          <meshStandardMaterial color={trim} roughness={0.8} />
        </mesh>
      </Lathe>
    );
  if (kind === 'headphones')
    return (
      <>
        <mesh castShadow position={[0, -0.02, -0.03]}>
          <torusGeometry args={[0.76, 0.045, 12, 40, Math.PI]} />
          <meshStandardMaterial color={color} roughness={0.35} />
        </mesh>
        {sides.map((d) => (
          <group key={d} position={[d * 0.74, -0.04, -0.03]} rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.2, 0.2, 0.17, 32]} />
              <meshStandardMaterial color={color} roughness={0.35} />
            </mesh>
            <mesh position={[0, -d * 0.09, 0]}>
              <cylinderGeometry args={[0.135, 0.135, 0.02, 32]} />
              <meshStandardMaterial color={trim} roughness={0.5} />
            </mesh>
          </group>
        ))}
      </>
    );
  if (kind === 'headband')
    return (
      <mesh castShadow>
        <tubeGeometry args={[band, 40, 0.05, 8]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
    );
  return (
    <group position={[0.38, 0.62, 0.28]} rotation={[-0.5, 0.35, -0.35]}>
      <Bow color={color} />
    </group>
  );
}
