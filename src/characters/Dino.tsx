import { useEffect, useMemo } from 'react';
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, RepeatWrapping, Shape, SRGBColorSpace } from 'three';
import { Block as B } from '../Blocks';
import { rnd, sides } from './shared';

// The main character: a teenage boy with messy black hair, a green shirt and a
// dinosaur hat. Everything is modeled here from scratch.
export const dino = {
  coat: '#43a83c',
  hat: '#5fb52c',
  hair: '#0c0b0f',
  skin: '#f3c7a0',
  trim: '#2f7f31',
};
const spike = '#123f3a';

type Vec = [number, number, number];
const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
function mesh(points: number[], uvs: number[] | null, index: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  if (uvs) g.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Angle 0 is the front. The rim sits high over the face and hangs in a ragged
// flap behind the ears.
function rim(angle: number) {
  const a = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const flap = smooth(1.55, 1.95, a);
  const rag = 0.045 * Math.abs(((a * 3.2) % 1) * 2 - 1);
  return 0.315 - 0.05 * Math.sin(Math.min(a, Math.PI / 2)) - flap * (0.34 + rag);
}
// Up is 0 at the rim and 1 at the crown.
function shell(angle: number, up: number, grow = 0): Vec {
  const low = rim(angle);
  const y = low + (1.1 - low) * Math.sin((up * Math.PI) / 2);
  const r = Math.pow(Math.max(0, Math.cos((up * Math.PI) / 2)), 0.62) * 0.765 + grow;
  const front = Math.max(0, Math.cos(angle));
  // The snout pushes forward and narrows a little.
  return [Math.sin(angle) * r * (1 - 0.06 * front), y + grow, Math.cos(angle) * r * (1 + 0.13 * front * (1 - up)) - 0.03];
}
function dome() {
  const around = 72,
    tall = 22;
  const p: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= tall; j++)
    for (let i = 0; i <= around; i++) {
      p.push(...shell((i / around) * Math.PI * 2 - Math.PI, j / tall));
      uv.push(i / around, j / tall);
    }
  for (let j = 0; j < tall; j++)
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i,
        b = a + around + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return mesh(p, uv, index);
}

// Mottled felt: darker at the rim, brighter on top. Seeded, so it never flickers.
function felt() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const shade = g.createLinearGradient(0, 256, 0, 0);
  shade.addColorStop(0, '#142b0a');
  shade.addColorStop(0.035, '#1f4410');
  shade.addColorStop(0.05, '#3d7a1b');
  shade.addColorStop(0.1, '#4c9423');
  shade.addColorStop(0.45, '#69bd31');
  shade.addColorStop(1, '#7fd03f');
  g.fillStyle = shade;
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rnd(i) > 0.5 ? 'rgba(190,240,110,0.13)' : 'rgba(20,70,10,0.13)';
    const s = 1.5 + 3.5 * rnd(i + 9000);
    g.fillRect(rnd(i + 3000) * 512, rnd(i + 6000) * 256, s, s);
  }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  return map;
}

// One pointed lock per row, bent along its length: [angle, height, length, width, flare, sweep]
function locks(rows: number[][]) {
  const p: number[] = [],
    index: number[] = [];
  const rings = 6,
    ring = 5;
  for (const [angle, top, length, width, flare, sweep] of rows) {
    const base = p.length / 3;
    for (let j = 0; j <= rings; j++) {
      const u = j / rings;
      const a = angle + sweep * u * u;
      const r = 0.6 + flare * u * u;
      const w = width * (j === rings ? 0.02 : Math.pow(1 - u, 0.75));
      const [sin, cos] = [Math.sin(a), Math.cos(a)];
      for (let k = 0; k < ring; k++) {
        const t = (k / ring) * Math.PI * 2;
        const side = Math.cos(t) * w,
          out = Math.sin(t) * w * 0.5;
        p.push(sin * (r + out) + cos * side, top - length * u, cos * (r + out) - sin * side);
      }
    }
    for (let j = 0; j < rings; j++)
      for (let k = 0; k < ring; k++) {
        const a = base + j * ring + k,
          b = base + j * ring + ((k + 1) % ring);
        index.push(a, a + ring, b, b, a + ring, b + ring);
      }
  }
  return mesh(p, null, index);
}
function messy() {
  const rows: number[][] = [];
  // Uneven tufts poke out between the teeth, then puff out around the ears and back.
  for (let i = 0; i < 11; i++) {
    const a = -0.95 + i * 0.19;
    rows.push([a, 0.42, 0.22 + 0.11 * rnd(i + 2), 0.13, 0.12, (rnd(i + 40) - 0.4) * 0.5]);
  }
  for (let layer = 0; layer < 2; layer++)
    for (let i = 0; i < 26; i++) {
      const n = i + layer * 200;
      const a = 0.98 + ((i + layer * 0.5) / 26) * (Math.PI * 2 - 1.96);
      const back = smooth(0.95, 2.1, Math.min(a, Math.PI * 2 - a));
      rows.push([
        a + (rnd(n) - 0.5) * 0.16,
        0.45 - 0.41 * back - layer * 0.04,
        0.29 - 0.05 * back + 0.09 * rnd(n + 70),
        0.16,
        0.13 + 0.15 * rnd(n + 110),
        (rnd(n + 150) - 0.5) * 0.9,
      ]);
    }
  return locks(rows);
}

