import { Block as B } from './Blocks';
import type { Episode } from './timeline';
type Vec = [number, number, number];
const sides = [-1, 1],
  seq = (n: number) => Array.from({ length: n }, (_, i) => i);
const rnd = (i: number) => {
  const n = Math.sin(i * 532.345 + 5.9) * 9494;
  return n - Math.floor(n);
};
function Glow({ at, size, color, angle = 0 }: { at: Vec; size: Vec; color: string; angle?: number }) {
  return (
    <mesh position={at} rotation={[0, 0, angle]}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={color} fog={false} />
    </mesh>
  );
}
function Sky({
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
function Pier() {
  return (
    <>
      <Sky low="#ffddae" high="#38ace8" disc="#fff6bd" fog="#c1e5eb" />
      <B at={[0, -0.46, -3]} size={[74, 0.4, 48]} color="#13adc0" />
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
          color={['#e99657', '#eeb778', '#d6864b', '#efae60'][i % 4]}
        />
      ))}
      {sides.map((s) => (
        <group key={s}>
          {seq(5).map((i) => (
            <group position={[s * 1.62, 0, 3 - 2 * i]} key={i}>
              <B at={[0, 0.185, 0]} size={[0.216, 1.41, 0.214]} color="#87463b" />
              <B at={[0, 0.655, 0]} size={[0.244, 0.116, 0.241]} color="#ffdf9f" />
              <B at={[0, 0.88, 0]} size={[0.248, 0.105, 0.261]} color="#ad5a37" />
            </group>
          ))}
          <B at={[s * 1.62, 0.572, -1]} size={[0.1, 0.09, 8]} color="#fff2c5" />
        </group>
      ))}
      <group position={[-2.07, 0, -7.34]}>
        <B at={[0, 0.068, 0]} size={[3.28, 0.64, 2.8]} color="#4d7086" radius={0.14} />
        <B at={[0, 0.403, 0]} size={[3.36, 0.194, 2.81]} color="#589f68" radius={0.07} />
        {seq(5).map((i) => (
          <B
            key={i}
            at={[0, 0.907 + i * 0.782, 0]}
            size={[1.59 - 0.127 * i, 0.793, 1.59 - 0.127 * i]}
            color={i % 2 ? '#eb4b37' : '#fff5da'}
          />
        ))}
        <B at={[0, 0.882, 0.806]} size={[0.46, 0.79, 0.08]} color="#1b4761" />
        <B at={[0, 4.426, 0]} size={[1.526, 0.155, 1.53]} color="#314055" />
        <B at={[0, 4.956, 0]} size={[0.982, 0.938, 0.98]} color="#ffcf4c" />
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
function Valley() {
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
function Roof() {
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
export function ScenicSet({ scene }: { scene: Episode['scene'] }) {
  if (scene === 'pines') return <Valley />;
  if (scene === 'roof') return <Roof />;
  return <Pier />;
}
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
          color={Math.sin(t * 6) > 0 ? '#fff8cd' : '#fcaa26'}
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
