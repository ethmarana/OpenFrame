import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, ShaderChunk, type Material, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { scenery } from '../render/light/scenery.ts';
import { texture } from './paint.ts';
import { surfaces, type SurfaceName } from './surfaces.ts';

// Materials follow the mood through the shared scenery values: windows and lamps
// brighten with it and the void mood drains color.
type Shader = WebGLProgramParametersWithUniforms;
const gray = 'vec3(dot(gl_FragColor.rgb, vec3(0.3, 0.55, 0.15)))';
function drained(shader: Shader) {
  // Thin leaves are shaded alike on both sides, so their backs are not dark.
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  shader.uniforms.drain = scenery.drain;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float drain;')
    .replace('#include <fog_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, ${gray} * vec3(0.6, 0.6, 0.63), drain);\n#include <fog_fragment>`);
}
// The piece's color is the light inside instead of the color of the glass.
function litWindow(shader: Shader) {
  drained(shader);
  shader.uniforms.litLevel = scenery.windows;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float litLevel;')
    // Lit glass shows its own light, not what falls on it.
    .replace('#include <color_fragment>', 'diffuseColor.rgb *= 1.0 - 0.8 * min(1.0, litLevel) * step(0.001, vColor.r);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * litLevel * (0.65 + 0.75 * vMapUv.y);');
}
// Ceiling panels, bulbs and screens: always on, brighter where the mood says so.
const shining = (level: number) => (shader: Shader) => {
  shader.uniforms.neon = scenery.neon;
  shader.uniforms.drain = scenery.drain;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float neon, drain;')
    .replace('#include <fog_fragment>', `gl_FragColor.rgb = mix(gl_FragColor.rgb, ${gray}, drain) * neon * ${level.toFixed(2)};\n#include <fog_fragment>`);
};
const kept = new Map<SurfaceName, Material>();
export function material(name: SurfaceName, prints: Texture | null): Material {
  const s = surfaces[name];
  // Prints belong to one place; every other material is shared by all of them.
  if (s.kind === 'print') {
    const m = new MeshStandardMaterial({ map: prints, roughness: s.rough, alphaTest: 0.5 });
    m.onBeforeCompile = drained;
    m.customProgramCacheKey = () => 'place';
    return m;
  }
  if (s.kind === 'screen') {
    const m = new MeshBasicMaterial({ map: prints });
    m.onBeforeCompile = shining(0.95);
    m.customProgramCacheKey = () => 'place-screen';
    return m;
  }
  let m = kept.get(name);
  if (m) return m;
  const map = s.texture ? texture(s.texture) : null;
  if (s.kind === 'glow') {
    m = new MeshBasicMaterial({ vertexColors: true });
    m.onBeforeCompile = shining(1.7);
    m.customProgramCacheKey = () => 'place-glow';
  } else if (s.kind === 'decal') {
    // The strength is in the vertex alpha.
    m = new MeshBasicMaterial({ color: new Color('#120d10'), alphaMap: map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  } else if (s.kind === 'glass') {
    m = new MeshStandardMaterial({ vertexColors: true, roughness: s.rough, transparent: true, opacity: 0.16, depthWrite: false });
    m.onBeforeCompile = drained;
    m.customProgramCacheKey = () => 'place';
  } else {
    m = new MeshStandardMaterial({ vertexColors: true, map, bumpMap: s.bump ? map : null, bumpScale: s.bump ?? 1, ...(s.both && { side: DoubleSide }), ...(s.cut && { alphaTest: 0.4 }), roughness: s.rough, metalness: s.metal ?? 0 });
    m.onBeforeCompile = s.kind === 'lit' ? litWindow : drained;
    m.customProgramCacheKey = () => (s.kind === 'lit' ? 'place-lit' : 'place');
  }
  kept.set(name, m);
  return m;
}
