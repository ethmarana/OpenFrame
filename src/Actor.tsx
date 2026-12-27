import { Block as B } from './Blocks';
import type { Beat, Episode, Shot } from './timeline';
import { pose } from './Movement';

const looks = {
  milo: { coat: '#2460bc', hat: '#ff5627', hair: '#432439', skin: '#ffbd88', trim: '#ffd04a' },
  kit: { coat: '#7442b5', hat: '#08b698', hair: '#2a1937', skin: '#d98859', trim: '#ffda59' },
  avi: { coat: '#de6326', hat: '#804032', hair: '#35212d', skin: '#ffaf75', trim: '#f5d585' },
  luna: { coat: '#50399a', hat: '#a38aff', hair: '#30194c', skin: '#99543f', trim: '#fd92bd' },
  echo: { coat: '#20afa4', hat: '#e6eee3', hair: '#163450', skin: '#fc9240', trim: '#ffb836' },
};
const palette = { mango: '#fd782a', ocean: '#1676de', berry: '#de3264', fern: '#17865a' };
const ink = '#23162d',
  snow = '#fff0cc',
  dark = '#1d3050';
const sides = [-1, 1];
type Cast = Episode['actor'];
type Motion = ReturnType<typeof pose>;
function Helmet({ m, frame }: { m: Motion; frame: number }) {
  const glow = '#63fff0';
  return (
    <>
      <B at={[0, 0, 0]} size={[1.31, 1.04, 1]} color="#e6eee3" radius={0.16} />
      <B at={[0, -0.025, 0.445]} size={[1.2, 0.84, 0.23]} color="#0a243d" radius={0.12} />
      <B at={[0, 0.62, -0.04]} size={[0.06, 0.32, 0.06]} color={dark} />
      <B
        at={[0, 0.8, -0.04]}
        size={[0.17, 0.17, 0.17]}
        color={frame % 30 < 15 ? '#ff6431' : '#ffe773'}
        radius={0.04}
      />
      <B at={[0, -0.17, 0.572]} size={[0.17, 0.045 + 0.1 * m.surprise, 0.02]} color={glow} />
      {sides.map((s) => (
        <group key={s}>
          <B at={[s * 0.68, -0.02, 0]} size={[0.17, 0.45, 0.41]} color="#13aa99" radius={0.045} />
          <B at={[s * 0.76, -0.02, 0]} size={[0.09, 0.29, 0.26]} color="#ffac37" />
          <B
            at={[s * 0.261, 0.064, 0.573]}
            size={[0.12, m.blink ? 0.03 : 0.2 + m.surprise * 0.08, 0.024]}
            radius={0.016}
            color={glow}
          />
          {m.dance > 0 && (
            <B at={[s * 0.094, -0.138, 0.573]} size={[0.042, 0.087, 0.023]} color={glow} />
          )}
          <B at={[s * 0.38, -0.135, 0.57]} size={[0.128, 0.04, 0.02]} color="#ff9459" />
        </group>
      ))}
    </>
  );
}
function Head({ who, m, frame }: { who: Cast; m: Motion; frame: number }) {
  if (who === 'echo') return <Helmet m={m} frame={frame} />;
  const { skin, hair, hat, trim } = looks[who];
  const luna = who === 'luna',
    avi = who === 'avi';
  const excited = m.surprise > 0.05 || m.dance > 0;
  return (
    <>
      {luna && <B at={[0, 0.055, -0.115]} size={[1.4, 1.25, 1.14]} color={hat} radius={0.14} />}
      <B at={[0, 0, 0]} size={[1.16, 0.99, 0.92]} color={skin} radius={0.105} />
      <B at={[0, 0.18, -0.19]} size={[1.23, 0.78, 0.71]} color={hair} radius={0.08} />
      {sides.map((s) => (
        <group key={s}>
          <B at={[s * 0.586, -0.095, 0.016]} size={[0.18, 0.25, 0.25]} color={skin} radius={0.065} />
          <B at={[s * 0.54, 0.18, 0.24]} size={[0.14, 0.42, 0.35]} color={hair} radius={0.035} />
          <B
            at={[s * 0.264, 0.13 + 0.055 * m.surprise, 0.472]}
            size={[0.17, 0.044, 0.033]}
            color={hair}
            turn={[0, 0, s * (0.085 - 0.19 * m.surprise)]}
          />
          <B
            at={[s * 0.25 + m.headYaw * 0.046, -0.045, 0.475]}
            size={[0.116 + 0.025 * m.surprise, m.blink ? 0.031 : 0.18 + 0.05 * m.surprise, 0.049]}
            color={ink}
            radius={0.019}
          />
          {!m.blink && (
            <B
              at={[s * 0.25 - 0.02 + m.headYaw * 0.046, 0.003, 0.503]}
              size={[0.039, 0.045, 0.012]}
              color="#fff9ea"
            />
          )}
          <B at={[s * 0.39, -0.177, 0.46]} size={[0.146, 0.052, 0.025]} color="#f26b62" radius={0.012} />
          {avi && (
            <>
              <B at={[s * 0.585, 0.016, 0.025]} size={[0.19, 0.62, 0.72]} color={hat} radius={0.052} />
              <B at={[s * 0.662, -0.055, 0.025]} size={[0.14, 0.35, 0.45]} color={trim} radius={0.052} />
            </>
          )}
          {luna && (
            <>
              <B
                at={[s * 0.52, 0.688, 0.14]}
                size={[0.3, 0.38, 0.255]}
                turn={[0, 0, s * 0.25]}
                color={hat}
                radius={0.055}
              />
              <B
                at={[s * 0.52, 0.682, 0.273]}
                size={[0.166, 0.23, 0.03]}
                turn={[0, 0, s * 0.25]}
                color={trim}
                radius={0.02}
              />
              <B at={[s * 0.563, -0.15, 0.4]} size={[0.14, 0.65, 0.23]} color={hair} radius={0.03} />
              <B
                at={[s * 0.424, -0.3, 0.46]}
                size={[0.12, 0.023, 0.024]}
                color={ink}
                turn={[0, 0, -s * 0.29]}
              />
            </>
          )}
        </group>
      ))}
      {excited ? (
        <>
          <B
            at={[0, -0.258, 0.474]}
            size={[m.dance ? 0.26 : 0.166, 0.14 + 0.051 * m.surprise, 0.04]}
            color={ink}
            radius={0.034}
          />
          <B at={[0, -0.312, 0.498]} size={[0.093, 0.04, 0.012]} color="#ff8273" />
        </>
      ) : (
        <>
          <B at={[0, -0.26, 0.471]} size={[0.168, 0.036, 0.033]} color={ink} />
          {sides.map((s) => (
            <B key={s} at={[s * 0.093, -0.24, 0.47]} size={[0.036, 0.058, 0.033]} color={ink} />
          ))}
        </>
      )}
      <B
        at={[-0.311, 0.338, 0.45]}
        size={[0.32, 0.205, 0.105]}
        color={hair}
        turn={[0, 0, 0.18]}
        radius={0.032}
      />
      <B at={[0.34, 0.348, 0.445]} size={[0.26, 0.16, 0.107]} color={hair} radius={0.025} />
      {!luna && <B at={[0, 0.548, -0.026]} size={[1.31, 0.39, 1.17]} color={hat} radius={0.104} />}
      {avi ? (
        <>
          <B at={[0, 0.498, -0.02]} size={[1.366, 0.13, 1.214]} color="#392537" />
          {sides.map((s) => (
            <group key={s} position={[s * 0.305, 0.512, 0.56]}>
              <B at={[0, 0, 0]} size={[0.49, 0.355, 0.185]} color={trim} radius={0.064} />
              <B at={[0, 0, 0.064]} size={[0.401, 0.272, 0.11]} color="#146484" radius={0.047} />
              <B
                at={[-0.062, 0, 0.128]}
                size={[0.062, 0.206, 0.016]}
                turn={[0, 0, -0.52]}
                color="#85dbec"
              />
            </group>
          ))}
        </>
      ) : luna ? (
        <B at={[0, 0.46, 0.424]} size={[1.33, 0.238, 0.282]} color={hat} radius={0.076} />
      ) : (
        <>
          <B at={[0, 0.4, 0.49]} size={[1.29, 0.098, 0.57]} color={hat} radius={0.04} />
          <B at={[0, 0.751, -0.05]} size={[0.18, 0.073, 0.18]} color={hat} radius={0.031} />
          <B
            at={[0, 0.585, 0.568]}
            size={[0.157, 0.157, 0.033]}
            color={snow}
            turn={[0, 0, Math.PI / 4]}
          />
        </>
      )}
    </>
  );
}
export function Actor({
  beat,
  actor,
  color = 'original',
}: {
  beat: Beat;
  actor: Cast;
  color?: Shot['color'];
}) {
  const m = pose(beat);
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
            <B
              at={[0, 1.5, 0.02]}
              size={[0.89, 0.178, 0.59]}
              color={avi ? '#ba233c' : trim}
              radius={0.06}
            />
            {robot ? (
              <group position={[0, 1.16, 0.284]}>
                <B at={[0, 0, 0]} size={[0.51, 0.246, 0.048]} color={dark} radius={0.031} />
                {[-1, 0, 1].map((n) => (
                  <B
                    key={n}
                    at={[n * 0.13, 0, 0.036]}
                    size={[0.096, 0.133, 0.028]}
                    color={
                      beat.shot.label.startsWith('1%') ? (n === -1 ? '#ff533c' : '#38556a') : '#68ffe8'
                    }
                  />
                ))}
              </group>
            ) : (
              <>
                <B
                  at={[-0.24, 1.34, 0.32]}
                  size={[0.17, 0.31, 0.06]}
                  color={avi ? '#ba233c' : trim}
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
                    {s === 1 && m.point > 0.4 && (
                      <B at={[0.06, -0.55, 0]} size={[0.105, 0.23, 0.155]} color={skin} radius={0.032} />
                    )}
                  </group>
                </group>
              );
            })}
            <group position={[0, 2.035, -m.pop * 0.092]} rotation={[m.pitch, m.headYaw, m.tilt]}>
              <Head who={actor} m={m} frame={beat.local} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
