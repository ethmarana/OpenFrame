import { SetBlock as B } from '../Blocks';
import { sides, seq, rnd } from './shared';
export function PineValley() {
  return (
    <>
      <B at={[0, -0.155, -4]} size={[60, 0.3, 60]} color="#5f9150" grain="grass" />
      <B at={[0, -0.074, -1]} size={[3.87, 0.145, 22]} color="#a88558" grain="asphalt" />
      <B at={[0, -0.025, -11]} size={[26, 0.06, 10.94]} color="#3f8f95" rough={0.25} />
      {seq(5).map((i) => (
        <group key={i} position={[(i - 2) * 3.71, 0, -17 + Math.sin(i)]}>
          {seq(7).map((j) => (
            <B
              key={j}
              at={[0, 0.58 + j * (i % 2 ? 1.13 : 0.75), 0]}
              size={[(7 - j) * 0.89, 1.18, (7 - j) * 0.88]}
              color={j > 4 ? '#f3efe6' : i % 2 ? '#4a6c7a' : '#3a5a64'} grain="plaster"
            />
          ))}
        </group>
      ))}
      {sides.map((s) => (
        <group key={s}>
          {seq(8).map((i) => (
            <group
              key={i}
              position={[s * (2.65 + rnd(i + 2 * s) * 1.3), 0, 1.65 - i * 1.09]}
              scale={0.79 + rnd(i + 12 * s) * 0.55}
            >
              <B at={[0, 0.81, 0]} size={[0.31, 1.74, 0.37]} color="#6a4030" grain="wood" />
              {[0, 1, 2, 3].map((j) => (
                <B
                  key={j}
                  at={[0, 1.65 + j * 0.631, 0]}
                  size={[1.89 - j * 0.45, 0.81, 1.85 - j * 0.44]}
                  color={['#1d5a45', '#256e4c', '#3a8450', '#68a048'][j]}
                  grain="leaves"
                  radius={0.16}
                />
              ))}
            </group>
          ))}
          {seq(16).map((i) => (
            <group key={i} position={[s * (1.67 + 0.49 * rnd(i)), 0, 2.46 - 0.52 * i]}>
              <B at={[0, 0.096, 0]} size={[0.4, 0.29, 0.47]} color={i % 2 ? '#2d6b48' : '#478a45'} grain="leaves" radius={0.08} />
              <B at={[0, 0.263, 0]} size={[0.125, 0.159, 0.146]} color={i % 3 ? '#ffd252' : '#ff6d37'} />
            </group>
          ))}
        </group>
      ))}
      <group position={[1.454, 0, -3.39]}>
        <B at={[0, 0.96, 0]} size={[0.146, 1.92, 0.16]} color="#6d4433" grain="wood" />
        <B at={[0, 1.59, 0.111]} size={[1.13, 0.588, 0.146]} color="#9c5a34" grain="wood" />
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
