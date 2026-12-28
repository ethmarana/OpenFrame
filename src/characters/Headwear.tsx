import { useEffect, useMemo, type ReactNode } from 'react';
import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector2, Vector3 } from 'three';
import { Block as B } from '../Blocks';
import { extrusion, fabric, outline, shade } from './cloth';
import { DinoHat } from './Dino';
import { arch } from './hair';
import { sides } from './shared';
import type { Look } from './look';

type Vec = [number, number, number];
const Shape = ({ points, depth, at, turn, color }: { points: [number, number][]; depth: number; at: Vec; turn?: Vec; color: string }) => {
  const shape = useMemo(() => outline(points), [points]);
  return (
    <mesh castShadow receiveShadow position={at} rotation={turn}>
      <extrudeGeometry args={[shape, extrusion(depth, 0.012)]} />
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
  cap: domed(0.705, 0.43, 0.5),
  beanie: domed(0.715, 0.53, 0.62),
  police: [[0.67, 0], [0.67, 0.16], [0.86, 0.3], [0.87, 0.345], [0.82, 0.38], [0.5, 0.43], [0.0001, 0.44]] as [number, number][],
  sunhat: [[1.12, -0.04], [1.1, 0], [0.92, 0.035], [0.74, 0.03], [0.72, 0.2], [0.67, 0.34], [0.52, 0.4], [0.0001, 0.42]] as [number, number][],
};
const shell = domed(0.71, 0.47, 0.56);
// The raised ribs that run from front to back over a hard hat.
const rib = new CatmullRomCurve3([...shell.map(([x, y]) => new Vector3(0, y, x)), ...shell.slice(0, -1).reverse().map(([x, y]) => new Vector3(0, y, -x))]);
const rim: [number, number][] = [[0.69, 0.05], [0.71, 0.03], [0.79, 0.012], [0.8, -0.006], [0.79, -0.022], [0.69, -0.012]];
const band = new CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => new Vector3(...arch(i / 24, 0.12, 0.02 + 0.115 * Math.min(1, 6 * Math.min(i, 24 - i) / 24)))));
const seam = new CatmullRomCurve3(curves.cap.map(([x, y]) => new Vector3(0, y + 0.002, x + 0.002)));
const seams = [0.52, 1.57, 2.62, 3.67, 4.71, 5.76];
// A curved peak: it follows the forehead, reaches forward and bends down at the sides.
function visorMesh() {
  const across = 24,
    out = 6;
  const p: number[] = [],
    index: number[] = [];
  for (const under of [0, 1])
    for (let j = 0; j <= out; j++)
      for (let i = 0; i <= across; i++) {
        const a = -1.12 + (2.24 * i) / across,
          u = j / out;
        const reach = 0.69 + 0.56 * u * Math.pow(Math.max(0, Math.cos(a * 1.38)), 0.55);
        p.push(Math.sin(a) * reach * 0.98, 0.035 - 0.1 * u - 0.13 * a * a * u - under * 0.035 * (1 - u * u), Math.cos(a) * reach);
      }
  for (const under of [0, 1])
    for (let j = 0; j < out; j++)
      for (let i = 0; i < across; i++) {
        const a = (under * (out + 1) + j) * (across + 1) + i,
          b = a + across + 1;
        index.push(...(under ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]));
      }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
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
  const visor = useMemo(() => (kind === 'cap' ? visorMesh() : null), [kind]);
  useEffect(() => () => knit?.dispose(), [knit]);
  useEffect(() => () => visor?.dispose(), [visor]);
  if (kind === 'dino') return <DinoHat />;
  if (kind === 'cap')
    return (
      <Lathe points={curves.cap} color={color} position={[0, 0.27, -0.01]} rotation={[-0.05, 0, 0]}>
        <mesh castShadow receiveShadow geometry={visor!}>
          <meshStandardMaterial color={trim} roughness={0.8} side={2} />
        </mesh>
        {/* Panel seams from the button to the edge. */}
        {seams.map((a) => (
          <mesh key={a} rotation={[0, a, 0]}>
            <tubeGeometry args={[seam, 16, 0.009, 5]} />
            <meshStandardMaterial color={shade(color, 0.6)} roughness={0.9} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 0.435, 0]} scale={[1, 0.6, 1]}>
          <sphereGeometry args={[0.06, 16, 10]} />
          <meshStandardMaterial color={trim} />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.709, 0.709, 0.055, 48, 1, true]} />
          <meshStandardMaterial color={shade(color, 0.7)} roughness={0.9} />
        </mesh>
        <Shape points={starPoints} depth={0.02} at={[0, 0.2, 0.675]} turn={[-0.22, 0, 0]} color={trim} />
      </Lathe>
    );
  if (kind === 'beanie')
    return (
      <Lathe points={curves.beanie} color={color} map={knit!} position={[0, 0.2, -0.02]}>
        <mesh castShadow receiveShadow position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.75, 0.735, 0.2, 48]} />
          <meshStandardMaterial color={shade(color, 0.82)} roughness={0.95} />
        </mesh>
        {Array.from({ length: 40 }, (_, i) => {
          const a = (i / 40) * Math.PI * 2;
          return <B key={i} at={[Math.sin(a) * 0.742, 0.03, Math.cos(a) * 0.742]} turn={[0, a, 0]} size={[0.06, 0.2, 0.04]} color={color} />;
        })}
        <mesh castShadow position={[0, 0.6, 0]}>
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
  if (kind === 'hardhat')
    return (
      <Lathe points={shell} color={color} position={[0, 0.29, -0.01]} rotation={[-0.07, 0, 0]}>
        <Lathe points={rim} color={color} />
        {/* The peak is a flat shell that reaches forward from the rim. */}
        <mesh castShadow receiveShadow position={[0, 0.0, 0.42]} rotation={[0.1, 0, 0]} scale={[0.66, 0.035, 0.6]}>
          <sphereGeometry args={[1, 40, 12]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
        {[-0.17, 0, 0.17].map((x) => (
          <mesh key={x} castShadow position={[x, x ? -0.012 : 0.004, 0]} scale={[1, 1, x ? 0.97 : 1]}>
            <tubeGeometry args={[rib, 48, x ? 0.032 : 0.05, 8]} />
            <meshStandardMaterial color={color} roughness={0.4} />
          </mesh>
        ))}
        <B at={[0, 0.17, 0.735]} turn={[-0.2, 0, 0]} size={[0.24, 0.15, 0.03]} radius={0.012} color={trim} />
      </Lathe>
    );
  if (kind === 'sunhat')
    return (
      <Lathe points={curves.sunhat} color={color} position={[0, 0.3, 0]} rotation={[-0.1, 0, 0]}>
        <mesh position={[0, 0.11, 0]}>
          <cylinderGeometry args={[0.733, 0.75, 0.12, 48, 1, true]} />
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