const triangle = (points: [number, number][]) => {
  const s = new Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
};
const bevel = { bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 };
const tooth = triangle([
  [-0.135, 0.035],
  [0.135, 0.035],
  [0.012, -0.2],
  [-0.012, -0.2],
]);
// Ragged plates down the middle: [how far over the crown, height, width]
const plates = [
  [0.46, 0.4, 0.3],
  [0.72, 0.54, 0.32],
  [1, 0.6, 0.34],
  [1.28, 0.48, 0.31],
  [1.54, 0.34, 0.27],
].map(([over, tall, wide]) => {
  const back = over > 1;
  const [, y, z] = shell(back ? Math.PI : 0, back ? 2 - over : over);
  return {
    at: [0, y, z] as Vec,
    lean: (over - 1) * 1.15,
    shape: triangle([
      [-wide / 2, -0.12],
      [wide / 2, -0.12],
      [wide / 2 + 0.01, tall * 0.42],
      [wide * 0.2, tall * 0.62],
      [wide * 0.3, tall],
      [-wide * 0.36, tall * 0.52],
    ]),
  };
});

export function DinoHat() {
  const parts = useMemo(() => ({ dome: dome(), hair: messy(), map: felt() }), []);
  useEffect(() => () => Object.values(parts).forEach((x) => x.dispose()), [parts]);
  return (
    <>
      <mesh castShadow receiveShadow geometry={parts.hair}>
        <meshLambertMaterial color={dino.hair} flatShading side={2} />
      </mesh>
      <mesh castShadow receiveShadow geometry={parts.dome}>
        <meshStandardMaterial map={parts.map} roughness={0.95} side={2} />
      </mesh>
      {plates.map(({ at, lean, shape }, i) => (
        <group key={i} position={at} rotation={[lean, 0, 0]}>
          <mesh castShadow receiveShadow position={[-0.045, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <extrudeGeometry args={[shape, { depth: 0.09, ...bevel }]} />
            <meshStandardMaterial color={spike} roughness={0.8} flatShading />
          </mesh>
        </group>
      ))}
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i - 2.5) * 0.375;
        const [x, y, z] = shell(a, 0);
        return (
          <mesh
            key={i}
            castShadow
            position={[x * 0.975, y, z * 0.975]}
            rotation={[0, a, 0]}
            scale={1 - 0.05 * Math.abs(i - 2.5)}
          >
            <extrudeGeometry args={[tooth, { depth: 0.035, ...bevel }]} />
            <meshStandardMaterial color="#efe8d6" roughness={0.6} />
          </mesh>
        );
      })}
      {sides.map((d) => {
        const a = d * 1.02;
        const [x, y, z] = shell(a, 0.3, 0.004);
        return (
          <group key={d} position={[x, y, z]} rotation={[-0.2, a, 0]}>
            <mesh scale={[0.125, 0.165, 0.055]}>
              <sphereGeometry args={[1, 32, 20]} />
              <meshStandardMaterial color="#0c0c0e" roughness={0.25} />
            </mesh>
            <mesh position={[0, -0.055, 0.05]} scale={[0.034, 0.056, 0.012]}>
              <sphereGeometry args={[1, 16, 12]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

export function DinoShirt() {
  return (
    <>
      <B at={[0, 0.965, 0.01]} size={[1.06, 0.1, 1.05]} radius={0.04} color={dino.trim} />
      <B at={[0, -0.955, 0]} size={[2.0, 0.075, 1.016]} radius={0.02} color={dino.trim} />
    </>
  );
}
