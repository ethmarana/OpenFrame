import { Block as B } from '../Blocks';
import type { ReactNode } from 'react';
import type { Shot } from '../timeline';
import { Palm } from './Palm';
import { looks, palette } from './wardrobe';
import { Head } from './Head';
import { scarf } from './Avi';
import { sides, snow, dark, type Cast, type Motion } from './shared';
export function Actor({
  m,
  frame,
  label,
  held,
  worn,
  actor,
  color = 'original',
}: {
  m: Motion;
  frame: number;
  label: string;
  held?: ReactNode;
  worn?: { torso: ReactNode; head: ReactNode };
  actor: Cast;
  color?: Shot['color'];
}) {
  const { gait, altitude, bounce, breath } = m;
  const { skin, trim, hat } = looks[actor];
  const coat = color === 'original' ? looks[actor].coat : palette[color];
  const robot = actor === 'echo',
    avi = actor === 'avi';
  return (
    <group position={[0, 0, gait.z]}>
      {[0, 1].map((i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.008 + i * 0.003, -0.04]}
          scale={[0.72 - i * 0.21, 0.38 - i * 0.12, 1]}
        >
          <circleGeometry args={[1, 32]} />
          <meshBasicMaterial
            color="#25203e"
            transparent
            opacity={0.2 - 0.11 * altitude}
            depthWrite={false}
          />
        </mesh>
      ))}
      <group position={[0, bounce + altitude, 0]}>
        {sides.map((s) => {
          const foot = gait.foot(s);
          const drop = 0.62 + bounce - foot.y - 0.085 * altitude;
          const shoe = foot.z + 0.046;
          return (
            <group key={s} position={[s * 0.211, 0.79, 0]}>
              <B
                at={[0, -drop / 2, foot.z / 2]}
                size={[0.365, Math.hypot(drop, foot.z) + 0.02, 0.393]}
                turn={[-Math.atan2(foot.z, drop), 0, 0]}
                color={dark}
                radius={0.031}
              />
              <B at={[0, -drop, shoe]} size={[0.389, 0.19, 0.56]} color={hat} radius={0.045} />
              <B at={[0, -drop - 0.12, shoe]} size={[0.405, 0.1, 0.574]} color={snow} radius={0.02} />
              <B at={[0, -drop + 0.09, shoe + 0.116]} size={[0.244, 0.022, 0.067]} color={trim} />
            </group>
          );
        })}
        <group
          position={[0, 0.79 + breath, 0]}
          rotation={[0, m.gait.swing * 0.073 + 0.12 * m.dance * m.pulse, m.dance * m.pulse * 0.105]}
        >
          <group position={[0, -0.79, 0]}>
            <B at={[0, 1.12, 0]} size={[0.87, 0.81, 0.54]} color={coat} radius={0.064} />
            <B at={[0, 1.11, 0.275]} size={[0.037, 0.74, 0.025]} color={dark} />
            <B at={[0.227, 1.27, 0.28]} size={[0.16, 0.12, 0.035]} color={trim} radius={0.012} />
            <B
              at={[0, 0.78, 0]}
              size={[0.87, 0.103, 0.552]}
              color={robot ? '#d6eee6' : dark}
              radius={0.028}
            />
            <B at={[0, 1.5, 0.02]} size={[0.89, 0.178, 0.59]} color={avi ? scarf : trim} radius={0.06} />
            {robot ? (
              <group position={[0, 1.16, 0.284]}>
                <B at={[0, 0, 0]} size={[0.51, 0.246, 0.048]} color={dark} radius={0.031} />
                {[-1, 0, 1].map((n) => (
                  <B
                    key={n}
                    at={[n * 0.13, 0, 0.036]}
                    size={[0.096, 0.133, 0.028]}
                    color={
                      label.startsWith('1%') ? (n === -1 ? '#ff533c' : '#38556a') : '#68ffe8'
                    }
                  />
                ))}
              </group>
            ) : (
              <>
                <B
                  at={[-0.24, 1.34, 0.32]}
                  size={[0.17, 0.31, 0.06]}
                  color={avi ? scarf : trim}
                  turn={[0, 0, -0.24 - m.gait.swing * 0.06]}
                />
                {avi && (
                  <B
                    at={[0, 1.094, 0.31]}
                    size={[0.099, 1.05, 0.048]}
                    color="#603038"
                    turn={[0, 0, -0.79]}
                  />
                )}
              </>
            )}
            {sides.map((s) => {
              const a = m.arm(s);
              return (
                <group key={s} position={[s * 0.57, 1.36, 0]} rotation={[a.swing, 0, a.spread]}>
                  <B at={[0, -0.1, 0]} size={[0.319, 0.4, 0.46]} color={coat} radius={0.056} />
                  <group position={[0, -0.27, 0]} rotation={[a.elbow, 0, 0]}>
                    <B at={[0, -0.08, 0]} size={[0.311, 0.263, 0.428]} color={coat} radius={0.032} />
                    <B at={[0, -0.184, 0]} size={[0.325, 0.109, 0.44]} color={trim} radius={0.025} />
                    <B at={[0, -0.36, 0]} size={[0.288, 0.287, 0.363]} color={skin} radius={0.06} />
                    {s === -1 && held && (
                      <Palm at={[0, -0.5, 0]} swing={a.swing + a.elbow} spread={a.spread}>
                        <group position={[0, 0.12, 0.14]}>{held}</group>
                      </Palm>
                    )}
                    {s === 1 && m.point > 0.4 && (
                      <B at={[0.06, -0.55, 0]} size={[0.105, 0.23, 0.155]} color={skin} radius={0.032} />
                    )}
                  </group>
                </group>
              );
            })}
            {worn && <group position={[0, 0.66, 0]}>{worn.torso}</group>}
            <group position={[0, 2.035, -m.pop * 0.092]} rotation={[m.pitch, m.headYaw, m.tilt]}>
              <Head who={actor} m={m} frame={frame} />
              {/* The Classic head is this much larger than the Town one. */}
              {worn && <group scale={1.65}>{worn.head}</group>}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
