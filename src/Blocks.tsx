import { useMemo } from 'react';
import { extend } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sceneryKey, surface, type Grain, type Lit } from './render/light/scenery';

const Rounded = extend(RoundedBoxGeometry);
type Vec = [number, number, number];
type Shape = { at: Vec; size: Vec; color: string; turn?: Vec; radius?: number };

// Place a colored cuboid by its center. Save rounded edges for close-ups.
export const Block = ({ at, size, color, turn, radius = 0 }: Shape) => (
  <mesh position={at} rotation={turn} castShadow receiveShadow>
    {radius > 0 ? <Rounded args={[...size, 2, radius]} /> : <boxGeometry args={size} />}
    <meshStandardMaterial color={color} roughness={0.62} />
  </mesh>
);

// A block that belongs to the set: it has a surface, and moods can light its
// windows or take its color away.
export function SetBlock({
  at,
  size,
  color,
  turn,
  radius = 0,
  grain = 'plain',
  lit,
  rough = 0.85,
}: Shape & { grain?: Grain; lit?: Lit; rough?: number }) {
  // Wood runs along the length of a piece.
  const along = grain === 'wood' && size[1] > size[0];
  const paint = useMemo(() => surface(grain, along, lit), [grain, along, lit]);
  return (
    // Leaf shadows look like stains on a roof, so shingles take none.
    <mesh position={at} rotation={turn} castShadow receiveShadow={grain !== 'shingle'}>
      {radius > 0 ? <Rounded args={[...size, 2, radius]} /> : <boxGeometry args={size} />}
      <meshStandardMaterial
        color={color}
        roughness={rough}
        onBeforeCompile={paint}
        customProgramCacheKey={sceneryKey}
      />
    </mesh>
  );
}
