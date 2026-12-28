type Vec = [number, number, number];
export const sides = [-1, 1],
  seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export const rnd = (i: number) => {
  const n = Math.sin(i * 532.345 + 5.9) * 9494;
  return n - Math.floor(n);
};
export function Glow({
  at,
  size,
  color,
  angle = 0,
}: {
  at: Vec;
  size: Vec;
  color: string;
  angle?: number;
}) {
  return (
    <mesh position={at} rotation={[0, 0, angle]}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={color} fog={false} />
    </mesh>
  );
}
export function Sky({
  low,
  high,
  disc,
  fog,
  night = false,
}: {
  low: string;
  high: string;
  disc: string;
  fog: string;
  night?: boolean;
}) {
  return (
    <>
      <color attach="background" args={[high]} />
      <mesh position={[0, 3, -28]}>
        <planeGeometry args={[110, 60]} />
        <shaderMaterial
          uniforms={{ topColor: { value: rgb(high) }, bottomColor: { value: rgb(low) } }}
          vertexShader={
            'varying float h; void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
          }
          fragmentShader={
            'varying float h;uniform vec3 bottomColor;uniform vec3 topColor;void main(){gl_FragColor=vec4(mix(bottomColor,topColor,smoothstep(0.41,0.69,h)),1.);}'
          }
        />
      </mesh>
      <fog attach="fog" args={[fog, night ? 9 : 9.5, night ? 40 : 32]} />
      <hemisphereLight
        args={[night ? '#bdccff' : '#fff9ed', night ? '#d594da' : '#ffd1a2', night ? 1.66 : 1.92]}
      />
      <directionalLight
        position={[-3, 5, 4]}
        intensity={night ? 1.92 : 2.34}
        color={night ? '#cadfff' : '#ffe6c2'}
      />
      <directionalLight
        position={[4, 3, -6]}
        intensity={night ? 2.7 : 1.66}
        color={night ? '#f064c0' : '#ffe4a0'}
      />
      <mesh position={[night ? -2.89 : 3.36, night ? 7.25 : 8.6, -21]}>
        <circleGeometry args={[night ? 1.23 : 1.59, 24]} />
        <meshBasicMaterial color={disc} fog={false} />
      </mesh>
      {!night &&
        [-1, 1].map((s, i) => (
          <group key={s} position={[s * 3.82, 6.64 + i * 0.42, -15]}>
            <Glow at={[0, 0, 0]} size={[4.31, 0.42, 0.45]} color="#ffedce" />
            <Glow at={[s * 0.39, 0.43, 0]} size={[2.18, 0.55, 0.33]} color="#fff6e5" />
          </group>
        ))}
    </>
  );
}
function rgb(s: string) {
  return [1, 3, 5].map((n) => parseInt(s.slice(n, n + 2), 16) / 255);
}
