import { useEffect, useLayoutEffect, useMemo } from 'react';
import { BufferGeometry, CanvasTexture, Color, SRGBColorSpace, Texture, Vector2 } from 'three';
import { Block as B } from '../Blocks';
import { drawFace, flush } from './face';
import { beardMesh, drape, hairOf } from './hair';
import { Bow, Headwear } from './Headwear';
import { extrusion, fabric, frill, layOver, outline, overLap, shade, skirtMesh, slab, torsoTexture } from './cloth';
import { sides, type Motion } from './shared';
import type { FaceExpression, Look } from './look';

// Draws the parts of a data-driven character. TownActor poses them, so every
// built character moves exactly like the others.
type Vec = [number, number, number];
type Disposable = BufferGeometry | Texture | null;
function useParts<T extends Record<string, Disposable>>(make: () => T, deps: unknown[]) {
  const parts = useMemo(make, deps);
  useEffect(() => () => Object.values(parts).forEach((x) => x?.dispose()), [parts]);
  return parts;
}
// Limbs have the same shape on everyone, so all characters share them.
const shared = new Map<string, BufferGeometry>();
function limb(w: number, h: number, d: number, radius = 0.045) {
  const key = [w, h, d, radius].join();
  if (!shared.has(key)) shared.set(key, slab(w, h, d, radius));
  return shared.get(key)!;
}
function Limb({ size, at, scale, color, map, radius }: { size: Vec; at: Vec; scale?: Vec; color?: string; map?: Texture; radius?: number }) {
  return (
    <mesh castShadow receiveShadow position={at} scale={scale} geometry={limb(...size, radius)}>
      <meshStandardMaterial key={map ? 'cloth' : 'plain'} color={map ? '#ffffff' : color} map={map} roughness={map ? 0.92 : 0.8} />
    </mesh>
  );
}
const Plate = ({ points, depth, at, color, map, turn, metal }: { points: [number, number][]; depth: number; at: Vec; color?: string; map?: Texture; turn?: Vec; metal?: boolean }) => {
  const shape = useMemo(() => outline(points), [points]);
  return (
    <mesh castShadow receiveShadow position={at} rotation={turn}>
      <extrudeGeometry args={[shape, extrusion(depth, 0.01)]} />
      <meshStandardMaterial key={map ? 'cloth' : 'plain'} color={map ? '#ffffff' : color} map={map} roughness={metal ? 0.35 : 0.85} />
    </mesh>
  );
};
const flip = (points: [number, number][]) => points.map(([x, y]) => [-x, y] as [number, number]).reverse();
const pair = (points: [number, number][]) => ({ '1': points, '-1': flip(points) }) as Record<string, [number, number][]>;

const waist = (v: number) => 1 - 0.13 * Math.pow(Math.sin(Math.PI * Math.min(1, v / 0.92)), 1.5);
export const depthOf = (look: Look) => (look.body === 'round' ? 1.2 : 1);
export const openTop = (look: Look) => look.top.style === 'blazer' || look.top.style === 'jacket' || look.top.style === 'vest';

const shapes = {
  collar: pair([[0.02, 0.985], [0.5, 1.06], [0.56, 0.8], [0.25, 0.68]]),
  lapel: pair([[0.36, 1.0], [0.7, 0.86], [0.62, 0.62], [0.74, 0.56], [0.06, -0.1], [0.045, 0.0]]),
  tie: [[-0.09, 0.0], [0.09, 0.0], [0.15, -0.98], [0, -1.14], [-0.15, -0.98]] as [number, number][],
  knot: [[-0.13, 0.1], [0.13, 0.1], [0.085, -0.1], [-0.085, -0.1]] as [number, number][],
  star: Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 + Math.PI / 2,
      r = i % 2 ? 0.075 : 0.16;
    return [Math.cos(a) * r, Math.sin(a) * r] as [number, number];
  }),
};

export function useCloth(look: Look) {
  const { top, bottoms } = look;
  return useParts(() => {
    const vest = top.style === 'vest';
    return {
      torso: torsoTexture(look),
      top: fabric(top.color, top.pattern, top.accent),
      sleeve: vest ? fabric(top.inner, 'plain', top.accent) : fabric(top.color, top.pattern, top.accent),
      bottom: fabric(bottoms.color, bottoms.pattern, bottoms.accent),
    };
  }, [JSON.stringify([top, bottoms, look.skin])]);
}
type Cloth = ReturnType<typeof useCloth>;

