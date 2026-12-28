import { neon, neonKey } from '../render/light/scenery';
export { SetBlock } from '../Blocks';
type Vec = [number, number, number];
export const sides = [-1, 1],
  seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export const rnd = (i: number) => {
  const n = Math.sin(i * 532.345 + 5.9) * 9494;
  return n - Math.floor(n);
};
export function Glow({
  at,
  size,
  color,
  angle = 0,
}: {
  at: Vec;
  size: Vec;
  color: string;
  angle?: number;
}) {
  return (
    <mesh position={at} rotation={[0, 0, angle]}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={color} fog={false} onBeforeCompile={neon} customProgramCacheKey={neonKey} />
    </mesh>
  );
}
