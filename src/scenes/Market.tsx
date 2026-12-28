import { SetBlock as B, rnd, seq } from './shared';

function House({
  x,
  z,
  h,
  paint,
  roof,
  wall = 'brick',
}: {
  x: number;
  z: number;
  h: number;
  paint: string;
  roof: string;
  wall?: 'brick' | 'plaster';
}) {
  return (
    <group position={[x, 0, z]}>
      <B at={[0, h / 2, 0]} size={[3.3, h, 2.4]} color={paint} grain={wall} />
      <B at={[0, h - 0.12, 0]} size={[3.5, 0.2, 2.6]} color="#efe3cc" grain="wood" />
      {[-1, 1].map((s) => (
        <B
          key={s}
          at={[0, h + 0.56, s * 0.71]}
          size={[3.75, 0.16, 1.95]}
          color={roof}
          grain="shingle"
          turn={[s * 0.62, 0, 0]}
        />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <B key={i} at={[0, h + 0.13 + i * 0.25, 0]} size={[3.28, 0.26, 2.1 - i * 0.62]} color={paint} grain={wall} />
      ))}
      <B at={[-0.95, h + 1.05, -0.3]} size={[0.46, 1.1, 0.5]} color="#8c5648" grain="brick" />
      <B at={[-0.95, h + 1.63, -0.3]} size={[0.56, 0.12, 0.6]} color="#d9cdb8" />
      <B at={[0, 0.85, 1.24]} size={[2.48, 1.7, 0.1]} color="#29516e" lit="window" rough={0.18} />
      {[-1.2, -0.42, 0.42, 1.2].map((i) => (
        <B key={i} at={[i, 0.85, 1.31]} size={[0.11, 1.75, 0.08]} color="#efe3cc" grain="wood" />
      ))}
      <B at={[0, 0.2, 1.31]} size={[2.5, 0.42, 0.1]} color={roof} grain="wood" />
      {[-0.84, 0.84].map((i) => (
        <group key={i} position={[i, h - 1.19, 1.24]}>
          <B at={[0, 0, 0]} size={[0.75, 1.16, 0.13]} color="#f3e9d4" />
          <B at={[0, 0, 0.06]} size={[0.6, 1.0, 0.08]} color="#3b6f92" lit="window" rough={0.18} />
          <B at={[0, 0.06, 0.12]} size={[0.62, 0.06, 0.07]} color="#f3e9d4" />
          <B at={[0, 0, 0.12]} size={[0.05, 1.02, 0.07]} color="#f3e9d4" />
          <B at={[0, -0.62, 0.12]} size={[0.92, 0.1, 0.28]} color="#f3e9d4" />
          {[-1, 1].map((s) => (
            <B key={s} at={[s * 0.5, 0, 0.03]} size={[0.24, 1.16, 0.09]} color={roof} grain="wood" />
          ))}
        </group>
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <B
          key={i}
          at={[(i - 4) * 0.34, 1.91, 1.49]}
          size={[0.34, 0.1, 0.8]}
          color={i % 2 ? '#f6ead0' : roof}
          turn={[0.32, 0, 0]}
        />
      ))}
    </group>
  );
}

// An old street lamp. Moods decide how brightly it burns.
function Lamp({ x, z }: { x: number; z: number }) {
  const iron = '#23262e';
  return (
    <group position={[x, 0, z]}>
      <B at={[0, 0.2, 0]} size={[0.3, 0.4, 0.3]} color={iron} radius={0.04} rough={0.5} />
      <B at={[0, 1.65, 0]} size={[0.11, 3, 0.11]} color={iron} radius={0.03} rough={0.5} />
      <B at={[0, 3.12, 0]} size={[0.3, 0.07, 0.3]} color={iron} rough={0.5} />
      <B at={[0, 3.38, 0]} size={[0.27, 0.46, 0.27]} color="#ffe2a6" lit="lamp" />
      {[-1, 1].map((s) => (
        <group key={s}>
          <B at={[s * 0.15, 3.38, 0.15]} size={[0.035, 0.48, 0.035]} color={iron} />
          <B at={[s * 0.15, 3.38, -0.15]} size={[0.035, 0.48, 0.035]} color={iron} />
        </group>
      ))}
      <B at={[0, 3.66, 0]} size={[0.44, 0.1, 0.44]} color={iron} radius={0.03} rough={0.5} />
      <B at={[0, 3.78, 0]} size={[0.24, 0.16, 0.24]} color={iron} radius={0.04} rough={0.5} />
    </group>
  );
}

