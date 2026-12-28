import type { ReactNode } from 'react';
type Vec = [number, number, number];
// An attachment point that follows the hand but stays upright.
export const Palm = ({ at, swing, spread, children }: {
  at: Vec; swing: number; spread: number; children: ReactNode;
}) => (
  <group position={at} rotation={[0, 0, -spread]}>
    <group rotation={[-swing, 0, 0]}>{children}</group>
  </group>
);
