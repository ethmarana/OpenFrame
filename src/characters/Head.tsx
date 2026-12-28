import { Block as B } from '../Blocks';
import { EchoHead } from './Echo';
import { LunaSide, LunaHat } from './Luna';
import { AviSide, AviHat } from './Avi';
import { looks } from './wardrobe';
import { sides, ink, snow, type Cast, type Motion } from './shared';
export function Head({ who, m, frame }: { who: Cast; m: Motion; frame: number }) {
  if (who === 'echo') return <EchoHead m={m} frame={frame} />;
  const { skin, hair, hat } = looks[who];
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
          {avi && <AviSide s={s} />}
          {luna && <LunaSide s={s} />}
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
        <AviHat />
      ) : luna ? (
        <LunaHat />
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
