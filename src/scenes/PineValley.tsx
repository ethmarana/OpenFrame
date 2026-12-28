import { Block as B } from '../Blocks';
import { Sky, sides, seq, rnd } from './shared';
export function PineValley() {
  return (
    <>
      <Sky low="#faca9b" high="#60add2" fog="#b0dcce" disc="#fff2b5" />
      <B at={[0, -0.155, -4]} size={[45, 0.3, 36]} color="#6dad6a" />
      <B at={[0, -0.074, -1]} size={[3.87, 0.145, 13]} color="#daa568" />
      <B at={[0, -0.025, -11]} size={[20, 0.06, 10.94]} color="#56bbb0" />
      {seq(5).map((i) => (
        <group key={i} position={[(i - 2) * 3.71, 0, -17 + Math.sin(i)]}>
          {seq(7).map((j) => (
            <B
              key={j}
              at={[0, 0.58 + j * (i % 2 ? 1.13 : 0.75), 0]}
              size={[(7 - j) * 0.89, 1.18, (7 - j) * 0.88]}
              color={j > 4 ? '#fff6dc' : i % 2 ? '#3c7382' : '#2a545b'}
            />
          ))}
        </group>
      ))}
      {sides.map((s) => (
        <group key={s}>
          {seq(8).map((i) => (
            <group
              key={i}
              position={[s * (2.3 + rnd(i + 2 * s) * 1.16), 0, 1.65 - i * 1.09]}
              scale={0.79 + rnd(i + 12 * s) * 0.55}
            >
              <B at={[0, 0.81, 0]} size={[0.31, 1.74, 0.37]} color="#804433" />
              {[0, 1, 2, 3].map((j) => (
                <B
                  key={j}
                  at={[0, 1.65 + j * 0.631, 0]}
                  size={[1.89 - j * 0.45, 0.81, 1.85 - j * 0.44]}
                  color={['#116156', '#16816b', '#279a67', '#7ab54a'][j]}
                />
              ))}
            </group>
          ))}
          {seq(16).map((i) => (
            <group key={i} position={[s * (1.67 + 0.49 * rnd(i)), 0, 2.46 - 0.52 * i]}>
              <B at={[0, 0.096, 0]} size={[0.4, 0.29, 0.47]} color={i % 2 ? '#247759' : '#47994a'} />
              <B at={[0, 0.263, 0]} size={[0.125, 0.159, 0.146]} color={i % 3 ? '#ffd252' : '#ff6d37'} />
            </group>
          ))}
        </group>
      ))}
      <group position={[1.454, 0, -3.39]}>
        <B at={[0, 0.96, 0]} size={[0.146, 1.92, 0.16]} color="#773f33" />
        <B at={[0, 1.59, 0.111]} size={[1.13, 0.588, 0.146]} color="#b6562d" />
        <B at={[0, 1.59, 0.195]} size={[0.6, 0.088, 0.036]} color="#fff0bb" />
        {sides.map((s) => (
          <B
            key={s}
            at={[0.226, 1.59 + s * 0.092, 0.193]}
            size={[0.32, 0.087, 0.035]}
            turn={[0, 0, -s * 0.72]}
            color="#fff0bb"
          />
        ))}
      </group>
    </>
  );
}
