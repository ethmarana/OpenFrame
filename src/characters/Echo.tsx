import { Block as B } from '../Blocks';
import { dark, sides, type Motion } from './shared';
export const echo = {
  coat: '#20afa4',
  hat: '#e6eee3',
  hair: '#163450',
  skin: '#fc9240',
  trim: '#ffb836',
};
export function EchoHead({ m, frame }: { m: Motion; frame: number }) {
  const glow = '#63fff0';
  return (
    <>
      <B at={[0, 0, 0]} size={[1.31, 1.04, 1]} color={echo.hat} radius={0.16} />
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
