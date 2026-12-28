import type { Episode } from '../timeline';
import { Glow, sides, seq, rnd } from './shared';
// Moving details use absolute frame time to hold their phase across cuts.
export function Atmosphere({ scene, frame }: { scene: Episode['scene']; frame: number }) {
  const t = frame / 30;
  if (scene === 'roof')
    return (
      <Glow
        at={[-1.735, 3.69, -4.1]}
        size={[0.136, 0.136, 0.136]}
        color={Math.sin(t * 4) > 0 ? '#ffdd95' : '#fd4c6c'}
      />
    );
  if (scene === 'harbor')
    return (
      <>
        <Glow
          at={[-2.07, 4.966, -6.82]}
          size={[0.81, 0.81, 0.037]}
          color={Math.sin(t * 6) > 0 ? '#ffdc94' : '#fcaa26'}
        />
        {seq(3).map((i) => (
          <group key={i} position={[4.5 - ((t * 0.71 + i * 0.742) % 9), 4.91 + i * 0.416, -7.86 - i]}>
            {sides.map((s) => (
              <Glow
                key={s}
                at={[s * 0.131, 0, 0]}
                size={[0.284, 0.063, 0.038]}
                color="#3c5772"
                angle={s * 0.38 * Math.sin(t * 5 + i)}
              />
            ))}
          </group>
        ))}
      </>
    );
  if (scene === 'pines')
    return (
      <>
        {seq(10).map((i) => (
          <Glow
            key={i}
            color={i % 2 ? '#fee49f' : '#ffab3b'}
            size={[0.126, 0.065, 0.066]}
            at={[
              2.32 * Math.sin(i * 2.63 + t * 0.56),
              4.5 - ((i * 1.453 + t * 0.53) % 4.5),
              -4.26 + rnd(i) * 3.02,
            ]}
            angle={i + t * 1.7}
          />
        ))}
      </>
    );
  return null;
}