// `lap` is the angle between the torso and legs folded forward, as in sitting, and
// `rise` how far the thighs then lie above the bottom of the torso. `legs` run from hip
// to ankle in the torso's space.
export function BuiltTorso({ look, cloth, stride, lap = 0, rise = 0, legs }: { look: Look; cloth: Cloth; stride: number; lap?: number; rise?: number; legs?: Vec[][] }) {
  const over90 = Math.sin(Math.min(Math.PI / 2, lap));
  const { top, bottoms, body, accessories } = look;
  const depth = depthOf(look);
  const z = depth / 2;
  const open = openTop(look);
  const width = body === 'waist' ? waist : () => 1;
  const has = (kind: string) => accessories.find((a) => a.kind === kind);
  const [apron, backpack, badge, belt, necklace, radio, scarf] = ['apron', 'backpack', 'badge', 'belt', 'necklace', 'radio', 'scarf'].map(has);
  const [coat, hivis, patches, shawl, stethoscope] = ['coat', 'hivis', 'patches', 'shawl', 'stethoscope'].map(has);
  const pendant = has('pendant');
  const parts = useParts(
    () => ({
      torso: slab(1.985, 1.997, depth, 0.05, width, 10, true),
      skirt: bottoms.style === 'skirt' ? skirtMesh(open ? 0.93 : 1.02, 0.28, bottoms.ruffles) : null,
      frill: top.style === 'sundress' ? frill(z) : null,
      frillBack: top.style === 'sundress' ? frill(-z) : null,
      shawl: shawl ? fabric(shawl.color, 'knit', shade(shawl.color, 1.2)) : null,
    }),
    [body, depth, bottoms.style, bottoms.ruffles, open, shawl?.color, top.style],
  );
  const front = useMemo(() => {
    const neck = top.style === 'jacket' ? 0.36 : top.style === 'vest' ? 0.42 : 0.4;
    const inner: [number, number][] =
      top.style === 'jacket' ? [[0.3, -0.985], [neck, 0.985]] : [[0.13, -0.985], [0.035, -0.1], [neck, 0.985]];
    const edge = Array.from({ length: 9 }, (_, i) => {
      const y = 0.985 - (1.97 * i) / 8;
      return [0.985 * width((y + 1) / 2), y] as [number, number];
    });
    return pair([...inner, ...edge]);
  }, [top.style, body]);
  const hem = (open ? -0.96 : -0.86) + (rise - 0.08) * over90;
  const deep = 1 + 0.62 * stride;
  const skirt = bottoms.ruffles ? parts.skirt : null;
  const hanging = useMemo(() => skirt && Float32Array.from(skirt.attributes.position.array), [skirt]);
  useLayoutEffect(() => {
    if (!skirt || !hanging || !legs) return;
    const [sin, cos] = [Math.sin(lap), Math.cos(lap)];
    const own = legs.map((leg) => leg.map(([x, y, z]): Vec => [x, cos * (y - hem) - sin * z, sin * (y - hem) + cos * z]));
    // On a seat the cloth lies along the thighs instead.
    layOver(skirt, hanging, deep, lap >= 1.1 ? [] : own);
    const seated = Math.min(1, Math.max(0, (lap - 0.6) / 0.5));
    if (!seated || own.some((leg) => leg.length < 3)) return;
    const mean = (n: number, i: number) => (own[0][n][i] + own[1][n][i]) / 2;
    overLap(skirt, hanging, deep, [mean(0, 1), mean(0, 2)], [mean(1, 1), mean(1, 2)], seated);
  });
  const trim = top.trim ?? shade(top.color, 0.72);
  const collared = top.style === 'shirt' || top.style === 'blazer' || (top.style === 'vest' && top.neck !== 'none');
  const over = z + (open ? 0.07 : 0.02);
  return (
    <>
      <mesh castShadow receiveShadow geometry={parts.torso}>
        <meshStandardMaterial attach="material-0" map={cloth.torso} roughness={0.92} />
        <meshStandardMaterial attach="material-1" map={cloth.top} roughness={0.92} />
      </mesh>
      {!collared && top.style !== 'sundress' && top.style !== 'hoodie' && (
        <mesh castShadow receiveShadow position={[0, 0.985, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.5, 0.055, 10, 40]} />
          <meshStandardMaterial color={open ? shade(top.inner, 0.85) : trim} roughness={0.9} />
        </mesh>
      )}
      {(top.style === 'tee' || top.style === 'shirt') && bottoms.style !== 'overalls' && (
        <B at={[0, -0.955, 0]} size={[2.0, 0.075, depth + 0.016]} radius={0.02} color={top.style === 'shirt' ? shade(top.color, 0.8) : trim} />
      )}
      {open &&
        sides.map((d) => (
          <group key={d}>
            <Plate points={front[d]} depth={0.035} at={[0, 0, z]} map={cloth.top} />
            {top.style === 'blazer' && <Plate points={shapes.lapel[d]} depth={0.02} at={[0, 0, z + 0.052]} color={trim} />}
            {top.style === 'jacket' && <B at={[d * 0.345, 0, z + 0.05]} size={[0.045, 1.94, 0.02]} color={trim} />}
            {top.style !== 'vest' && <B at={[d * 0.62, -0.42, z + 0.055]} size={[0.44, 0.09, 0.035]} radius={0.012} color={shade(top.color, 0.8)} />}
          </group>
        ))}
      {(top.style === 'blazer' || top.style === 'vest') &&
        (top.style === 'vest' ? [-0.2, -0.45, -0.7] : [-0.24, -0.56]).map((y) => (
          <mesh key={y} castShadow position={[0.12, y, z + 0.06]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.03, 16]} />
            <meshStandardMaterial color={top.accent} roughness={0.4} />
          </mesh>
        ))}
      {top.style === 'blazer' && <B at={[0.62, 0.32, z + 0.055]} size={[0.3, 0.05, 0.03]} radius={0.01} color={shade(top.color, 0.8)} />}
      {collared && (
        <>
          <mesh castShadow receiveShadow position={[0, 0.99, 0]}>
            <cylinderGeometry args={[0.53, 0.56, 0.13, 40, 1, true]} />
            <meshStandardMaterial color={open ? top.inner : trim} roughness={0.85} side={2} />
          </mesh>
          {sides.map((d) => (
            <Plate key={d} points={shapes.collar[d]} depth={0.03} at={[0, 0, z + 0.035]} color={open ? top.inner : trim} />
          ))}
        </>
      )}
      {top.style === 'hoodie' && (
        <>
          <mesh castShadow receiveShadow position={[0, 1.0, -0.1]} rotation={[Math.PI / 2 - 0.12, 0, 0]} scale={[1, 0.94, 0.9]}>
            <torusGeometry args={[0.56, 0.17, 14, 40]} />
            <meshStandardMaterial map={cloth.top} roughness={0.95} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.82, -0.56]} scale={[0.56, 0.36, 0.22]}>
            <sphereGeometry args={[1, 28, 16]} />
            <meshStandardMaterial map={cloth.top} roughness={0.95} />
          </mesh>
          {sides.map((d) => (
            <group key={d} position={[d * 0.2, 0.62, z + 0.03]} rotation={[0, 0, d * 0.05]}>
              <B at={[0, 0, 0]} size={[0.035, 0.44, 0.035]} color={trim} />
              <B at={[0, -0.24, 0]} size={[0.05, 0.08, 0.05]} color={shade(trim, 0.7)} radius={0.01} />
            </group>
          ))}
        </>
      )}
      {top.neck === 'tie' && (
        <>
          <Plate points={shapes.tie} depth={0.03} at={[0, 0.72, z + 0.012]} color={top.neckColor} />
          <Plate points={shapes.knot} depth={0.06} at={[0, 0.76, z + 0.03]} color={shade(top.neckColor, 0.8)} />
        </>
      )}
      {top.neck === 'bow' && (
        <group position={[0, 0.74, z + 0.1]}>
          {sides.map((d) => (
            <B key={d} at={[d * 0.07, -0.2, -0.02]} size={[0.09, 0.3, 0.025]} turn={[0, 0, d * 0.28]} color={shade(top.neckColor, 0.82)} />
          ))}
          <Bow color={top.neckColor} />
        </group>
      )}
      {[parts.frill, parts.frillBack].map((g, i) => g && (
        <mesh key={i} receiveShadow geometry={g}>
          <meshStandardMaterial color={trim} roughness={0.92} side={2} />
        </mesh>
      ))}
      {top.style === 'sundress' && (
        // The drawstring ends in a small bow with long tails.
        <group position={[0, -0.32, z + 0.05]} scale={0.62}>
          {sides.map((d) => (
            <group key={d} position={[d * 0.05, -0.02, -0.03]} rotation={[0, 0, d * 0.16]}>
              <B at={[0, -0.27, 0]} size={[0.05, 0.54, 0.03]} radius={0.012} color={trim} />
              <B at={[0, -0.58, 0]} size={[0.095, 0.16, 0.05]} radius={0.02} color={trim} />
            </group>
          ))}
          <Bow color={trim} />
        </group>
      )}
      {pendant && (
        <>
          {/* A fine chain that lies on the chest, with an oval stone in a setting. */}
          <mesh castShadow position={[0, 1, z + 0.012]} rotation={[-0.03, 0, Math.PI]} scale={[1.42, 1, 1]}>
            <torusGeometry args={[0.4, 0.0105, 8, 48, Math.PI]} />
            <meshStandardMaterial color={pendant.trim} roughness={0.28} metalness={0.35} />
          </mesh>
          <group position={[0, 0.575, z + 0.026]}>
            <mesh castShadow scale={[0.098, 0.066, 0.026]}>
              <sphereGeometry args={[1, 28, 16]} />
              <meshStandardMaterial color={pendant.trim} roughness={0.28} metalness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.014]} scale={[0.074, 0.045, 0.026]}>
              <sphereGeometry args={[1, 28, 16]} />
              <meshStandardMaterial color={pendant.color} roughness={0.15} />
            </mesh>
          </group>
        </>
      )}
      {/* On a seat the thighs carry the cloth, so the hanging part goes. */}
      {parts.skirt && (lap < 1.1 || bottoms.ruffles) && (
        <mesh castShadow receiveShadow geometry={parts.skirt} position={[0, hem, 0]} rotation={[-lap, 0, 0]} scale={[1, 1, deep]}>
          <meshStandardMaterial map={cloth.bottom} roughness={0.92} side={2} />
        </mesh>
      )}
      {parts.skirt && !open && <B at={[0, -0.88, 0]} size={[2.03, 0.13, depth + 0.05]} radius={0.03} color={bottoms.ruffles ? trim : shade(bottoms.color, 0.75)} />}
      {bottoms.style === 'overalls' && (
        <>
          <Limb at={[0, -0.86, 0]} size={[2.03, 0.27, depth + 0.05]} radius={0.03} map={cloth.bottom} />
          <Limb at={[0, -0.28, z + 0.01]} size={[1.24, 0.98, 0.07]} radius={0.03} map={cloth.bottom} />
          <Limb at={[0, -0.26, z + 0.05]} size={[0.62, 0.42, 0.05]} radius={0.02} color={shade(bottoms.color, 0.82)} />
          {sides.map((d) => (
            <group key={d}>
              <B at={[d * 0.53, 0.58, z + 0.012]} size={[0.2, 0.86, 0.045]} radius={0.015} color={bottoms.color} />
              <B at={[d * 0.53, 1.0, 0]} size={[0.2, 0.045, depth + 0.07]} radius={0.015} color={bottoms.color} />
              <B at={[d * 0.53, 0.07, -z - 0.012]} size={[0.2, 1.87, 0.045]} radius={0.015} color={bottoms.color} />
              <mesh castShadow position={[d * 0.53, 0.12, z + 0.05]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.075, 0.075, 0.04, 20]} />
                <meshStandardMaterial color="#d9b453" roughness={0.35} />
              </mesh>
            </group>
          ))}
        </>
      )}
      {belt && (
        <>
          {/* Under an open jacket only the front shows. */}
          <B at={[0, -0.9, open ? z : 0]} size={open ? [0.7, 0.17, 0.06] : [2.04, 0.17, depth + 0.06]} radius={0.03} color={belt.color} />
          <B at={[0, -0.9, z + 0.035]} size={[0.27, 0.2, 0.04]} radius={0.02} color={belt.trim} />
        </>
      )}
      {badge && <Plate metal points={shapes.star} depth={0.03} at={[0.52, 0.42, over]} color={badge.trim} />}
      {radio && (
        <group position={[-0.62, 0.6, over + 0.05]}>
          <B at={[0, 0, 0]} size={[0.2, 0.32, 0.12]} radius={0.03} color={radio.color} />
          <B at={[0.06, 0.24, 0]} size={[0.035, 0.22, 0.035]} color={radio.color} />
        </group>
      )}
      {necklace && (
        <>
          <mesh castShadow position={top.style === 'sundress' ? [0, 1, z + 0.024] : [0, 0.93, z - 0.1]}
            rotation={top.style === 'sundress' ? [-0.055, 0, Math.PI] : [-0.35, 0, Math.PI]}
            scale={top.style === 'sundress' ? [1.48, 1.12, 1] : undefined}>
            <torusGeometry args={[0.42, 0.018, 8, 32, Math.PI]} />
            <meshStandardMaterial color={necklace.trim} roughness={0.3} />
          </mesh>
          <mesh castShadow position={[0, 0.53, over + 0.03]}>
            <sphereGeometry args={[0.06, 16, 12]} />
            <meshStandardMaterial color={necklace.color} roughness={0.25} />
          </mesh>
        </>
      )}
      {coat && (
        <>
          {/* The skirts of a long coat. The front falls open over the legs; the back tucks away when sitting. */}
          {sides.map((d) => (
            <group key={d} position={[0, -0.9 + (rise + 0.02) * over90, 0]} rotation={[-0.3 * stride - lap, 0, 0]}>
              <Limb at={[d * 0.68, -0.5, z + 0.03]} size={[0.68, 1.05, 0.07]} radius={0.025} map={cloth.top} />
              <Limb at={[d * 1.0, -0.5, 0.02]} size={[0.07, 1.05, depth + 0.07]} radius={0.025} map={cloth.top} />
            </group>
          ))}
          <group position={[0, -0.9, -z - 0.04]} rotation={[0.3 * stride, 0, 0]} scale={[1, 1 - 0.88 * over90, 1]}>
            {[-0.52, 0.52].map((x) => <Limb key={x} at={[x, -0.5, 0]} size={[1.02, 1.05, 0.07]} radius={0.025} map={cloth.top} />)}
          </group>
        </>
      )}
      {patches && (
        <>
          <B at={[0.68, -0.68, z + (open ? 0.06 : 0.01)]} size={[0.36, 0.32, 0.03]} turn={[0, 0, 0.12]} radius={0.01} color={patches.color} />
          <B at={[-0.68, 0.22, z + (open ? 0.06 : 0.01)]} size={[0.3, 0.3, 0.03]} turn={[0, 0, -0.1]} radius={0.01} color={patches.trim} />
          {/* A few long stitches hold each one on. */}
          {[-0.1, 0.02, 0.14].map((x) => (
            <group key={x}>
              <B at={[0.63 + x, -0.52, z + (open ? 0.075 : 0.025)]} size={[0.02, 0.09, 0.02]} turn={[0, 0, 0.12]} color="#e4dccb" />
              <B at={[-0.7 + x, 0.07, z + (open ? 0.075 : 0.025)]} size={[0.02, 0.09, 0.02]} turn={[0, 0, -0.1]} color="#e4dccb" />
            </group>
          ))}
        </>
      )}
      {hivis && (
        <>
          {/* A sleeveless safety vest over whatever is worn, with reflective bands. */}
          {sides.map((d) => (
            <group key={d}>
              <Limb at={[d * 0.63, -0.09, over + 0.01]} size={[0.79, 1.74, 0.05]} radius={0.02} color={hivis.color} />
              <Limb at={[d * 0.7, 0.99, 0]} size={[0.56, 0.06, depth + 0.1]} radius={0.02} color={hivis.color} />
              <Limb at={[d * 1.0, -0.42, 0]} size={[0.06, 1.08, depth + 0.1]} radius={0.02} color={hivis.color} />
              <Limb at={[d * 0.7, 0.88, over + 0.01]} size={[0.56, 0.24, 0.05]} radius={0.02} color={hivis.color} />
              <B at={[d * 0.7, 0.32, over + 0.035]} size={[0.17, 1.3, 0.02]} color={hivis.trim} />
              <B at={[d * 0.7, 0.32, -z - 0.05]} size={[0.17, 1.3, 0.02]} color={hivis.trim} />
            </group>
          ))}
          <Limb at={[0, 0.02, -z - 0.02]} size={[2.04, 1.95, 0.05]} radius={0.02} color={hivis.color} />
          <B at={[0, -0.42, 0.01]} size={[2.09, 0.17, 2 * over + 0.09]} radius={0.01} color={hivis.trim} />
        </>
      )}
      {shawl && (
        <>
          {/* Knitted, round the shoulders, with ends that meet at a pin. */}
          <Plate points={[[-1.0, 0.8], [0, -0.75], [1.0, 0.8]]} depth={0.05} at={[0, 0.1, -z - 0.09]} map={parts.shawl!} />
          {sides.map((d) => (
            <group key={d}>
              <Plate points={d > 0 ? [[0.02, 0.12], [1.03, 0.45], [1.03, 1.0], [0.42, 1.0], [0.02, 0.5]] : [[-0.02, 0.12], [-0.02, 0.5], [-0.42, 1.0], [-1.03, 1.0], [-1.03, 0.45]]} depth={0.05} at={[0, 0, over + 0.02]} map={parts.shawl!} />
              <Limb at={[d * 0.74, 1.0, 0]} size={[0.6, 0.07, depth + 0.2]} radius={0.025} map={parts.shawl!} />
            </group>
          ))}
          <mesh castShadow position={[0, 0.33, over + 0.1]}>
            <sphereGeometry args={[0.085, 16, 12]} />
            <meshStandardMaterial color={shawl.trim} roughness={0.3} />
          </mesh>
        </>
      )}
      {stethoscope && (
        <>
          <mesh castShadow position={[0, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.57, 0.04, 10, 40]} />
            <meshStandardMaterial color={stethoscope.color} roughness={0.5} />
          </mesh>
          {sides.map((d) => (
            <mesh key={d} castShadow position={[d * 0.4, d > 0 ? 0.42 : 0.6, over + 0.07]} rotation={[0, 0, d * 0.05]}>
              <cylinderGeometry args={[0.035, 0.035, d > 0 ? 1.1 : 0.75, 10]} />
              <meshStandardMaterial color={stethoscope.color} roughness={0.5} />
            </mesh>
          ))}
          <mesh castShadow position={[0.375, -0.16, over + 0.08]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.13, 0.11, 0.07, 24]} />
            <meshStandardMaterial color={stethoscope.trim} roughness={0.3} />
          </mesh>
          <B at={[-0.42, 0.2, over + 0.07]} size={[0.13, 0.12, 0.06]} radius={0.02} color={stethoscope.trim} />
        </>
      )}
      {scarf && (
        <>
          <mesh castShadow receiveShadow position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.55, 0.14, 12, 40]} />
            <meshStandardMaterial color={scarf.color} roughness={0.95} />
          </mesh>
          <B at={[0.36, 0.45, z + 0.09]} size={[0.3, 0.95, 0.09]} radius={0.03} turn={[0, 0, 0.06]} color={scarf.color} />
          <B at={[0.385, 0.06, z + 0.095]} size={[0.31, 0.1, 0.095]} radius={0.02} turn={[0, 0, 0.06]} color={scarf.trim} />
        </>
      )}
      {apron && (
        <>
          <Limb at={[0, -0.21, over + 0.02]} size={[1.42, 1.48, 0.05]} radius={0.02} color={apron.color} />
          <group position={[0, -0.93 + (rise + 0.48) * over90, over + 0.02]} rotation={[-0.42 * stride - lap, 0, 0]}>
            <Limb at={[0, -0.42, 0]} size={[1.72, 0.88, 0.05]} radius={0.02} color={apron.color} />
            <B at={[0, -0.8, 0.005]} size={[1.73, 0.07, 0.055]} color={apron.trim} />
          </group>
          <B at={[0, -0.8, 0]} size={[2.03, 0.1, depth + 0.07]} radius={0.02} color={apron.trim} />
          <B at={[0, -0.36, over + 0.06]} size={[0.8, 0.44, 0.03]} radius={0.012} color={shade(apron.color, 0.84)} />
          {sides.map((d) => (
            <B key={d} at={[d * 0.58, 0.76, over]} size={[0.1, 0.52, 0.03]} color={apron.trim} />
          ))}
        </>
      )}
      {backpack && (
        <>
          <Limb at={[0, 0.0, -z - 0.26]} size={[1.34, 1.5, 0.52]} radius={0.16} color={backpack.color} />
          <Limb at={[0, -0.28, -z - 0.55]} size={[0.98, 0.72, 0.2]} radius={0.08} color={shade(backpack.color, 0.82)} />
          <B at={[0, 0.02, -z - 0.66]} size={[0.8, 0.04, 0.03]} color={backpack.trim} />
          {sides.map((d) => (
            <group key={d}>
              <B at={[d * 0.7, 0.32, z + (open ? 0.07 : 0.02)]} size={[0.18, 1.32, 0.06]} radius={0.02} color={backpack.color} />
              <B at={[d * 0.7, 0.99, 0]} size={[0.18, 0.06, depth + 0.1]} radius={0.02} color={backpack.color} />
            </group>
          ))}
        </>
      )}
    </>
  );
}

