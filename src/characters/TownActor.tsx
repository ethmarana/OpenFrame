import { useMemo, type ReactNode } from 'react';
import type { Shot } from '../timeline';
import { Block as B } from '../Blocks';
import { looks, palette } from './wardrobe';
import { ChefJacket } from './Chef';
import { BuiltArm, BuiltHead, BuiltLeg, BuiltShoe, BuiltTorso, useCloth } from './Built';
import type { FaceExpression, Look } from './look';
import { TownHead } from './TownHead';
import { Palm } from './Palm';
import { dinoLook } from '../library/characters';
import { sides, type Cast, type Motion } from './shared';

const unit = 0.485;
function Jacket({ who, coat, label }: { who: Cast; coat: string; label: string }) {
  const { trim } = looks[who];
  const robot = who === 'echo';
  return (
    <>
      <B at={[0, 0, 0]} size={[1.985, 1.997, 1]} radius={0.038} color={coat} />
      {who === 'chef' ? (
        <ChefJacket />
      ) : (
        <>
          <B at={[0, 0, 0.506]} size={[0.035, 1.92, 0.016]} color="#303341" />
          <B
            at={[0, -0.929, 0]}
            size={[1.989, 0.133, 1.016]}
            radius={0.026}
            color={robot ? '#deded3' : '#25314a'}
          />
          <B
            at={[0, 0.884, 0.005]}
            size={[1.76, 0.269, 1.087]}
            radius={0.073}
            color={who === 'avi' ? '#bf2539' : trim}
          />
          {robot ? (
            <>
              <B at={[0, 0.16, 0.517]} size={[1.25, 0.57, 0.088]} color="#18354a" radius={0.044} />
              {[-1, 0, 1].map((i) => (
                <B
                  key={i}
                  at={[i * 0.319, 0.16, 0.569]}
                  size={[0.24, 0.35, 0.04]}
                  color={label.startsWith('1%') ? (i === -1 ? '#ff573b' : '#3f5766') : '#68ffe8'}
                />
              ))}
            </>
          ) : (
            <>
              <B at={[0.48, 0.303, 0.521]} size={[0.464, 0.311, 0.046]} color={trim} radius={0.016} />
              <B at={[0.48, 0.3, 0.55]} size={[0.242, 0.055, 0.019]} color={coat} />
              {who === 'avi' ? (
                <>
                  <B
                    at={[-0.455, 0.58, 0.575]}
                    size={[0.324, 0.612, 0.078]}
                    color="#bc2639"
                    turn={[0, 0, -0.254]}
                  />
                  <B
                    at={[0, -0.031, 0.551]}
                    size={[0.189, 2.41, 0.064]}
                    turn={[0, 0, -0.769]}
                    color="#532d2a"
                  />
                  <B
                    at={[0.071, 0.044, 0.591]}
                    size={[0.269, 0.239, 0.022]}
                    turn={[0, 0, -0.769]}
                    color="#e49f49"
                  />
                </>
              ) : (
                sides.map((d) => (
                  <B
                    key={d}
                    at={[d * 0.484, -0.517, 0.511]}
                    size={[0.349, 0.04, 0.038]}
                    turn={[0, 0, -0.66 * d]}
                    color={trim}
                  />
                ))
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

type Props = {
  m: Motion;
  frame: number;
  label: string;
  running: boolean;
  held?: ReactNode;
  actor: Cast;
  look?: Look; // a built character; replaces everything drawn for `actor`
  expression?: FaceExpression; // built characters only
  color?: Shot['color'];
  open: number;
};
const Dressed = ({ look, ...rest }: Props & { look: Look }) => {
  const color = rest.color ?? 'original';
  const worn = useMemo(
    () => (color === 'original' ? look : { ...look, top: { ...look.top, color: palette[color], trim: undefined } }),
    [look, color],
  );
  return <Body {...rest} look={worn} cloth={useCloth(worn)} />;
};
export function TownActor(props: Props) {
  const look = props.look ?? (props.actor === 'dino' ? dinoLook : undefined);
  return look ? <Dressed {...props} look={look} /> : <Body {...props} />;
}

function Body({
  m,
  frame,
  label,
  running,
  held,
  actor,
  look,
  cloth,
  expression = 'neutral',
  color = 'original',
  open,
}: Props & { cloth?: ReturnType<typeof useCloth> }) {
  const { gait, bounce, altitude, breath } = m;
  // `actor` may be any library id when there is a look, which has its own colors.
  const { skin, trim, coat: own } = looks[look ? 'dino' : actor];
  const coat = color === 'original' ? own : palette[color];
  const baker = actor === 'chef';
  const pant = baker ? '#363d4b' : actor === 'luna' ? '#282540' : '#223451';
  const shoe = baker ? '#19191f' : actor === 'echo' ? '#ff944d' : '#20212b';
  const rise = (bounce + altitude) / unit;
  const stride = Math.abs(gait.foot(1).z - gait.foot(-1).z) / 2 / unit;
  return (
    <group position={[0, 0, gait.z]} scale={unit}>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.008 + i * 0.002, 0]}
          scale={[1.8 - i * 0.311, 0.897 - i * 0.171, 1]}
        >
          <circleGeometry args={[1, 48]} />
          <meshBasicMaterial
            transparent
            depthWrite={false}
            color="#282137"
            opacity={(1 - altitude) * 0.109}
          />
        </mesh>
      ))}
      {sides.map((d) => {
        const foot = gait.foot(d);
        const fz = foot.z / unit;
        const fy = (foot.y + altitude * 1.1) / unit;
        const length = 2 + rise - fy - 0.245;
        return (
          <group key={d} position={[d * 0.502, 0, 0]}>
            {look && cloth ? (
              <group position={[0, 2 + rise - length / 2, fz * 0.5]} rotation={[-Math.atan2(fz, length), 0, 0]}>
                <BuiltLeg look={look} cloth={cloth} length={Math.hypot(length, fz) + 0.087} />
              </group>
            ) : (
              <B
                at={[0, 2 + rise - length / 2, fz * 0.5]}
                size={[0.985, Math.hypot(length, fz) + 0.087, 0.983]}
                color={pant}
                turn={[-Math.atan2(fz, length), 0, 0]}
                radius={0.027}
              />
            )}
            <group position={[0, fy, fz]}>
              {look ? (
                <BuiltShoe look={look} />
              ) : (
                <>
                  <B at={[0, 0.16, 0.051]} size={[0.987, 0.288, 1.086]} color={shoe} radius={0.056} />
                  <B
                    at={[0, 0.047, 0.056]}
                    size={[0.99, 0.094, 1.095]}
                    color={baker ? '#14151c' : '#f5efda'}
                    radius={0.023}
                  />
                  {!baker && <B at={[0, 0.21, 0.599]} size={[0.438, 0.041, 0.014]} color={trim} />}
                </>
              )}
            </group>
          </group>
        );
      })}
      <group
        position={[0, 2 + rise + breath, 0]}
        rotation={[
          running ? 0.05 : 0,
          0.07 * gait.swing + 0.09 * m.dance * m.pulse,
          0.073 * m.dance * m.pulse,
        ]}
      >
        <group position={[0, 0.989, 0]}>
          {look && cloth ? (
            <BuiltTorso look={look} cloth={cloth} stride={stride} />
          ) : (
            <Jacket who={actor} coat={coat} label={label} />
          )}
        </group>
        {sides.map((d) => {
          const a = m.arm(d);
          const long = actor === 'echo' || actor === 'avi' || actor === 'luna';
          const cuff = long ? 1.395 : 0.864;
          const angle = a.spread - 0.068 * d;
          return (
            <group
              key={d}
              position={[d * 1.49, 1.538, 0]}
              rotation={[a.swing - (running ? 0.185 : 0), 0, angle]}
            >
              {look && cloth ? (
                <BuiltArm look={look} cloth={cloth} side={d} />
              ) : (
                <>
                  <B at={[0, 0.451 - cuff / 2, 0]} size={[0.971, cuff, 0.974]} radius={0.044} color={coat} />
                  <B
                    at={[0, 0.473 - cuff, 0]}
                    size={[0.977, 0.09, 0.981]}
                    color={baker ? '#e3ded7' : trim}
                    radius={0.025}
                  />
                  <B
                    at={[0, -0.54 - cuff / 2, 0]}
                    size={[0.951, 1.98 - cuff, 0.953]}
                    color={skin}
                    radius={0.048}
                  />
                </>
              )}
              {d === -1 && held && (
                <Palm at={[0, -1.5, 0]} swing={a.swing - (running ? 0.185 : 0)} spread={angle}>
                  <group position={[0, 0.4, 0.3]} scale={1 / unit}>
                    {held}
                  </group>
                </Palm>
              )}
            </group>
          );
        })}
        <group position={[0, 2.492, -0.065 * m.pop]} rotation={[m.pitch, m.headYaw, m.tilt]}>
          {look ? (
            <BuiltHead look={look} m={m} open={open} expression={expression} />
          ) : (
            <TownHead who={actor} m={m} frame={frame} open={open} />
          )}
        </group>
      </group>
    </group>
  );
}
