import { SetBlock as B } from '../Blocks';
import { sides, seq, rnd } from './shared';
export function LighthousePier() {
  return (
    <>
      <B at={[0, -0.46, -3]} size={[160, 0.4, 120]} color="#1489a0" rough={0.22} />
      {seq(34).map((i) => (
        <B
          key={i}
          at={[(rnd(i) - 0.5) * 19, -0.25, -2 - 15 * rnd(i + 34)]}
          size={[0.49 + 1.8 * rnd(i + 70), 0.034, 0.126]}
          color={i % 3 ? '#6edacd' : '#bcf6df'}
        />
      ))}
      {seq(19).map((i) => (
        <B
          key={i}
          at={[0, -0.053, 4 - i * 0.54]}
          size={[3.52, 0.105, 0.52]}
          color={['#a8754c', '#b98a5c', '#99683f', '#b07f50'][i % 4]}
          grain="wood"
        />
      ))}
      {sides.map((s) => (
        <group key={s}>
          {seq(5).map((i) => (
            <group position={[s * 1.62, 0, 3 - 2 * i]} key={i}>
              <B at={[0, 0.185, 0]} size={[0.216, 1.41, 0.214]} color="#6f4636" grain="wood" />
              <B at={[0, 0.655, 0]} size={[0.244, 0.116, 0.241]} color="#ffdf9f" />
              <B at={[0, 0.88, 0]} size={[0.248, 0.105, 0.261]} color="#ad5a37" />
            </group>
          ))}
          <B at={[s * 1.62, 0.572, -1]} size={[0.1, 0.09, 8]} color="#e8dcbc" grain="wood" />
        </group>
      ))}
      <group position={[-2.07, 0, -7.34]}>
        <B at={[0, 0.068, 0]} size={[3.28, 0.64, 2.8]} color="#6d7f8a" radius={0.14} grain="plaster" />
        <B at={[0, 0.403, 0]} size={[3.36, 0.194, 2.81]} color="#4f8f55" radius={0.07} grain="grass" />
        {seq(5).map((i) => (
          <B
            key={i}
            at={[0, 0.907 + i * 0.782, 0]}
            size={[1.59 - 0.127 * i, 0.793, 1.59 - 0.127 * i]}
            color={i % 2 ? '#d2452f' : '#f2e9d6'}
            grain="plaster"
          />
        ))}
        <B at={[0, 0.882, 0.806]} size={[0.46, 0.79, 0.08]} color="#1b4761" />
        <B at={[0, 4.426, 0]} size={[1.526, 0.155, 1.53]} color="#314055" />
        <B at={[0, 4.956, 0]} size={[0.982, 0.938, 0.98]} color="#ffcf4c" lit="lamp" />
        {sides.map((s) => (
          <B key={s} at={[0.505 * s, 4.927, 0.493]} size={[0.089, 0.979, 0.106]} color="#354260" />
        ))}
        <B at={[0, 5.44, 0]} size={[1.49, 0.13, 1.49]} color="#a53630" />
        <B at={[0, 5.622, 0]} size={[1.05, 0.29, 1.05]} color="#ef5932" />
        <B at={[0, 5.896, 0]} size={[0.57, 0.273, 0.572]} color="#ed5536" />
        <B at={[0, 6.28, 0]} size={[0.062, 0.58, 0.061]} color="#28405e" />
      </group>
      <group position={[2.65, -0.16, -9.44]}>
        <B at={[0, 0, 0]} size={[2.47, 0.45, 0.75]} color="#cc372b" />
        <B at={[0, 0.24, 0]} size={[2.65, 0.12, 0.94]} color="#ffe8b4" />
        <B at={[0, 1.5, 0]} size={[0.084, 3.12, 0.084]} color="#733c2e" />
        {seq(6).map((i) => (
          <B
            key={i}
            at={[(6 - i) * 0.103, 0.607 + i * 0.383, 0]}
            size={[(6 - i) * 0.195, 0.387, 0.091]}
            color={i === 2 ? '#f4ab2c' : '#fffadb'}
          />
        ))}
      </group>
    </>
  );
}
