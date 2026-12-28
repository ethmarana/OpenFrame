import { Block as B } from '../Blocks';
import { Sky, Glow, sides, seq, rnd } from './shared';
export function NightSkyline() {
  return (
    <>
      <Sky low="#f079ac" high="#101447" disc="#fff2c3" fog="#714d9d" night />
      {seq(41).map((i) => (
        <Glow
          key={i}
          at={[rnd(i) * 14 - 7, 3.86 + rnd(i + 50) * 6.6, -18]}
          size={[0.046, 0.047, 0.04]}
          color={i % 4 ? '#f5daee' : '#8addff'}
        />
      ))}
      {seq(10).map((i) => {
        const h = 1.52 + rnd(i + 43) * 3 + (i === 6 ? 1.43 : 0);
        return (
          <group key={i} position={[(i - 4.5) * 1.52, 0, -10 + 1.66 * Math.sin(i * 3.72)]}>
            <B
              at={[0, h / 2 - 1, 0]}
              size={[1.403, h + 2, 1.5]}
              color={['#16204b', '#2d275e', '#202763'][i % 3]}
            />
            <B at={[0, h + 0.213, 0]} size={[0.785, 0.45, 1]} color="#171e49" />
            <Glow
              at={[0, h - 0.109, 0.758]}
              size={[1.395, 0.055, 0.055]}
              color={i % 2 ? '#ff6895' : '#47dbff'}
            />
            {seq(Math.floor(h / 0.474)).map((j) => (
              <group key={j}>
                {sides.map((s) => (
                  <Glow
                    key={s}
                    at={[s * 0.313, h - 0.43 - j * 0.472, 0.755]}
                    size={[0.393, 0.183, 0.026]}
                    color={
                      ['#4ad7ff', '#536bc3', '#fec482', '#bc85f2'][Math.floor(rnd(i * 12 + j + s) * 4)]
                    }
                  />
                ))}
              </group>
            ))}
          </group>
        );
      })}
      <B at={[0, -0.175, 0]} size={[15, 0.34, 12]} color="#383460" />
      {seq(10).map((n) => (
        <B key={n} at={[0, 0, -4.76 + n]} size={[11.9, 0.002, 0.03]} color="#231f4c" />
      ))}
      <B at={[0, 0.37, -4.26]} size={[12, 0.8, 0.496]} color="#342557" />
      <Glow at={[0, 0.791, -4]} size={[12, 0.06, 0.049]} color="#fd82bd" />
      <B at={[-1.735, 1.82, -4.1]} size={[0.092, 3.64, 0.092]} color="#202049" />
      {seq(3).map((i) => (
        <B
          key={i}
          at={[-1.735, 3.23 - i * 0.22, -4.1]}
          size={[0.71 + i * 0.22, 0.055, 0.055]}
          color="#181849"
        />
      ))}
      {sides.map((s) => (
        <group key={s}>
          <Glow at={[1.179 * s, 0.002, -0.4]} size={[0.064, 0.008, 2.38]} color="#53f1ff" />
          <Glow at={[0, 0.002, -0.41 + s * 1.17]} size={[2.391, 0.008, 0.064]} color="#55e3ed" />
          <Glow at={[1.703 * s, 0.002, 0]} size={[0.048, 0.008, 7.35]} color="#bc78fe" />
        </group>
      ))}
    </>
  );
}
