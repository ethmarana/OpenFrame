import { useLayoutEffect, useMemo, type ComponentProps } from 'react';
import { Box3, Euler, Quaternion, Vector3, type Object3D } from 'three';
import { limbOf, STANDING, type Limb } from '../library/gltf';
import { useModel } from '../library/useModel';
import type { CharacterItem } from '../library/schema';
import { TownActor } from './TownActor';

type Vec = [number, number, number];
type Props = ComponentProps<typeof TownActor>;

// An imported model posed by the same motion as the built cast. Its six named
// parts turn around their own origins; see src/library/gltf.ts for the rules.
function ModelActor({ url, m, held, worn }: Props & { url: string }) {
  const model = useModel(url);
  const rig = useMemo(() => {
    const box = new Box3().setFromObject(model);
    const parts = new Map<Limb, { node: Object3D; rest: Quaternion; parent: Quaternion; origin: Vector3 }>();
    model.traverse((node) => {
      const name = limbOf(node.name);
      if (!name || parts.has(name)) return;
      parts.set(name, {
        node,
        rest: node.quaternion.clone(),
        parent: node.parent!.getWorldQuaternion(new Quaternion()),
        origin: node.getWorldPosition(new Vector3()),
      });
    });
    const arm = parts.get('right_arm')!;
    const reach = new Box3().setFromObject(arm.node);
    const length = reach.isEmpty() ? 0.36 * (box.max.y - box.min.y) : arm.origin.y - reach.min.y;
    const scale = STANDING / Math.max(1e-6, box.max.y - box.min.y);
    const shift: Vec = [(-scale * (box.min.x + box.max.x)) / 2, -scale * box.min.y, (-scale * (box.min.z + box.max.z)) / 2];
    const shoulder = arm.origin.clone().multiplyScalar(scale).add(new Vector3(...shift));
    const crown = parts.get('head')!.origin.clone().multiplyScalar(scale).add(new Vector3(...shift));
    return { parts, scale, shift, shoulder, crown, length: length * scale };
  }, [model]);
  // The engine's side -1, which carries things, is the character's right.
  const right = m.arm(-1),
    left = m.arm(1);
  // These bodies have no knees or movable waist, so they only take small bends.
  const small = (v: number) => Math.max(-0.2, Math.min(0.2, v));
  const legOf = (side: number) => {
    const { top, ankle } = m.leg(side);
    return Math.max(-0.9, Math.min(0.9, Math.atan2(top[2] - ankle[2], Math.max(0.4, top[1] - ankle[1]))));
  };
  // Set from the resting pose every time, so frames can be drawn in any order.
  useLayoutEffect(() => {
    const turn = (name: Limb, x: number, y = 0, z = 0) => {
      const { node, rest, parent } = rig.parts.get(name)!;
      // Turn in the model's own axes, whichever way the part was exported.
      const q = new Quaternion().setFromEuler(new Euler(x, y, z));
      node.quaternion.copy(parent).invert().multiply(q).multiply(parent).multiply(rest);
    };
    turn('torso', small(m.torso[0]), small(m.torso[1]), small(m.torso[2]));
    turn('head', m.pitch, m.headYaw, m.tilt);
    turn('right_arm', right.swing, 0, right.spread);
    turn('left_arm', left.swing, 0, left.spread);
    turn('right_leg', legOf(-1));
    turn('left_leg', legOf(1));
  });
  const { scale, shift, shoulder, crown, length } = rig;
  const hand = new Vector3(0, -length, 0).applyEuler(new Euler(right.swing, 0, right.spread)).add(shoulder);
  return (
    <group position={[0, 0, m.gait.z]}>
      {/* The same soft shadow the built cast has under its feet. */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.004 + i * 0.001, 0]}
          scale={[0.873 - i * 0.151, 0.435 - i * 0.083, 1]}
        >
          <circleGeometry args={[1, 48]} />
          <meshBasicMaterial transparent depthWrite={false} color="#282137" opacity={(1 - m.altitude) * 0.109} />
        </mesh>
      ))}
      <group position={[0, Math.max(-0.04, m.bounce) + m.altitude, 0]}>
        <group position={shift} scale={scale}>
          <primitive object={model} dispose={null} />
        </group>
        {held && <group position={hand}>{held}</group>}
        {/* The neck is where the head turns; what is worn there is given from the waist. */}
        {worn && (
          <>
            <group position={crown} rotation={m.torso.map(small) as Vec}>
              <group position={[0, -0.95, 0]}>{worn.torso}</group>
            </group>
            <group position={crown} rotation={[m.pitch, m.headYaw, m.tilt]}>
              <group position={[0, (STANDING - crown.y) / 2, 0]}>{worn.head}</group>
            </group>
          </>
        )}
      </group>
    </group>
  );
}

// Any character in the library. Without `item` it draws one of the original
// models by name. `url` is where an imported entry's file can be loaded from.
export function Character({ item, url, ...rig }: Props & { item?: CharacterItem; url?: string }) {
  if (!item) return <TownActor {...rig} />;
  if (item.model.type === 'look') return <TownActor {...rig} look={item.model.look} />;
  if (!url) throw Error('No file was given for ' + item.name);
  return <ModelActor {...rig} url={url} />;
}