// Hangs from the shoulder. The hand is the last part of the block.
export function BuiltArm({ look, cloth, side }: { look: Look; cloth: Cloth; side: number }) {
  const { top, skin, accessories } = look;
  const bracelet = side === 1 && accessories.find((a) => a.kind === 'bracelet');
  const links = bracelet && (
    // Links around the square wrist, every second one turned.
    <group position={[0, -1.14, 0]}>
      {Array.from({ length: 28 }, (_, i) => {
        const edge = Math.floor(i / 7),
          x = ((i % 7) - 3) * 0.141,
          turn = (edge * Math.PI) / 2;
        return (
          <mesh key={i} castShadow position={[Math.cos(turn) * x + Math.sin(turn) * 0.488, 0.012 * Math.sin(i * 1.7), Math.cos(turn) * 0.488 - Math.sin(turn) * x]} rotation={[i % 2 ? 0.9 : 0, turn, 0]} scale={[1.5, 0.8, 1]}>
            <torusGeometry args={[0.046, 0.013, 6, 14]} />
            <meshStandardMaterial color={bracelet.trim} roughness={0.28} metalness={0.35} />
          </mesh>
        );
      })}
    </group>
  );
  if (top.style === 'sundress' && top.sleeves === 'none')
    return (
      <>
        <Limb at={[0, -0.54, 0]} size={[0.945, 1.98, 0.947]} radius={0.07} color={skin} />
        {links}
      </>
    );
  const long = top.sleeves === 'long';
  const cuff = top.sleeves === 'none' ? 0.1 : long ? 1.5 : 0.864;
  const trim = top.trim ?? shade(top.color, 0.72);
  const watch = side === 1 && accessories.find((a) => a.kind === 'watch');
  return (
    <>
      <Limb at={[0, 0.451 - cuff / 2, 0]} size={[0.971, cuff, 0.974]} map={cloth.sleeve} />
      <B at={[0, 0.488 - cuff, 0]} size={[0.985, long ? 0.13 : 0.08, 0.988]} color={openTop(look) ? (top.style === 'jacket' ? trim : top.inner) : trim} radius={0.025} />
      <Limb at={[0, -0.54 - cuff / 2, 0]} size={[0.945, 1.98 - cuff, 0.947]} radius={0.07} color={skin} />
      {links}
      {watch && (
        <>
          <B at={[0, -1.17, 0]} size={[0.975, 0.13, 0.977]} radius={0.03} color={watch.color} />
          <B at={[0, -1.17, 0.49]} size={[0.24, 0.22, 0.04]} radius={0.015} color={watch.trim} />
        </>
      )}
    </>
  );
}

