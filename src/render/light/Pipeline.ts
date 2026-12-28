import {
  Color,
  DepthTexture,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type IUniform,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import type { Setup } from './moods';
import { SHINING, type Practical } from './practicals';

// Draws the scene in high dynamic range, then adds contact shadows, pools of
// light, shallow focus, glow and grading. Every buffer is rewritten on each
// frame, so a frame never depends on the one before it.

const vertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const space = `
varying vec2 vUv;
uniform sampler2D depthMap;
uniform mat4 unproject, toWorld;
vec3 viewAt(vec2 uv) {
  vec4 p = unproject * vec4(vec3(uv, texture2D(depthMap, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float swirl(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
const shaded = `
uniform sampler2D sceneMap, aoMap;
uniform vec3 lampAt; uniform vec4 others[${SHINING}]; // place and strength of nearby practicals
uniform vec3 pool; // reach, darkness, strength of contact shadows
uniform vec4 lens; // blur strength, end of sharp zone, start of sharp zone, longest blur
vec3 lit(vec2 uv, vec3 view) {
  vec3 color = min(texture2D(sceneMap, uv).rgb, vec3(24.0));
  float ao = pow(texture2D(aoMap, uv).r, pool.z);
  // Contact shadows keep a little of the surface color and spare glowing things.
  float bright = smoothstep(1.0, 2.5, max(color.r, max(color.g, color.b)));
  // Where they are set strong, bright ground takes them in full.
  float spare = 1.0 - smoothstep(1.3, 1.8, pool.z);
  color *= mix(vec3(ao), vec3(1.0), clamp(color * 0.35, 0.0, 0.5) * spare + bright);
  if (pool.x > 0.0 && view.z > -200.0) {
    vec3 at = (toWorld * vec4(view, 1.0)).xyz;
    float inside = 1.0 / (1.0 + pow(distance(at, lampAt) / pool.x, 4.0));
    for (int i = 0; i < ${SHINING}; i++)
      inside = max(inside, others[i].w / (1.0 + pow(distance(at, others[i].xyz) / 2.6, 4.0)));
    color *= mix(mix(pool.y, 1.0, inside), 1.0, max(bright, 0.8 * smoothstep(16.0, 40.0, -view.z)));
  }
  return color;
}
// Radius of blur, in half-size pixels. Far things blur faster than near ones.
float blurAt(float z) {
  float far = max(0.0, z - lens.y), near = max(0.0, lens.z - z);
  // Stars and the moon only soften; blurred further, a point breaks into dots.
  return min(z > 200.0 ? lens.w * 0.3 : lens.w, lens.x * (far + near * 0.6) / (max(z, 0.1) * lens.y));
}
`;
const shaders = {
  // Contact shadows from depth alone, at half size.
  ao: `${space}
  uniform vec2 texel; uniform float focal, reach;
  // Half-size pixels sit between full-size ones; pick one side every time.
  vec3 spot(vec2 uv) { return viewAt((floor(uv / texel + 0.01) + 0.5) * texel); }
  void main() {
    vec3 p = spot(vUv);
    if (p.z < -45.0) { gl_FragColor = vec4(1.0); return; }
    vec3 l = p - spot(vUv - vec2(texel.x, 0.0)), r = spot(vUv + vec2(texel.x, 0.0)) - p;
    vec3 d = p - spot(vUv - vec2(0.0, texel.y)), u = spot(vUv + vec2(0.0, texel.y)) - p;
    vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
    float turn = swirl(gl_FragCoord.xy) * 6.2831853, hidden = 0.0;
    vec2 radius = min(vec2(0.16, 0.09), vec2(focal * 1.7778, focal) * 0.5 * reach / -p.z);
    for (int i = 0; i < 14; i++) {
      float a = float(i) * 2.3999632 + turn, s = (float(i) + 0.5) / 14.0;
      vec3 v = spot(vUv + vec2(cos(a), sin(a)) * radius * s) - p;
      float dd = dot(v, v), f = max(0.0, 1.0 - dd / (reach * reach));
      hidden += f * f * max(0.0, dot(v, n) - 0.012 - 0.0012 * -p.z) / sqrt(dd + 0.0004);
    }
    float ao = clamp(1.0 - hidden * 2.6 / 14.0, 0.0, 1.0);
    gl_FragColor = vec4(mix(ao, 1.0, smoothstep(20.0, 45.0, -p.z)), -p.z, 0.0, 1.0);
  }`,
  // Removes the sampling grain without crossing edges.
  soften: `varying vec2 vUv; uniform sampler2D aoRaw; uniform vec2 texel;
  void main() {
    vec2 mid = texture2D(aoRaw, vUv).rg; float sum = 0.0, all = 0.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      vec2 s = texture2D(aoRaw, vUv + vec2(x, y) * texel).rg;
      float w = exp(-abs(s.g - mid.g) * 14.0) + 0.0001;
      sum += s.r * w; all += w;
    }
    gl_FragColor = vec4(sum / all, 0.0, 0.0, 1.0);
  }`,
  half: `${space}${shaded}
  uniform vec2 texel;
  void main() {
    vec3 sum = vec3(0.0); float all = 0.0, z = -viewAt(vUv).z;
    float blur = blurAt(z);
    for (int i = 0; i < 4; i++) {
      vec2 at = vUv + (vec2(i & 1, i >> 1) - 0.5) * texel;
      vec3 v = viewAt(at), c = lit(at, v);
      // Similar blur only, so sharp edges do not leak; damp lone sparks.
      float w = exp(-abs(blurAt(-v.z) - blur)) / (1.0 + 0.2 * max(c.r, max(c.g, c.b)));
      sum += c * w; all += w;
    }
    gl_FragColor = vec4(sum / all, blur);
  }`,
  focus: `varying vec2 vUv; uniform sampler2D halfMap; uniform vec2 texel;
  void main() {
    vec4 mid = texture2D(halfMap, vUv);
    vec3 sum = mid.rgb; float all = 1.0;
    float reach = max(mid.a, 0.0);
    if (reach > 0.4) for (int i = 0; i < 44; i++) {
      float s = sqrt((float(i) + 0.5) / 44.0) * reach, a = float(i) * 2.3999632;
      vec4 c = texture2D(halfMap, vUv + vec2(cos(a), sin(a)) * s * texel);
      float w = smoothstep(s - 1.0, s + 0.5, c.a + 0.5) * (1.0 + 0.25 * min(6.0, max(c.r, max(c.g, c.b))));
      sum += c.rgb * w; all += w;
    }
    gl_FragColor = vec4(sum / all, mid.a);
  }`,
  down: `varying vec2 vUv; uniform sampler2D from; uniform vec2 texel; uniform float first;
  vec3 pick(vec2 o) {
    vec3 c = texture2D(from, vUv + o * texel).rgb;
    if (first < 0.5) return c;
    float top = max(c.r, max(c.g, c.b));
    float keep = smoothstep(1.3, 2.8, top);
    return min(c, vec3(8.0)) * keep;
  }
  void main() {
    vec3 c = pick(vec2(0.0)) * 4.0 + pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0));
    gl_FragColor = vec4(c / 8.0, 1.0);
  }`,
  up: `varying vec2 vUv; uniform sampler2D from, base; uniform vec2 texel;
  void main() {
    vec3 c = vec3(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
      c += texture2D(from, vUv + vec2(x, y) * texel).rgb * float((2 - abs(x)) * (2 - abs(y)));
    gl_FragColor = vec4(texture2D(base, vUv).rgb + c / 16.0, 1.0);
  }`,
  finish: `${space}${shaded}
  uniform sampler2D focusMap, bloomMap;
  uniform float soften, exposure, bloom, veilSide, saturation, contrast, vignette;
  uniform vec3 veil, shadowTint, lightTint;
  float haze(float x) {
    vec2 q = vec2(x + 0.12, (1.08 - vUv.y) * 1.7);
    float ray = atan(q.x, q.y);
    return exp(-dot(q, q) * 1.5) * (0.72 + 0.16 * sin(ray * 17.0 + 1.0) + 0.12 * sin(ray * 31.0 + 4.0));
  }
  // Filmic curve: soft highlights, firm shadows.
  vec3 film(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  void main() {
    vec3 view = viewAt(vUv);
    float z = -view.z;
    vec4 soft = texture2D(focusMap, vUv);
    vec3 color = mix(lit(vUv, view), soft.rgb, smoothstep(0.35, 1.4, blurAt(z)));
    color += texture2D(bloomMap, vUv).rgb * bloom;
    // Hazy light from the upper corner on the key side, thicker with distance.
    color += veil * mix(haze(vUv.x), haze(1.0 - vUv.x), veilSide) * (0.4 + 0.6 * smoothstep(3.0, 22.0, z));
    color *= exposure;
    // Warm light turns brown skin orange and moonlight turns purple electric.
    // Ease back just those two hues; yellow, red and green keep their color.
    float high = max(color.r, max(color.g, color.b)), low = min(color.r, min(color.g, color.b));
    float span = max(high - low, 0.0001), pure = span / max(high, 0.0001), hue = 0.0;
    if (color.r >= high) hue = smoothstep(0.08, 0.2, (color.g - color.b) / span) * (1.0 - smoothstep(0.21, 0.33, (color.g - color.b) / span));
    else if (color.b >= high) hue = 1.0 - smoothstep(0.55, 1.0, abs(color.r - color.g) / span);
    color = mix(color, vec3(dot(color, vec3(0.3, 0.55, 0.15))), soften * hue * smoothstep(0.55, 1.0, pure));
    vec2 v = (vUv - 0.5) * vec2(0.86, 1.0);
    color *= 1.0 - vignette * smoothstep(0.1, 0.62, dot(v, v) * 1.9);
    color = pow(film(color), vec3(1.0 / 2.2));
    float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(light), color, saturation);
    color = (color - 0.46) * contrast + 0.46;
    color = mix(color + shadowTint * (1.0 - smoothstep(0.0, 0.45, light)) * 0.55, color * lightTint, smoothstep(0.1, 0.8, light));
    // Fixed grain hides bands in skies.
    color += (swirl(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }`,
  // A fisheye lens: distance from the middle of the picture follows the angle.
  bend: `varying vec2 vUv; uniform sampler2D from; uniform vec3 globe; // half the angle seen, half the height drawn, width over height
  void main() {
    vec2 p = (vUv - 0.5) * 2.0 * vec2(globe.z, 1.0);
    float r = max(length(p), 0.0001);
    vec2 at = p / r * tan(r * globe.x) / globe.y;
    vec3 color = texture2D(from, at / vec2(globe.z, 1.0) * 0.5 + 0.5).rgb;
    gl_FragColor = vec4(color * (1.0 - 0.3 * smoothstep(0.75, 1.2, r)), 1.0);
  }`,
};
type Pass = keyof typeof shaders;
const LEVELS = 5;

export class Pipeline {
  private values: Record<string, IUniform> = {};
  private passes = {} as Record<Pass, ShaderMaterial>;
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new Mesh(new PlaneGeometry(2, 2));
  private size = new Vector2();
  private flat: WebGLRenderTarget; // the finished picture before a fisheye lens bends it
  private full: WebGLRenderTarget;
  private halves: WebGLRenderTarget[];
  private downs: WebGLRenderTarget[];
  private ups: WebGLRenderTarget[];

  constructor() {
    const color = { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter };
    this.flat = new WebGLRenderTarget(1, 1, color);
    this.full = new WebGLRenderTarget(1, 1, { ...color, depthBuffer: true, samples: 4 });
    this.full.depthTexture = new DepthTexture(1, 1, FloatType);
    this.full.depthTexture.minFilter = this.full.depthTexture.magFilter = NearestFilter;
    this.halves = [0, 1, 2, 3].map(() => new WebGLRenderTarget(1, 1, color));
    this.downs = Array.from({ length: LEVELS }, () => new WebGLRenderTarget(1, 1, color));
    this.ups = Array.from({ length: LEVELS - 1 }, () => new WebGLRenderTarget(1, 1, color));
    const v = (name: string, value: unknown) => (this.values[name] = { value });
    const [raw, ao, half, focus] = this.halves;
    v('sceneMap', this.full.texture);
    v('depthMap', this.full.depthTexture);
    v('aoRaw', raw.texture);
    v('aoMap', ao.texture);
    v('halfMap', half.texture);
    v('focusMap', focus.texture);
    v('bloomMap', this.ups[0].texture);
    for (const name of ['from', 'base']) v(name, null);
    for (const name of ['unproject', 'toWorld']) v(name, new Matrix4());
    v('pool', [0, 0, 0]);
    v('lens', [0, 0, 0, 0]);
    for (const name of ['focal', 'reach', 'first', 'soften', 'exposure', 'bloom', 'veilSide', 'saturation', 'contrast', 'vignette'])
      v(name, 0);
    for (const name of ['veil', 'shadowTint', 'lightTint']) v(name, new Color());
    v('lampAt', new Vector3());
    v('globe', new Vector3());
    v('others', Array.from({ length: SHINING }, () => new Vector4()));
    v('texel', new Vector2());
    for (const name of Object.keys(shaders) as Pass[]) {
      this.passes[name] = new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: shaders[name],
        // Shared values, so each is set in one place.
        uniforms: this.values,
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
      });
    }
    this.quad.frustumCulled = false;
  }

  // Bending enlarges the middle, so it starts from a larger picture.
  private resize(gl: WebGLRenderer, bent: boolean) {
    const { x, y } = gl.getDrawingBufferSize(new Vector2()).multiplyScalar(bent ? 1.6 : 1).round();
    if (this.size.x === x && this.size.y === y) return;
    this.size.set(x, y);
    this.full.setSize(x, y);
    this.flat.setSize(bent ? x : 1, bent ? y : 1);
    const at = (t: WebGLRenderTarget, k: number) => t.setSize(Math.max(1, x >> k), Math.max(1, y >> k));
    this.halves.forEach((t) => at(t, 1));
    this.downs.forEach((t, i) => at(t, i + 2));
    this.ups.forEach((t, i) => at(t, i + 2));
  }

  private draw(gl: WebGLRenderer, pass: Pass, from: WebGLRenderTarget, to: WebGLRenderTarget | null) {
    this.values.texel.value.set(1 / from.width, 1 / from.height);
    this.quad.material = this.passes[pass];
    // The values are shared between draws of one material.
    this.passes[pass].uniformsNeedUpdate = true;
    gl.setRenderTarget(to);
    gl.render(this.quad, this.camera);
  }

  render(
    gl: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    setup: Setup,
    focus: { near: number; far: number; lamp: Vector3; others: Practical[]; reach: number; small: number; veilSide: number; bend?: number },
  ) {
    const { bend } = focus;
    this.resize(gl, Boolean(bend));
    const set = (name: string, value: unknown) => (this.values[name].value = value);
    const [raw, ao, half, sharp] = this.halves;
    gl.setRenderTarget(this.full);
    gl.render(scene, camera);

    this.values.unproject.value.copy(camera.projectionMatrixInverse);
    this.values.toWorld.value.copy(camera.matrixWorld);
    this.values.lampAt.value.copy(focus.lamp);
    (this.values.others.value as Vector4[]).forEach((v, i) => {
      const p = focus.others[i];
      v.set(...(p?.at ?? [0, 0, 0]), Math.min(1, (p?.power ?? 0) / 6));
    });
    set('focal', (camera as PerspectiveCamera).projectionMatrix.elements[5]);
    set('reach', 0.62 * focus.small); // contact shadows shrink with small characters
    set('pool', [focus.reach, setup.lamp.dark, setup.ao]);
    const pixels = this.size.y / 1920;
    // So wide a lens keeps nearly everything sharp.
    set('lens', [setup.blur * (bend ? 14 : 72) * pixels * focus.small, focus.far, focus.near, 13 * pixels]);
    set('exposure', setup.exposure);
    set('bloom', setup.bloom);
    set('veilSide', focus.veilSide);
    set('saturation', setup.grade.saturation);
    set('soften', setup.grade.soften);
    set('contrast', setup.grade.contrast);
    set('vignette', setup.grade.vignette);
    this.values.veil.value.set(setup.veil.color).multiplyScalar(setup.veil.power);
    // These two are picture colors, applied after the film curve.
    this.values.shadowTint.value.set(setup.grade.shadow).convertLinearToSRGB();
    this.values.lightTint.value.set(setup.grade.light).convertLinearToSRGB();

    this.draw(gl, 'ao', this.full, raw);
    this.draw(gl, 'soften', raw, ao);
    this.draw(gl, 'half', this.full, half);
    this.draw(gl, 'focus', half, sharp);
    let from = sharp;
    this.downs.forEach((to, i) => {
      set('first', i ? 0 : 1);
      set('from', from.texture);
      this.draw(gl, 'down', from, to);
      from = to;
    });
    for (let i = LEVELS - 2; i >= 0; i--) {
      set('from', from.texture);
      set('base', this.downs[i].texture);
      this.draw(gl, 'up', from, this.ups[i]);
      from = this.ups[i];
    }
    this.draw(gl, 'finish', this.full, bend ? this.flat : null);
    if (!bend) return;
    this.values.globe.value.set(bend, 1 / (camera as PerspectiveCamera).projectionMatrix.elements[5], this.size.x / this.size.y);
    set('from', this.flat.texture);
    this.draw(gl, 'bend', this.flat, null);
  }

  dispose() {
    [this.flat, this.full, ...this.halves, ...this.downs, ...this.ups].forEach((t) => t.dispose());
    this.full.depthTexture?.dispose();
    Object.values(this.passes).forEach((p) => p.dispose());
    this.quad.geometry.dispose();
  }
}
