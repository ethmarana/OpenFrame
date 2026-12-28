import { Block } from '../Blocks';
import type { SceneObject } from '../scene/schema';
// A project-defined object assembled from primitives, standing on its base.
export function Thing({ parts }: { parts: SceneObject['parts'] }) {
  return parts.map(({ shape, size, color, at }, i) => {
    const [w, h, d] = size;
    const center: [number, number, number] = [at[0], at[1] + h / 2, at[2]];
    if (shape === 'box')
      return <Block key={i} at={center} size={size} color={color} radius={Math.min(w, h, d) * 0.08} />;
    return (
      <mesh key={i} position={center} scale={size} castShadow receiveShadow>
        {shape === 'sphere' ? (
          <sphereGeometry args={[0.5, 32, 20]} />
        ) : (
          <cylinderGeometry args={[0.5, 0.5, 1, 32]} />
        )}
        <meshLambertMaterial color={color} />
      </mesh>
    );
  });
}
