import { useEffect, useMemo } from 'react';
import { BackSide, Color, ShaderMaterial, Vector3 } from 'three';
import type { Setup } from './moods';

// The whole sky on one large sphere: gradient, clouds, stars and the sun or moon.
const vertex = `varying vec3 vWay;
void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fragment = `
varying vec3 vWay;
uniform vec3 high, low, disc, discWay;
uniform float cloud, stars, discPower, glow;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float puffs(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
void main() {
  vec3 way = normalize(vWay);
  float up = max(way.y, 0.0);
  vec3 color = mix(low, high, smoothstep(0.0, 0.42, up));
  float away = acos(clamp(dot(way, discWay), -1.0, 1.0));
  color += disc * glow * (0.5 * exp(-away * 5.0) + 0.6 * exp(-away * 16.0)) * discPower;
  float body = smoothstep(0.044, 0.041, away) * discPower;
  float face = 0.86 + 0.28 * (puffs(way.xy * 48.0) - 0.5);
  color = mix(color, disc * (glow > 0.5 ? 5.0 : 1.1 * face), body);
  vec2 cell = floor(way.xy * 190.0), at = fract(way.xy * 190.0) - 0.5;
  float star = step(0.985, hash(cell)) * smoothstep(0.42, 0.0, length(at)) * (0.4 + 1.6 * hash(cell + 7.0));
  color += vec3(0.8, 0.88, 1.0) * star * stars * smoothstep(0.06, 0.3, up) * (1.0 - body);
  // Wide soft banks, lit from above.
  vec2 p = vec2(atan(way.x, -way.z) * 3.4, up * 8.5 / (0.55 + up));
  float n = puffs(p), above = puffs(p + vec2(-0.12, 0.26));
  float cover = smoothstep(0.66 - 0.3 * cloud, 0.86 - 0.22 * cloud, n) * smoothstep(0.02, 0.16, up) * min(1.0, cloud * 1.4);
  vec3 lit = mix(low, vec3(max(low.r, max(low.g, low.b))), 0.6) * (0.92 + 1.1 * clamp(n - above + 0.12, 0.0, 0.5));
  color = mix(color, lit, cover * 0.85);
  gl_FragColor = vec4(color, 1.0);
}`;

export function Sky({ sky }: { sky: Setup['sky'] }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        side: BackSide,
        depthWrite: false,
        uniforms: {
          high: { value: new Color(sky.high) },
          low: { value: new Color(sky.low) },
          disc: { value: new Color(sky.disc ?? '#000000') },
          discPower: { value: sky.disc ? 1 : 0 },
          discWay: { value: new Vector3(-0.13, 0.27, -1).normalize() },
          glow: { value: sky.sun ? 1 : sky.stars ? 0.1 : 0.35 },
          cloud: { value: sky.cloud },
          stars: { value: sky.stars },
        },
      }),
    [sky],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[300, 32, 20]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
