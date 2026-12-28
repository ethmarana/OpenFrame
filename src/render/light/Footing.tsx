import { useEffect, useMemo } from 'react';
import { ShaderMaterial } from 'three';
import type { Snapshot } from '../../scene/evaluate';

// A soft dark footprint where each character meets the ground. Sun from the
// front casts its shadow behind them, which leaves their toes looking afloat.
export function Footing({ actors, strength }: { actors: Snapshot['actors']; strength: number }) {
  return actors
    .filter((a) => a.treadmill === null)
    .map(({ id, position: [x, y, z], facing, scale, m }) => {
      const travel = m.gait.z * scale;
      return (
        <mesh
          key={id}
          position={[x + travel * Math.sin(facing), y + 0.018, z + travel * Math.cos(facing)]}
          rotation={[-Math.PI / 2, 0, facing]}
          scale={scale}
        >
          <planeGeometry args={[2.1, 1.7]} />
          <Soft strength={strength * Math.max(0, 1 - m.altitude * 1.5)} />
        </mesh>
      );
    });
}
function Soft({ strength }: { strength: number }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { strength: { value: 0 } },
        vertexShader:
          'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Darkest along the soles, gone within about half a meter.
        fragmentShader: `varying vec2 at; uniform float strength;
          void main() {
            float away = length(max(abs(at) - vec2(0.5, 0.31), 0.0));
            float dark = 1.0 - smoothstep(0.0, 0.48, away);
            gl_FragColor = vec4(0.02, 0.03, 0.06, strength * dark * dark);
          }`,
      }),
    [],
  );
  material.uniforms.strength.value = strength;
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={material} attach="material" />;
}