// `length` reaches from the hip to the ankle and changes a little with each step.
type LegPart = 'leg' | 'thigh' | 'shin'; // a bent knee draws the leg in two
export function BuiltLeg({ look, cloth, length, part = 'leg', lap = 0, bend = 0 }: { look: Look; cloth: Cloth; length: number; part?: LegPart; lap?: number; bend?: number }) {
  const { bottoms, skin, shoes } = look;
  const k: Vec = [1, length / 2, 1];
  if (bottoms.style === 'trousers' || bottoms.style === 'overalls')
    return (
      <>
        <Limb at={[0, 0, 0]} size={[0.985, 2, 0.983]} scale={k} map={cloth.bottom} />
        {part !== 'thigh' && <B at={[0, -length / 2 + 0.17, 0]} size={[0.997, 0.08, 0.995]} color={shade(bottoms.color, 0.8)} radius={0.02} />}
      </>
    );
  // A skirt covers the thighs when sitting. A tiered one also has a lining.
  const lining = !bottoms.ruffles ? 0.4 : part === 'thigh' ? length : 0.92;
  const bent = bottoms.ruffles ? Math.min(1, Math.max(0, (bend - 0.5) / 0.8)) : 0;
  // On a bent knee the lining of the thigh ends behind the shin, so no corner shows.
  const back = part === 'thigh' ? bent * (0.53 + 0.35 * (1 - Math.cos(bend))) : 0;
  const cut = Math.min(length - back, bottoms.style === 'shorts' ? 1.08 : lining + (bottoms.ruffles ? 0 : 1.5 * Math.min(1, lap)));
  // Over a sharply bent knee the lining comes down the front of the shin.
  const fall = part === 'shin' ? 0.85 * bent : 0;
  const sock = shoes.socks && part !== 'thigh' ? (bottoms.style === 'skirt' ? 0.92 : 0.5) : 0;
  return (
    <>
      {!(part === 'thigh' && bottoms.ruffles) && <Limb at={[0, -0.02, 0]} size={[0.945, 1.95, 0.943]} scale={k} radius={0.06} color={skin} />}
      {part !== 'shin' && <Limb at={[0, length / 2 - cut / 2, 0]} size={[0.99, cut, 0.988]} map={cloth.bottom} />}
      {fall > 0.02 && <Limb at={[0, length / 2 - fall / 2, 0]} size={[0.995, fall, 0.993]} map={cloth.bottom} />}
      {/* Sitting, the hem of a skirt falls over the knees. */}
      {bottoms.style === 'skirt' && !bottoms.ruffles && part === 'shin' && lap > 0.5 && <Limb at={[0, length / 2 - 0.26, 0]} size={[1.0, 0.54, 1.0]} map={cloth.bottom} />}
      {bottoms.style === 'shorts' && part !== 'shin' && (
        <B at={[0, length / 2 - cut + 0.04, 0]} size={[1.0, 0.07, 0.998]} color={shade(bottoms.color, 0.78)} radius={0.02} />
      )}
      {sock > 0 && <Limb at={[0, -length / 2 + sock / 2, 0]} size={[0.965, sock, 0.963]} color={shoes.socks} />}
    </>
  );
}

