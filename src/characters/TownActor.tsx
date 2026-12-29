import { useMemo, type ReactNode } from 'react';
import { Euler, Matrix4, Vector3 } from 'three';
import type { Shot } from '../timeline';
import { Block as B } from '../Blocks';
import { Parts } from '../props/Prop';
import { turnX, turnZ } from '../animation/rig';
import { looks, palette } from './wardrobe';
import { ChefJacket } from './Chef';
import { BuiltArm, BuiltHead, BuiltLeg, BuiltShoe, BuiltTorso, useCloth } from './Built';
import type { FaceExpression, Look } from './look';
import { TownHead } from './TownHead';
import { dinoLook } from '../library/characters';
import { sides, type Cast, type Motion } from './shared';

const unit = 0.485;
type Vec = [number, number, number];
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
  worn?: { torso: ReactNode; head: ReactNode }; // put on, in scene units from the waist and the middle of the head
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
  held,
  worn,
  actor,
  look,
  cloth,
  expression = 'neutral',
  color = 'original',
  open,
}: Props & { cloth?: ReturnType<typeof useCloth> }) {
  const { gait, bounce, altitude, breath } = m;
  const legs = sides.map((d) => m.leg(d));
  // `actor` may be any library id when there is a look, which has its own colors.
  const { skin, trim, coat: own } = looks[look ? 'dino' : actor];
  const coat = color === 'original' ? own : palette[color];
  // An action brings its own face unless the scene has chosen one.
  const shown = expression === 'neutral' ? (m.feeling ?? expression) : expression;
  const extras = (on: 'head' | 'torso') => {
    const parts = look?.extras?.filter((p) => p.on === on);
    return parts?.length ? <group scale={(on === 'head' ? look!.head : 1) / unit}><Parts parts={parts} /></group> : null;
  };
  const baker = actor === 'chef';
  const pant = baker ? '#363d4b' : actor === 'luna' ? '#282540' : '#223451';
  const shoe = baker ? '#19191f' : actor === 'echo' ? '#ff944d' : '#20212b';
  const rise = (bounce + altitude) / unit;
  const stride = Math.abs(gait.foot(1).z - gait.foot(-1).z) / 2 / unit;
  // How far both legs are folded forward from the torso, 0 standing to about 1.6 sitting.
  const lap = Math.max(
    0,
    Math.min(...legs.map(({ top, knee, ankle }) => Math.atan2((knee ?? ankle)[2] - top[2], top[1] - (knee ?? ankle)[1]))) + m.torso[0],
  );
  // A single raised knee pushes a skirt or an apron out, like a stride does.
  const kneeOut = Math.max(0, ...legs.map(({ top, knee }) => (knee ? knee[2] - top[2] : 0))) / unit;
  const sway = Math.max(stride, 1.8 * kneeOut * Math.max(0, 1 - 2 * lap));
  // The legs as the torso sees them, for cloth that has to lie over them.
  const turned = new Matrix4().makeRotationFromEuler(new Euler(...m.torso)).transpose();
  const seen = legs.map(({ top, knee, ankle }) =>
    [top, ...(knee ? [knee] : []), ankle].map(([x, y, z]) => {
      const v = new Vector3(x - m.hip[0], y, z - m.hip[2]).divideScalar(unit);
      v.y -= 2 + rise + breath;
      const at = v.applyMatrix4(turned);
      return [at.x, at.y - 0.989, at.z] as Vec;
    }),
  );
  // The soft shadow lies under the feet, and stretches under a body on the floor.
  const feetAt = (legs[0].foot[2] + legs[1].foot[2]) / 2;
  const down = Math.max(0, Math.min(1, (0.6 - legs[0].top[1]) / 0.3));
  const ends = [m.headOffset[2], ...legs.map((l) => l.foot[2])].map((z) => feetAt + (z - feetAt) * down);
  const [near, far] = [Math.max(...ends), Math.min(...ends)];
  return (
    <group position={[0, 0, gait.z]} scale={unit}>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[m.hip[0] / unit, 0.008 + i * 0.002, (near + far) / 2 / unit]}
          scale={[1.8 - i * 0.311, 0.897 - i * 0.171 + (near - far) * 0.8, 1]}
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
      {legs.map(({ top, knee, ankle, foot, pitch }, n) => {
        // How far a bent leg runs past the knee, so that no notch opens at the corner.
        const lean = (a: Vec, b: Vec) => Math.atan2(b[2] - a[2], a[1] - b[1]);
        const bend = knee ? lean(top, knee) - lean(knee, ankle) : 0;
        const corner = knee ? 0.13 + 0.35 * (1 - Math.cos(bend)) : 0;
        const spans = knee ? ([[top, knee, 'thigh'], [knee, ankle, 'shin']] as const) : ([[top, ankle, 'leg']] as const);
        return (
          <group key={n}>
            {spans.map(([from, to, part]) => {
              const [x, y, z] = from.map((v, i) => (v - to[i]) / unit);
              const [over, under] = { leg: [0.043, 0.043], thigh: [0.01, corner], shin: [0.94 * corner, 0.05] }[part];
              const length = Math.hypot(x, y, z) + over + under;
              const slip = (over - under) / 2;
              const turn: Vec = [Math.atan2(z, y), 0, -Math.asin(x / Math.max(1e-6, Math.hypot(x, y, z)))];
              return (
                <group key={part} position={from.map((v, i) => (v + to[i]) / 2 / unit) as Vec} rotation={turn}>
                  <group position={[0, slip, 0]}>
                    {look && cloth ? (
                      <BuiltLeg look={look} cloth={cloth} length={length} part={part} lap={lap} bend={bend} />
                    ) : (
                      <B at={[0, 0, 0]} size={[0.985, length, 0.983]} color={pant} radius={0.027} />
                    )}
                  </group>
                </group>
              );
            })}
            <group position={foot.map((v) => v / unit) as Vec} rotation={[pitch, 0, 0]}>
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
        position={[m.hip[0] / unit, 2 + rise + breath, m.hip[2] / unit]}
        rotation={m.torso}
      >
        <group position={[0, 0.989, 0]}>
          {look && cloth ? (
            <BuiltTorso look={look} cloth={cloth} legs={seen} stride={sway} lap={lap} rise={(legs[0].top[1] - m.altitude - 2 * unit - bounce) / unit} />
          ) : (
            <Jacket who={actor} coat={coat} label={label} />
          )}
        </group>
        {sides.map((d) => {
          const a = m.arm(d);
          const long = actor === 'echo' || actor === 'avi' || actor === 'luna';
          const cuff = long ? 1.395 : 0.864;
          const angle = a.spread - 0.068 * d;
          // An arm that has to reach further, or less far, gets longer or shorter from
          // the shoulder instead of leaving it. The hand stays where it was sent.
          const way = turnX(turnZ([0, -1, 0], angle), a.swing);
          const give = way.reduce((n, v, i) => n + v * a.shift[i], 0);
          const stretch = (1.981 + give / unit) / 1.981;
          const slide = a.shift.map((v, i) => (v - way[i] * give) / unit);
          return (
            <group
              key={d}
              position={[d * 1.49 + slide[0], 1.538 + slide[1], slide[2]]}
              rotation={[a.swing, 0, angle]}
            >
              <group position={[0, 0.451 * (1 - stretch), 0]} scale={[1, stretch, 1]}>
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
              </group>
            </group>
          );
        })}
        {/* A neck, so no light shows between the head and the shoulders. */}
        <B at={[0, 2.02, -0.02]} size={[0.62, 0.34, 0.6]} color={look?.skin ?? skin} radius={0.05} />
        {held && (
          <group position={m.held.at.map((v) => v / unit) as Vec} rotation={m.held.turn} scale={1 / unit}>
            {held}
          </group>
        )}
        {worn && <group scale={1 / unit}>{worn.torso}</group>}
        {extras('torso')}
        <group position={[0, 2.492, -0.065 * m.pop]} rotation={[m.pitch, m.headYaw, m.tilt]}>
          {look ? (
            <BuiltHead look={look} m={m} open={Math.max(open, m.mouth)} expression={shown} />
          ) : (
            <TownHead who={actor} m={m} frame={frame} open={Math.max(open, m.mouth)} />
          )}
          {worn && <group scale={1 / unit}>{worn.head}</group>}
          {extras('head')}
        </group>
      </group>
    </group>
  );
}
