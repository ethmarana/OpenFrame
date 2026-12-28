import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, Color } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';

// Values every scenery material shares. Light sets them for each frame, so a
// mood can turn on windows or drain color without touching the sets.
export const scenery = {
  windows: { value: 0 },
  neon: { value: 1 },
  drain: { value: 0 },
};

// Surfaces, painted once as small tiling pictures: gray is unchanged color.
const N = 256;
const hash = (x: number, y: number, s: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const mod = (a: number, n: number) => ((a % n) + n) % n;
// Smooth noise that repeats every `cells`.
function noise(u: number, v: number, cx: number, cy: number, seed: number) {
  const x = u * cx,
    y = v * cy,
    i = Math.floor(x),
    j = Math.floor(y);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const fx = ease(x - i),
    fy = ease(y - j);
  const at = (a: number, b: number) => hash(mod(i + a, cx), mod(j + b, cy), seed);
  return (
    (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
  );
}
const cloudy = (u: number, v: number, c: number, seed: number) =>
  0.5 * noise(u, v, c, c, seed) + 0.3 * noise(u, v, c * 2, c * 2, seed + 1) + 0.2 * noise(u, v, c * 4, c * 4, seed + 2);
// Courses of blocks with sunken joints.
function courses(u: number, v: number, across: number, rows: number, joint: number, spread: number) {
  const row = Math.floor(v * rows);
  const x = u * across + (row % 2) * 0.5;
  const fx = x - Math.floor(x),
    fy = v * rows - row;
  const edge = Math.min(Math.min(fx, 1 - fx) * (rows / across), Math.min(fy, 1 - fy));
  if (edge < joint) return 0.3;
  return 0.5 + spread * (hash(mod(Math.floor(x), across), row, 3) - 0.5) + 0.1 * (cloudy(u, v, 16, 9) - 0.5);
}
const painters = {
  plain: () => 0.5,
  plaster: (u: number, v: number) => 0.5 + 0.2 * (cloudy(u, v, 6, 1) - 0.5) + 0.07 * (hash(u * N, v * N, 2) - 0.5),
  wood: (u: number, v: number) => {
    const bend = 0.05 * noise(u, v, 3, 2, 4);
    const line = noise(u, v + bend, 2, 40, 5);
    return 0.5 + 0.2 * (line - 0.5) + 0.1 * (noise(u, v, 3, 100, 6) - 0.5);
  },
  brick: (u: number, v: number) => courses(u, v, 4, 10, 0.09, 0.3),
  shingle: (u: number, v: number) => courses(u, v, 5, 8, 0.05, 0.22) + 0.16 * (v * 8 - Math.floor(v * 8) - 0.5),
  paving: (u: number, v: number) => courses(u, v, 3, 5, 0.035, 0.14),
  asphalt: (u: number, v: number) =>
    0.5 + 0.22 * (cloudy(u, v, 5, 7) - 0.5) + 0.2 * (hash(u * N, v * N, 8) - 0.5),
  grass: (u: number, v: number) =>
    0.5 + 0.34 * (cloudy(u, v, 5, 10) - 0.5) + 0.26 * (noise(u, v, 90, 46, 11) - 0.5),
  leaves: (u: number, v: number) => {
    // Overlapping round leaves: the nearest one wins and darkens to its edge.
    let best = 0;
    for (const [cells, seed] of [
      [13, 12],
      [17, 14],
    ]) {
      const x = u * cells,
        y = v * cells;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const a = Math.floor(x) + i,
            b = Math.floor(y) + j,
            [p, q] = [mod(a, cells), mod(b, cells)];
          const d = Math.hypot(a + hash(p, q, seed) - x, b + hash(p, q, seed + 1) - y);
          best = Math.max(best, (1 - d * 1.15) * (0.55 + 0.45 * hash(p, q, seed + 2)));
        }
    }
    return 0.22 + 0.5 * best + 0.12 * (cloudy(u, v, 4, 18) - 0.5);
  },
};
export type Grain = keyof typeof painters;
// [size of one tile in world units, depth of the relief]
const tile: Record<Grain, [number, number]> = {
  plain: [1, 0],
  plaster: [2.4, 0.02],
  wood: [1.3, 0.016],
  brick: [1.5, 0.05],
  shingle: [1.6, 0.05],
  paving: [2.6, 0.035],
  asphalt: [2.2, 0.014],
  grass: [2, 0.025],
  leaves: [1.5, 0.12],
};
const painted = new Map<Grain, DataTexture>();
function texture(grain: Grain) {
  let map = painted.get(grain);
  if (!map) {
    const data = new Uint8Array(N * N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++)
        data[y * N + x] = Math.round(255 * Math.min(1, Math.max(0, painters[grain](x / N, y / N))));
    map = new DataTexture(data, N, N, RedFormat);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.magFilter = LinearFilter;
    map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 8;
    map.needsUpdate = true;
    painted.set(grain, map);
  }
  return map;
}

export type Lit = 'window' | 'lamp';
const warm = { window: new Color('#ff9f40'), lamp: new Color('#ff9836') };
// Adds a surface, lit windows and color loss to a standard material. Every
// variation is a uniform, so all scenery shares one shader program.
export function surface(grain: Grain, along: boolean, lit?: Lit) {
  return (shader: WebGLProgramParametersWithUniforms) => {
    const [size, relief] = tile[grain];
    Object.assign(shader.uniforms, {
      grainMap: { value: texture(grain) },
      grainSize: { value: 1 / size },
      grainRelief: { value: relief },
      grainAlong: { value: along ? 1 : 0 },
      litColor: { value: lit ? warm[lit] : new Color(0, 0, 0) },
      litLamp: { value: lit === 'lamp' ? 1 : 0 },
      litLevel: scenery.windows,
      drain: scenery.drain,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec3 vFacing; varying vec3 vPlace;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSpot = position; vFacing = normal; vPlace = modelMatrix[3].xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSpot; varying vec3 vFacing; varying vec3 vPlace;
        uniform sampler2D grainMap; uniform float grainSize, grainRelief, grainAlong, litLevel, drain;
        uniform vec3 litColor; uniform float litLamp;
        float litShape(float y) { return litLamp > 0.5 ? 1.8 : 0.55 + 0.45 * smoothstep(-0.6, 0.6, y); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 side = abs(vFacing);
        // Offsetting by the block's own place keeps neighbours from matching.
        vec3 spot = vSpot + vPlace * 0.37;
        vec2 tileAt = side.y > max(side.x, side.z) ? spot.xz : side.x > side.z ? spot.zy : spot.xy;
        if (grainAlong > 0.5) tileAt = tileAt.yx;
        float grain = texture2D(grainMap, tileAt * grainSize).r;
        diffuseColor.rgb *= pow(grain * 2.0, 1.5);
        // Lit glass shows its own light, not what falls on it.
        diffuseColor.rgb *= 1.0 - 0.85 * min(1.0, litLevel) * step(0.001, litColor.r);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
          float hx = dFdx(grain) * grainRelief, hy = dFdy(grain) * grainRelief;
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          vec3 slope = sign(det) * (hx * r1 + hy * r2);
          normal = normalize(abs(det) * normal + slope);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Not every window is lit, and none are equally bright.
        float home = fract(sin(dot(floor(vPlace * 7.0), vec3(12.99, 78.23, 37.72))) * 43758.5);
        // Rooms are brightest near the top, where their own lamps hang.
        totalEmissiveRadiance += litColor * litLevel * (0.25 + 0.75 * (litLamp > 0.5 ? 1.0 : smoothstep(0.3, 0.75, home))) * litShape(vSpot.y);`,
      )
      .replace(
        '#include <fog_fragment>',
        `gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(0.6, 0.6, 0.63), litColor.r > 0.0 ? pow(drain, 4.0) : drain);
        #include <fog_fragment>`,
      );
  };
}
export const sceneryKey = () => 'scenery';

// Unlit signs and city lights, brighter than white so they bloom.
export function neon(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, { neon: scenery.neon, drain: scenery.drain });
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float neon, drain;')
    .replace(
      '#include <fog_fragment>',
      `gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(0.3, 0.55, 0.15))), drain) * neon;
      #include <fog_fragment>`,
    );
}
export const neonKey = () => 'neon';