export function BuiltShoe({ look: { shoes } }: { look: Look }) {
  const { style, color, sole, accent } = shoes;
  if (style === 'slippers')
    return (
      <>
        <B at={[0, 0.045, 0.06]} size={[1.0, 0.09, 1.12]} radius={0.03} color={sole} />
        <B at={[0, 0.17, 0.2]} size={[1.0, 0.2, 0.84]} radius={0.09} color={color} />
        <B at={[0, 0.25, -0.02]} size={[1.02, 0.08, 1.02]} radius={0.035} color={accent} />
      </>
    );
  const boots = style === 'boots',
    formal = style === 'formal';
  return (
    <>
      <B at={[0, 0.19, 0.04]} size={[0.99, 0.25, 1.09]} radius={0.075} color={color} />
      <B at={[0, formal ? 0.035 : 0.055, 0.056]} size={[1.0, formal ? 0.07 : 0.11, 1.12]} radius={0.025} color={formal ? '#1f1c20' : sole} />
      {boots && <B at={[0, 0.42, 0]} size={[1.02, 0.36, 1.02]} radius={0.04} color={color} />}
      {boots && <B at={[0, 0.58, 0]} size={[1.045, 0.08, 1.045]} radius={0.03} color={accent} />}
      {!formal && (
        <>
          <B at={[0, 0.15, 0.555]} size={[0.8, 0.14, 0.09]} radius={0.035} color={boots ? shade(color, 0.75) : sole} />
          {[0, 1].map((i) => (
            <B key={i} at={[0, 0.265 + i * 0.045, 0.565 - i * 0.05]} size={[0.4, 0.025, 0.05]} radius={0.008} color={accent} />
          ))}
          {!boots &&
            sides.map((d) => <B key={d} at={[d * 0.497, 0.2, 0.02]} size={[0.012, 0.07, 0.5]} turn={[0.22, 0, 0]} color={accent} />)}
        </>
      )}
    </>
  );
}