function Tree({ x, z, h }: { x: number; z: number; h: number }) {
  return (
    <group position={[x, 0, z]}>
      <B at={[0, 0.8, 0]} size={[0.22, 1.6, 0.22]} color="#6a4431" grain="wood" />
      <B at={[0, 1.55, 0]} size={[1.39, 0.85, 1.29]} color="#2c7a45" radius={0.3} grain="leaves" />
      <B at={[-0.16, 2, 0.04]} size={[1.26, h, 1.12]} color="#4b9a48" radius={0.28} grain="leaves" />
      <B at={[-0.2, 2 + h / 2, 0]} size={[0.84, 0.59, 0.87]} color="#79b545" radius={0.2} grain="leaves" />
    </group>
  );
}

const paving = '#c9b797';
export function Market() {
  return (
    <>
      <B at={[0, -0.11, -4]} size={[60, 0.18, 60]} color="#6fa045" grain="grass" />
      <B at={[0, -0.06, -4]} size={[4.3, 0.12, 39]} color={paving} grain="paving" />
      {[-1, 1].map((s) => (
        <group key={s}>
          <B at={[s * 2.12, 0.05, -4]} size={[0.22, 0.14, 39]} color="#d8cdb8" grain="plaster" radius={0.03} />
        </group>
      ))}
      <House x={-3.15} z={-6.6} h={4.4} paint="#c9704f" roof="#4d5568" />
      <House x={3.4} z={-6.2} h={4.9} paint="#e3b861" roof="#2f6f72" wall="plaster" />
      <House x={0.22} z={-10.6} h={3.9} paint="#7fb0ae" roof="#a24f45" wall="plaster" />
      <House x={-7.2} z={-7.4} h={5} paint="#b9a58c" roof="#5a4a52" />
      <House x={7.4} z={-7.2} h={4.2} paint="#a85e4c" roof="#46506a" />
      {[-2.05, 2.05].map((x, i) => (
        <Lamp key={x} x={x} z={-3.1 - i * 1.6} />
      ))}
      {/* A tree line closes the view behind the houses. */}
      {seq(17).map((i) => (
        <B
          key={i}
          at={[(i - 8) * 2.6, 1.6 + rnd(i), -17 - 3 * rnd(i + 9)]}
          size={[3.4, 4.6 + 2.6 * rnd(i + 30), 2.6]}
          color={i % 2 ? '#4c8a4c' : '#39754a'}
          radius={0.9}
          grain="leaves"
        />
      ))}
      <Tree x={-2.55} z={-2.1} h={1.2} />
      <Tree x={2.52} z={-3.24} h={1.53} />
      <Tree x={1.37} z={-6.13} h={0.8} />
      <Tree x={-1.52} z={-7.2} h={0.87} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 2.55, 0, -1]}>
          <B at={[0, 0.27, 0]} size={[0.77, 0.55, 8]} color="#3f8a49" radius={0.12} grain="leaves" />
          {Array.from({ length: 10 }, (_, i) => (
            <B
              key={i}
              at={[-s * 0.21, 0.55, i * 0.68 - 3.52]}
              size={[0.17, 0.19, 0.19]}
              color={i % 2 ? '#f7d653' : '#ee6f76'}
            />
          ))}
        </group>
      ))}
    </>
  );
}
