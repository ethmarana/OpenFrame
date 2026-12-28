import {extend} from '@react-three/fiber';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const Rounded = extend(RoundedBoxGeometry);
type Vec = [number, number, number];

// Place a colored cuboid by its center. Save rounded edges for close-ups.
export const Block = ({at, size, color, turn, radius = 0}: {
  at: Vec; size: Vec; color: string; turn?: Vec; radius?: number;
}) => (
  <mesh position={at} rotation={turn} castShadow receiveShadow>
    {radius > 0 ? <Rounded args={[...size, 2, radius]} /> : <boxGeometry args={size} />}
    <meshLambertMaterial color={color} />
  </mesh>
);