const skull = [
  [0, -0.51],
  [0.44, -0.51],
  [0.506, -0.498],
  [0.56, -0.466],
  [0.59, -0.43],
  [0.605, -0.388],
  [0.605, 0.355],
  [0.59, 0.415],
  [0.54, 0.466],
  [0.45, 0.5],
  [0, 0.5],
].map(([x, y]) => new Vector2(x, y));

export function BuiltFace({ look, m, open, expression }: { look: Look; m: Motion; open: number; expression: FaceExpression }) {
  const fine = look.face.iris ? 4 : 2; // pixels per unit; detailed eyes need more
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 384 * fine;
    c.height = 256 * fine;
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, [fine]);
  useLayoutEffect(() => () => texture.dispose(), [texture]);
  useLayoutEffect(() => {
    const c = texture.image.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 384 * fine, 256 * fine);
    c.setTransform(fine, 0, 0, fine, 192 * fine, 124 * fine);
    drawFace(c, { look: look.face, expression, open, blink: m.blink, gaze: Math.max(-1.6, Math.min(1.6, m.headYaw + 1.3 * m.gaze[0])), surprise: m.surprise, dance: m.dance });
    texture.needsUpdate = true;
  }, [texture, m, look.face, open, expression]);
  return (
    <mesh position={[0, -0.025, 0]} receiveShadow>
      <cylinderGeometry args={[0.608, 0.608, 0.766, 64, 1, true, -0.965, 1.93]} />
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={1} />
    </mesh>
  );
}

