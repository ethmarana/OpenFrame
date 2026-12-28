import { useEffect, useMemo } from 'react';
import { Vector2 } from 'three';
import { hairline, hairMesh, styleLocks } from './hair';
import { Block as B } from '../Blocks';
import { EchoHead } from './Echo';
import { Toque } from './Chef';
import { looks } from './wardrobe';
import { TownFace } from './TownFace';
import { sides, type Motion, type Cast } from './shared';

const profile = [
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

function Headwear({ who }: { who: Cast }) {
  const { hat, trim } = looks[who];
  if (who === 'chef') return <Toque />;
  if (who === 'luna')
    return (
      <>
        <B at={[0, 0.15, -0.22]} size={[1.47, 1.35, 1.29]} radius={0.29} color={hat} />
        <B at={[0, 0.501, 0.047]} size={[1.39, 0.42, 1.196]} radius={0.19} color={hat} />
        {sides.map((d) => (
          <group key={d} position={[d * 0.491, 0.79, 0.078]} rotation={[0, 0, -d * 0.25]}>
            <mesh castShadow>
              <coneGeometry args={[0.32, 0.65, 4, 1, false, Math.PI / 4]} />
              <meshLambertMaterial color={hat} />
            </mesh>
            <mesh position={[0, 0.012, 0.096]}>
              <coneGeometry args={[0.181, 0.406, 4, 1, false, Math.PI / 4]} />
              <meshLambertMaterial color={trim} />
            </mesh>
          </group>
        ))}
      </>
    );
  return (
    <>
      <mesh castShadow receiveShadow position={[0, 0.331, -0.042]} scale={[0.726, 0.498, 0.712]}>
        <sphereGeometry args={[1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={hat} />
      </mesh>
      <mesh castShadow position={[0, 0.34, -0.042]}>
        <cylinderGeometry args={[0.728, 0.728, 0.109, 48]} />
        <meshLambertMaterial color={who === 'avi' ? '#472332' : hat} />
      </mesh>
      {who === 'avi' ? (
        sides.map((d) => (
          <group key={d}>
            <B at={[d * 0.595, 0.083, 0]} size={[0.215, 0.66, 0.602]} radius={0.067} color={hat} />
            <B at={[d * 0.676, 0.022, 0]} size={[0.134, 0.375, 0.388]} radius={0.06} color={trim} />
            <group position={[d * 0.277, 0.51, 0.559]} rotation={[0, 0.28 * d, 0]}>
              <B at={[0, 0, 0]} size={[0.529, 0.369, 0.179]} radius={0.074} color={trim} />
              <B at={[0, 0, 0.084]} size={[0.427, 0.273, 0.105]} radius={0.05} color="#165571" />
              <B
                at={[-0.064, 0, 0.14]}
                size={[0.079, 0.213, 0.015]}
                turn={[0, 0, -0.51]}
                color="#9be6f9"
              />
            </group>
          </group>
        ))
      ) : (
        <>
          <mesh
            castShadow
            position={[0, 0.32, 0.49]}
            rotation={[0.058, 0, 0]}
            scale={[0.748, 0.044, 0.548]}
          >
            <sphereGeometry args={[1, 36, 12]} />
            <meshLambertMaterial color={hat} />
          </mesh>
          <B at={[0, 0.826, -0.02]} size={[0.152, 0.073, 0.152]} radius={0.03} color={hat} />
          <B
            at={[0, 0.535, 0.609]}
            size={[0.189, 0.189, 0.058]}
            turn={[-0.38, 0, Math.PI / 4]}
            radius={0.022}
            color="#fff7e8"
          />
        </>
      )}
    </>
  );
}
// Short hair that follows the head and comes out from under a cap.
function CapHair({ color }: { color: string }) {
  const hair = useMemo(() => hairMesh(styleLocks('short', 1, 1, 0.34), hairline('short'), color), [color]);
  useEffect(() => () => hair.dispose(), [hair]);
  return (
    <mesh castShadow receiveShadow geometry={hair}>
      <meshStandardMaterial vertexColors roughness={0.6} />
    </mesh>
  );
}
export function TownHead({
  who,
  m,
  frame,
  open,
}: {
  who: Cast;
  m: Motion;
  frame: number;
  open: number;
}) {
  const { skin, hair } = looks[who];
  if (who === 'echo') return <EchoHead m={m} frame={frame} />;
  return (
    <>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[profile, 64]} />
        <meshStandardMaterial color={skin} roughness={0.87} />
      </mesh>
      {who === 'milo' || who === 'kit' ? (
        <CapHair color={hair} />
      ) : (
        <>
          <B at={[0, 0.131, -0.247]} size={[1.308, 0.761, 0.839]} color={hair} radius={0.141} />
          {sides.map((d) => (
            <group key={d}>
              <B
                at={[d * 0.545, 0.195, 0.148]}
                size={[0.215, 0.565, 0.419]}
                turn={[0, -0.205 * d, 0.16 * d]}
                color={hair}
                radius={0.058}
              />
              {who === 'luna' && (
                <B
                  at={[d * 0.6, -0.092, 0.265]}
                  size={[0.205, 0.908, 0.283]}
                  turn={[0, 0, d * 0.082]}
                  color={hair}
                  radius={0.074}
                />
              )}
            </group>
          ))}
          {who === 'luna' && (
            <B
              at={[-0.28, 0.302, 0.503]}
              size={[0.365, 0.19, 0.125]}
              turn={[0, -0.37, 0.203]}
              color={hair}
              radius={0.047}
            />
          )}
        </>
      )}
      <TownFace who={who} m={m} frame={frame} open={open} />
      <Headwear who={who} />
    </>
  );
}
