import { useMemo, useEffect } from 'react';
import { CanvasTexture, SRGBColorSpace, RepeatWrapping } from 'three';
import { SetBlock as B } from '../Blocks';
import { sceneryKey, surface } from '../render/light/scenery';
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
const plain = surface('plain', false);
const cream = '#fff5dd';
function useMap(paint: (ctx: CanvasRenderingContext2D) => void, w: number, h: number) {
  const map = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d')!);
    const m = new CanvasTexture(c);
    m.colorSpace = SRGBColorSpace;
    return m;
  }, [paint, w, h]);
  useEffect(() => () => map.dispose(), [map]);
  return map;
}
function bricks(c: CanvasRenderingContext2D) {
  c.fillStyle = '#7d757c';
  c.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++)
    for (let i = -1; i < 4; i++) {
      c.fillStyle = ['#a9a0a0', '#bcb1ae', '#b1a7a6'][Math.abs((i * 13 + row * 7) % 3)];
      c.beginPath();
      c.roundRect(128 * i + (row % 2) * 64 + 3, 64 * row + 3, 122, 58, 13);
      c.fill();
    }
}
function lettering(c: CanvasRenderingContext2D) {
  c.fillStyle = '#ffedb2';
  c.font = '900 112px Arial, sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 5;
  c.strokeStyle = c.fillStyle;
  c.strokeText('BAKERY', 512, 140);
  c.fillText('BAKERY', 512, 140);
}
export function Bakery() {
  const ground = useMap(bricks, 512, 512),
    sign = useMap(lettering, 1024, 200);
  ground.wrapS = ground.wrapT = RepeatWrapping;
  ground.repeat.set(30, 30);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[70, 70]} />
        <meshStandardMaterial onBeforeCompile={plain} customProgramCacheKey={sceneryKey} map={ground} />
      </mesh>
      <group position={[-0.53, 0, -3.9]}>
        {seq(23).map((i) => (
          <B
            key={i}
            at={[0, 0.14 + i * 0.28, -0.4]}
            size={[Math.min(5.5, Math.max(0.2, (6.43 - i * 0.28) * 2.38)), 0.289, 0.8]}
            turn={[-0.065, 0, 0]}
            color="#e0b04e"
            grain="plaster"
          />
        ))}
        {[-1, 1].map((s) => (
          <group key={s}>
            <B
              at={[s * 1.47, 5.32, 0]}
              size={[4.07, 0.29, 1.45]}
              turn={[0, 0, -s * 0.696]}
              color="#a8402c"
              grain="shingle"
            />
            <B at={[s * 2.59, 2.07, 0.055]} size={[0.21, 4.14, 0.21]} color={cream} grain="wood" />
          </group>
        ))}
        <B at={[0, 3.71, 0.13]} size={[4.42, 0.69, 0.16]} radius={0.045} color="#302532" />
        <mesh position={[0, 3.71, 0.218]}>
          <planeGeometry args={[4.05, 0.76]} />
          <meshStandardMaterial map={sign} transparent onBeforeCompile={plain} customProgramCacheKey={sceneryKey} />
        </mesh>
        <B at={[1.03, 1.43, 0.07]} size={[1.57, 2.86, 0.16]} color={cream} />
        <B at={[1.03, 1.37, 0.18]} size={[1.36, 2.74, 0.1]} color="#5f3a86" grain="wood" />
        <B at={[0.56, 1.36, 0.267]} size={[0.13, 0.13, 0.14]} color="#ffbd42" radius={0.04} />
        <B at={[-1.25, 1.55, 0.09]} size={[1.65, 1.63, 0.17]} color={cream} />
        {[-1, 1].map((s) =>
          [-1, 1].map((t) => (
            <B
              key={s + ':' + t}
              at={[-1.25 + s * 0.38, 1.55 + t * 0.37, 0.2]}
              size={[0.716, 0.692, 0.075]}
              color="#5d9cb5"
              lit="window"
              rough={0.18}
            />
          )),
        )}
        {seq(11).map((i) => (
          <B
            key={i}
            at={[(i - 5) * 0.476, 3.02, 0.53]}
            size={[0.477, 0.09, 1.12]}
            turn={[0.32, 0, 0]}
            color={i % 2 ? cream : '#fa3944'}
          />
        ))}
        {[
          [0, 4.63],
          [-1.25, 0.79],
        ].map(([x, y]) => (
          <group key={x} position={[x, y, 0.29]}>
            <B at={[0, 0, 0]} size={[1.36, 0.24, 0.36]} radius={0.025} color="#9c4c1f" />
            {seq(9).map((i) => (
              <mesh key={i} position={[(i - 4) * 0.143, 0.15 + 0.025 * (i % 2), 0.01]} castShadow>
                <sphereGeometry args={[0.084, 10, 8]} />
                <meshStandardMaterial onBeforeCompile={plain} customProgramCacheKey={sceneryKey} color={['#f94045', cream, '#ffd925'][i % 3]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <group position={[-1.91, 0, 0.03]}>
        <B at={[0, 0.56, 0]} size={[1.58, 1.12, 0.73]} radius={0.04} color="#94592e" grain="wood" />
        <B at={[0, 1.12, 0]} size={[1.65, 0.09, 0.81]} radius={0.03} color="#6d3820" grain="wood" />
        {[-0.52, 0, 0.52].map((x) => (
          <group key={x} position={[x, 1.28, 0]}>
            <mesh scale={[1, 0.75, 1.22]} castShadow>
              <sphereGeometry args={[0.231, 24, 16]} />
              <meshStandardMaterial onBeforeCompile={plain} customProgramCacheKey={sceneryKey} color="#ec942e" />
            </mesh>
            {[-1, 0, 1].map((i) => (
              <B
                key={i}
                at={[i * 0.09, 0.157 - Math.abs(i) * 0.012, 0]}
                size={[0.033, 0.027, 0.14]}
                turn={[0, 0.24, -i * 0.3]}
                color="#ffe49f"
                radius={0.012}
              />
            ))}
          </group>
        ))}
      </group>
    </>
  );
}