function Glasses({ style, color }: NonNullable<Look['glasses']>) {
  const sun = style === 'sun';
  const frame = useMemo(() => {
    const [w, h, r] = { round: [0.135, 0.135, 0.134], square: [0.15, 0.115, 0.045], cat: [0.15, 0.112, 0.08], sun: [0.155, 0.115, 0.06] }[style];
    const trace = (g: number, d: number) => {
      const s: [number, number][] = [];
      const lift = style === 'cat' ? 0.05 : 0;
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        const x = Math.sign(c) * (w - r) + c * r + c * g,
          y = Math.sign(n) * (h - r) + n * r + n * g;
        s.push([x, y + (x * d > 0 && y > 0 ? (lift * Math.abs(x)) / w : 0)]);
      }
      return outline(s);
    };
    return Object.fromEntries(
      sides.map((d) => {
        const ring = trace(0.026, d);
        ring.holes.push(trace(0, d));
        return [d, { ring, lens: trace(0.004, d) }];
      }),
    );
  }, [style]);
  return (
    <group position={[0, -0.045, 0]}>
      {sides.map((d) => (
        <group key={d} rotation={[0, d * 0.262, 0]}>
          <mesh castShadow position={[0, 0, 0.613]}>
            <extrudeGeometry args={[frame[d].ring, extrusion(0.022)]} />
            <meshStandardMaterial color={color} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.62]}>
            <shapeGeometry args={[frame[d].lens]} />
            <meshStandardMaterial color={sun ? '#1d1a24' : '#dff1ff'} transparent opacity={sun ? 0.94 : 0.07} roughness={0.12} depthWrite={sun} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 1.51]}>
        <torusGeometry args={[0.648, 0.013, 8, 8, 0.12]} />
        <meshStandardMaterial color={color} roughness={0.3} />
      </mesh>
      {sides.map((d) => (
        <mesh key={d} position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, d > 0 ? 0.02 : 2.05]}>
          <torusGeometry args={[0.645, 0.014, 8, 24, 1.07]} />
          <meshStandardMaterial color={color} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

export function BuiltHead({ look, m, open, expression }: { look: Look; m: Motion; open: number; expression: FaceExpression }) {
  const { beard, beardColor } = look.face;
  const parts = useParts(
    () => ({
      hair: look.headwear?.kind === 'dino' ? null : hairOf(look),
      beard: beard === 'mustache' || beard === 'full' ? beardMesh(beard, beardColor ?? look.hair.color) : null,
    }),
    [JSON.stringify([look.hair, look.headwear, beard, beardColor, look.body, look.top.style])],
  );
  const loose = look.hair.style === 'ringlets' && parts.hair;
  const rest = useMemo(
    () => loose && { p: Float32Array.from(loose.attributes.position.array), n: Float32Array.from(loose.attributes.normal.array) },
    [loose],
  );
  useLayoutEffect(() => {
    if (!loose || !rest) return;
    const arms = sides.map((side) => ({ ...m.arm(side), shift: m.arm(side).shift.map((v) => v / 0.485), side }));
    drape(loose, rest, look.head, [m.pitch, m.headYaw, m.tilt], arms);
  }, [loose, rest, m, look.head]);
  const [tint, amount] = flush[expression] ?? [look.skin, 0];
  const skin = useMemo(() => '#' + new Color(look.skin).lerp(new Color(tint), amount).getHexString(), [look.skin, tint, amount]);
  const earrings = look.accessories.find((a) => a.kind === 'earrings');
  const drops = look.accessories.find((a) => a.kind === 'drops');
  return (
    <group position={[0, 0.51 * (look.head - 1), 0]} scale={look.head}>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[skull, 64]} />
        <meshStandardMaterial color={skin} roughness={0.8} />
      </mesh>
      <BuiltFace look={look} m={m} open={open} expression={expression} />
      {parts.hair && parts.hair.index!.count > 0 && (
        <mesh castShadow receiveShadow geometry={parts.hair}>
          <meshStandardMaterial vertexColors roughness={loose ? 0.85 : 0.5} />
        </mesh>
      )}
      {parts.beard && (
        <mesh castShadow receiveShadow geometry={parts.beard}>
          <meshStandardMaterial vertexColors roughness={0.7} />
        </mesh>
      )}
      {look.glasses && <Glasses {...look.glasses} />}
      {look.headwear && <Headwear hat={look.headwear} />}
      {drops &&
        sides.map((d) => (
          <group key={d} position={[d * 0.575, -0.27, 0.3]}>
            <mesh castShadow>
              <sphereGeometry args={[0.026, 14, 10]} />
              <meshStandardMaterial color={drops.trim} roughness={0.28} metalness={0.35} />
            </mesh>
            <mesh castShadow position={[0, -0.075, 0]} scale={[0.03, 0.05, 0.03]}>
              <sphereGeometry args={[1, 16, 12]} />
              <meshStandardMaterial color={drops.color} roughness={0.15} />
            </mesh>
          </group>
        ))}
      {earrings &&
        sides.map((d) => (
          <mesh key={d} castShadow position={[d * 0.63, -0.22, 0.08]}>
            <sphereGeometry args={[0.05, 16, 12]} />
            <meshStandardMaterial color={earrings.trim} roughness={0.25} />
          </mesh>
        ))}
    </group>
  );
}
