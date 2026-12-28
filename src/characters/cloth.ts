import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Matrix4, RepeatWrapping, Shape, SRGBColorSpace, Vector3 } from 'three';
import { rnd } from './shared.ts';
import type { Look } from './look.ts';

// Painted fabric. One tile covers one rig unit (an arm's width) and repeats.
export const TILE = 256;
type Pattern = Look['top']['pattern'];
export const shade = (color: string, k: number) => {
  const c = new Color(color);
  return '#' + (k < 1 ? c.multiplyScalar(k) : c.lerp(new Color('#ffffff'), k - 1)).getHexString();
};

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, points = 5, inner = 0.45) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2,
      k = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath();
  g.fill();
}

function tile(color: string, pattern: Pattern, accent: string) {
  const [c, g] = canvas(TILE, TILE);
  g.fillStyle = color;
  g.fillRect(0, 0, TILE, TILE);
  g.fillStyle = accent;
  g.strokeStyle = accent;
  if (pattern === 'plaid') {
    // Two bands each way, crossing darker, with a thin accent line.
    const dark = shade(color, 0.42);
    for (const at of [0, 128]) {
      g.globalAlpha = 0.5;
      g.fillStyle = dark;
      g.fillRect(at + 16, 0, 52, TILE);
      g.fillRect(0, at + 16, TILE, 52);
      g.globalAlpha = 0.75;
      g.fillStyle = accent;
      g.fillRect(at + 96, 0, 6, TILE);
      g.fillRect(0, at + 96, TILE, 6);
    }
    g.globalAlpha = 1;
  } else if (pattern === 'stripes') for (const y of [24, 152]) g.fillRect(0, y, TILE, 56);
  else if (pattern === 'dots')
    for (const [x, y] of [[64, 64], [192, 192]]) {
      g.beginPath();
      g.arc(x, y, 21, 0, 7);
      g.fill();
    }
  else if (pattern === 'stars')
    for (const [x, y, r] of [[56, 60, 25], [190, 110, 17], [96, 196, 15], [218, 222, 22]]) star(g, x, y, r);
  else if (pattern === 'knit') {
    g.lineWidth = 3;
    g.strokeStyle = shade(color, 0.72);
    for (let x = 0; x < TILE; x += 32)
      for (let y = 0; y < TILE; y += 16) {
        g.beginPath();
        g.moveTo(x + 2, y);
        g.lineTo(x + 16, y + 12);
        g.lineTo(x + 30, y);
        g.stroke();
      }
  }
  else if (pattern === 'crinkle') {
    // Gauzy cotton: soft uneven creases that run down the cloth.
    for (let i = 0; i < 46; i++) {
      const x = (i + 0.7 * rnd(i + 70)) * (TILE / 46);
      g.strokeStyle = i % 2 ? shade(color, 0.8) : shade(color, 1.4);
      g.globalAlpha = 0.25 + 0.4 * rnd(i + 90);
      g.lineWidth = 1.5 + 2 * rnd(i + 110);
      g.beginPath();
      for (let y = 0; y <= TILE; y += 16) g.lineTo(x + 2.2 * Math.sin((y / TILE) * Math.PI * 2 * (1 + (i % 3)) + i), y);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  // Woven grain keeps large flat areas from looking like plastic.
  const denim = pattern === 'denim';
  for (let i = 0; i < 2600; i++) {
    const light = rnd(i) > 0.5;
    g.fillStyle = (light ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + (denim ? 0.075 : 0.055) + ')';
    const x = Math.floor(rnd(i + 5000) * TILE),
      y = Math.floor(rnd(i + 9000) * TILE);
    if (denim) for (let k = 0; k < 6; k++) g.fillRect((x + k) % TILE, (y + k) % TILE, 1.6, 1.6);
    else g.fillRect(x, y, i % 2 ? 7 : 1.6, i % 2 ? 1.6 : 7);
  }
  return c;
}
function finish(c: HTMLCanvasElement, repeat = false) {
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  if (repeat) map.wrapS = map.wrapT = RepeatWrapping;
  return map;
}
export const fabric = (color: string, pattern: Pattern, accent: string) => finish(tile(color, pattern, accent), true);

const PX = 256; // per rig unit on the shirt front
// Front and back of the torso, side by side, each two units square.
export function torsoTexture({ top, skin }: Look) {
  const [c, g] = canvas(PX * 4, PX * 2);
  const open = top.style === 'blazer' || top.style === 'jacket' || top.style === 'vest';
  const cloth = g.createPattern(tile(top.color, top.pattern, top.accent), 'repeat')!;
  const under = g.createPattern(tile(top.inner, 'plain', top.accent), 'repeat')!;
  g.fillStyle = open ? under : cloth;
  g.fillRect(0, 0, PX * 2, PX * 2);
  g.fillStyle = cloth;
  g.fillRect(PX * 2, 0, PX * 2, PX * 2);
  const seam = shade(top.color, 0.62);
  const trim = top.trim ?? shade(top.color, 0.75);
  g.lineCap = 'round';
  const stitch = (points: number[], width = 3, color = seam, dash: number[] = []) => {
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.setLineDash(dash);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
    g.setLineDash([]);
  };
  const button = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = shade(color, 0.6);
    g.beginPath();
    g.arc(x + 1, y + 2, r + 1.5, 0, 7);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.fillStyle = shade(color, 0.5);
    for (const d of [-1, 1]) g.fillRect(x + d * r * 0.35 - 1, y - 1, 2.4, 2.4);
  };
  if (top.style === 'sundress') {
    // Straps, scalloped neckline and gathering at the drawstring.
    g.fillStyle = skin;
    for (const x of [0, 512]) {
      g.fillRect(x, 0, 62, 148);
      g.fillRect(x + 450, 0, 62, 148);
      g.beginPath();
      g.moveTo(x + 99, 0);
      for (let i = 0; i <= 314; i++) {
        const t = i / 314;
        g.lineTo(x + 99 + i, 110 + 70 * Math.sin(t * Math.PI) + 5 * Math.sin(32 * Math.PI * t));
      }
      g.lineTo(x + 413, 0);
      g.fill();
    }
    // Gathered toward a drawstring down the front.
    for (let y = 192; y < 318; y += 11)
      for (const d of [-1, 1]) {
        const reach = 60 + 90 * rnd(y + d);
        stitch([256 + d * 6, y, 256 + d * reach * 0.5, y - 9 - 4 * rnd(y), 256 + d * reach, y - 24], 2.5 + 2 * rnd(y + 3), shade(top.color, y % 2 ? 0.78 : 0.87));
      }
    stitch([250, 184, 254, 330], 4, shade(top.color, 0.72));
    stitch([262, 184, 258, 330], 4, shade(top.color, 0.72));
  }
  if (top.style === 'tee' || top.style === 'sweater' || open) {
    // Neckline under the chin.
    g.beginPath();
    g.ellipse(256, -8, 150, 46, 0, 0, Math.PI);
    g.lineWidth = 15;
    g.strokeStyle = open ? shade(top.inner, 0.82) : trim;
    if (top.style !== 'blazer') g.stroke();
  }
  // A shoulder yoke across the back.
  if (top.style === 'shirt' || top.style === 'jacket') stitch([512, 96, 1024, 96], 3, seam);
  if (top.style === 'shirt' || top.style === 'blazer') {
    const base = open ? top.inner : top.color;
    stitch([242, 0, 242, 512], 3, shade(base, 0.72));
    stitch([270, 0, 270, 512], 3, shade(base, 0.72));
    if (top.neck !== 'tie') for (let y = 78; y < 500; y += 88) button(256, y, 7, open ? '#d8d2c4' : trim);
  }
  if (top.style === 'shirt') {
    g.fillStyle = cloth;
    g.fillRect(336, 138, 92, 104);
    stitch([336, 138, 428, 138, 428, 222, 382, 242, 336, 222, 336, 138], 3);
    stitch([336, 160, 428, 160], 3);
  }
  if (top.style === 'sweater')
    for (let x = 6; x < 1024; x += 13) stitch([x, 470, x, 512], 5, trim);
  if (top.style === 'hoodie') {
    g.fillStyle = shade(top.color, 0.9);
    g.beginPath();
    [[136, 340], [376, 340], [430, 440], [430, 488], [82, 488], [82, 440]].forEach(([x, y]) => g.lineTo(x, y));
    g.fill();
    stitch([136, 340, 376, 340, 430, 440, 430, 488, 82, 488, 82, 440, 136, 340], 4);
    for (let x = 6; x < 1024; x += 13) stitch([x, 494, x, 512], 5, trim);
  }
  const ink = top.accent;
  g.fillStyle = ink;
  g.strokeStyle = ink;
  g.lineJoin = 'round';
  const [x, y] = [256, top.style === 'hoodie' ? 208 : 236];
  if (top.print === 'star') {
    star(g, x, y, 104);
    g.fillStyle = top.color;
    star(g, x, y, 70);
    g.fillStyle = ink;
    star(g, x, y, 46);
  } else if (top.print === 'heart') {
    g.beginPath();
    g.moveTo(x, y + 88);
    g.bezierCurveTo(x - 172, y - 22, x - 86, y - 128, x, y - 44);
    g.bezierCurveTo(x + 86, y - 128, x + 172, y - 22, x, y + 88);
    g.fill();
  } else if (top.print === 'bolt') {
    g.beginPath();
    [[30, -122], [-66, 18], [-8, 18], [-34, 122], [70, -28], [10, -28], [46, -122]].forEach(([a, b]) => g.lineTo(x + a, y + b));
    g.fill();
  } else if (top.print === 'flower') {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.beginPath();
      g.ellipse(x + 52 * Math.cos(a), y + 52 * Math.sin(a), 44, 29, a, 0, 7);
      g.fill();
    }
    g.fillStyle = trim;
    g.beginPath();
    g.arc(x, y, 27, 0, 7);
    g.fill();
  } else if (top.print === 'planet') {
    // The ring passes behind the planet, then in front with a gap around it.
    const ring = (from: number, to: number, width: number, color: string) => {
      g.beginPath();
      g.ellipse(x, y, 126, 34, -0.35, from, to);
      g.lineWidth = width;
      g.strokeStyle = color;
      g.stroke();
    };
    ring(0, 7, 13, ink);
    g.beginPath();
    g.arc(x, y, 72, 0, 7);
    g.fill();
    ring(0.25, Math.PI - 0.25, 27, top.color);
    ring(0, Math.PI, 13, ink);
    star(g, x + 106, y - 76, 19, 4, 0.32);
    star(g, x - 100, y - 62, 13, 4, 0.32);
  } else if (top.print === 'smile') {
    g.beginPath();
    g.arc(x, y, 88, 0, 7);
    g.fill();
    g.fillStyle = g.strokeStyle = shade(top.color, 0.6);
    for (const d of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + d * 30, y - 22, 9, 17, 0, 0, 7);
      g.fill();
    }
    g.lineWidth = 11;
    g.beginPath();
    g.arc(x, y + 6, 46, 0.35, Math.PI - 0.35);
    g.stroke();
  } else if (top.print === 'band') {
    g.fillRect(0, 170, 1024, 82);
    g.fillStyle = trim;
    g.fillRect(0, 150, 1024, 12);
    g.fillRect(0, 260, 1024, 12);
  } else if (top.print === 'text' && top.text) {
    // The same words on the back, like a team shirt.
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.min(230, 620 / top.text.length);
    g.font = '900 ' + size + 'px "Arial Black", "Helvetica Neue", Arial, sans-serif';
    for (const at of [256, 768]) {
      g.lineWidth = size * 0.1;
      g.strokeStyle = trim;
      g.strokeText(top.text, at, y, 400);
      g.fillText(top.text, at, y, 400);
    }
  }
  return finish(c);
}

// A box with rounded edges whose width follows `wide(v)`, v from 0 at the bottom
// to 1 at the top. Group 0 is the front and back, group 1 the rest.
export function slab(w: number, h: number, d: number, radius: number, wide: (v: number) => number = () => 1, rows = 1, panels = false) {
  const p: number[] = [],
    n: number[] = [],
    uv: number[] = [],
    front: number[] = [],
    rest: number[] = [];
  const bend = 3;
  // Heights with their inset from the rounded top and bottom edges.
  const levels: [y: number, inset: number, ny: number][] = [];
  for (let i = 0; i <= bend; i++) {
    const t = (i / bend) * (Math.PI / 2);
    levels.push([-h / 2 + radius * (1 - Math.cos(t)), radius * (1 - Math.sin(t)), -Math.cos(t)]);
  }
  for (let i = 1; i < rows; i++) levels.push([-h / 2 + radius + ((h - 2 * radius) * i) / rows, 0, 0]);
  for (let i = bend; i >= 0; i--) {
    const t = (i / bend) * (Math.PI / 2);
    levels.push([h / 2 - radius * (1 - Math.cos(t)), radius * (1 - Math.sin(t)), Math.cos(t)]);
  }
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2; // 0 front, 1 right, 2 back, 3 left
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    const start = p.length / 3;
    const half = side % 2 ? d / 2 : w / 2,
      deep = side % 2 ? w / 2 : d / 2;
    const cols: [along: number, out: number, na: number, no: number][] = [];
    for (let i = 0; i <= 2; i++) {
      const t = -Math.PI / 4 + (i / 2) * (Math.PI / 4);
      cols.push([-half + radius * (1 + Math.sin(t)), deep - radius * (1 - Math.cos(t)), Math.sin(t), Math.cos(t)]);
    }
    for (let i = 0; i <= 2; i++) {
      const t = (i / 2) * (Math.PI / 4);
      cols.push([half - radius * (1 - Math.sin(t)), deep - radius * (1 - Math.cos(t)), Math.sin(t), Math.cos(t)]);
    }
    for (const [y, inset, ny] of levels) {
      const k = wide((y + h / 2) / h),
        flat = Math.sqrt(1 - ny * ny);
      for (const [along, out, na, no] of cols) {
        const l = along - inset * na,
          o = out - inset * no;
        const x = l * cos + o * sin,
          z = -l * sin + o * cos;
        p.push(x * k, y, z);
        n.push((na * cos + no * sin) * flat, ny, (-na * sin + no * cos) * flat);
        if (panels && side % 2 === 0) uv.push(side / 4 + (0.5 + l / w) / 2, 0.5 + y / h);
        else uv.push(l, y);
      }
    }
    const wideCount = cols.length;
    const list = side % 2 ? rest : front;
    for (let j = 0; j < levels.length - 1; j++)
      for (let i = 0; i < wideCount - 1; i++) {
        const q = start + j * wideCount + i,
          r = q + wideCount;
        list.push(q, q + 1, r, r, q + 1, r + 1);
      }
  }
  for (const s of [-1, 1]) {
    const start = p.length / 3;
    const k = wide(s < 0 ? 0 : 1);
    for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      const [px, pz] = [x * (w / 2 - radius) * k, z * (d / 2 - radius)];
      p.push(px, (s * h) / 2, pz);
      n.push(0, s, 0);
      uv.push(px, pz);
    }
    if (s > 0) rest.push(start, start + 1, start + 2, start, start + 2, start + 3);
    else rest.push(start, start + 2, start + 1, start, start + 3, start + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex([...front, ...rest]);
  if (panels) {
    g.addGroup(0, front.length, 0);
    g.addGroup(front.length, rest.length, 1);
  }
  return g;
}

const pleat = [0, 0.7, 1, 0.55];
// How far each row of a tiered skirt stands out: two gathered tiers, one over the other.
const tiers = [0, 0, 0, 0, 0.015, 0.05, 0.09, 0.14, 0, 0, 0, 0, 0.015, 0.045, 0.08, 0.11, 0.14];
const scallops = (a: number) => 0.23 * Math.cos(18 * a) - 0.36;

// Pleated cloth hanging from the waist. The hem is wider than the waist.
export function skirtMesh(length: number, flare: number, ruffles = false) {
  const p: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const pleats = 36,
    around = pleats * 4,
    rows = ruffles ? 16 : 6;
  for (let j = 0; j <= rows + 1; j++)
    for (let i = 0; i <= around; i++) {
      const u = Math.min(1, j / rows);
      const a = (i / around) * Math.PI * 2;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      // A rounded rectangle that fits around the hips.
      const box = Math.pow(Math.pow(Math.abs(s), 7) + Math.pow(Math.abs(c), 7), -1 / 7);
      const fold = pleat[i % 4] * 0.05 * (0.25 + 0.75 * u);
      const inside = j > rows ? -0.07 : 0; // turn the hem under
      const tier = ruffles ? tiers[Math.min(j, rows)] : 0;
      const scallop = tier * scallops(a);
      const out = 1 + flare * u + tier;
      p.push(s * box * (1.015 + inside) * (1 + flare * 0.42 * u + tier * 0.46) + s * fold, -length * u + scallop, c * box * (0.52 + inside) * out + c * fold);
      uv.push((i / around) * 6, -length * u);
    }
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i,
        b = a + around + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.userData.around = around + 1;
  g.computeVertexNormals();
  return g;
}

// Lays a hanging skirt over raised legs, so that no knee comes through. Each leg is
// a line of parts from hip to ankle in the skirt's space, half a unit thick.
export function layOver(g: BufferGeometry, rest: Float32Array, deep: number, legs: [number, number, number][][]) {
  const p = g.attributes.position.array as Float32Array;
  p.set(rest);
  const edges = legs.map((points) => ({
    x: points[0][0],
    lines: points.slice(1).flatMap(([, y2, z2], i) => {
      const [, y1, z1] = points[i];
      const n = Math.hypot(y2 - y1, z2 - z1) || 1;
      const [ty, tz] = [(y2 - y1) / n, (z2 - z1) / n];
      const corner = (along: number, out: number) => (along ? [y2 + ty * 0.2 - tz * out, z2 + tz * 0.2 + ty * out] : [y1 - tz * out, z1 + ty * out]);
      const box = [corner(0, 0.56), corner(1, 0.56), corner(1, -0.56), corner(0, -0.56)];
      return box.map((a, k) => [a, box[(k + 1) % 4]]);
    }),
  }));
  const row = 3 * (g.userData.around as number);
  let reach = 0;
  for (let i = 0; i < p.length; i += 3) {
    // How far this height of the skirt reaches by itself. All of it stretches as one,
    // which keeps the folds and the rounded sides.
    if (i % row === 0) {
      reach = 0;
      for (let k = i + 2; k < i + row; k += 3) reach = Math.max(reach, rest[k] * deep);
    }
    const [x, y, z] = [p[i], p[i + 1], p[i + 2] * deep];
    const side = z >= 0 ? 1 : -1;
    let far = 1;
    for (const leg of edges) {
      const near = Math.min(1, Math.max(0, (0.95 - Math.abs(x - leg.x)) / 0.35));
      if (!near) continue;
      for (const [[ay, az], [by, bz]] of leg.lines) {
        if ((ay - y) * (by - y) > 0 || ay === by) continue;
        const at = side * (az + ((bz - az) * (y - ay)) / (by - ay));
        far = Math.max(far, 1 + ((at + 0.1) / reach - 1) * near);
      }
    }
    p[i + 2] = (z * far) / deep;
  }
  g.attributes.position.needsUpdate = true;
  g.computeVertexNormals();
}

// Points of the torso, as [y, z], in the space of its skirt.
export const inSkirt = (lap: number, hem: number) => (y: number, z: number): [y: number, z: number] => [
  Math.cos(lap) * (y - hem) - Math.sin(lap) * z,
  Math.sin(lap) * (y - hem) + Math.cos(lap) * z,
];

// The same skirt on a seat. It lies flat on the thighs, from where they meet the belly,
// turns with the knees and falls in front of the shins. `legs` run from hip over knee to
// ankle in the skirt's space, `at` brings points of the torso there, and `k` is how
// far she has sat down. `slim` is how much narrower the waist is than the hips.
export function overLap(g: BufferGeometry, deep: number, own: [number, number, number][][], at: ReturnType<typeof inSkirt>, k: number, slim = 0) {
  const p = g.attributes.position.array as Float32Array;
  const around = g.userData.around as number,
    rows = tiers.length - 1;
  // Everything is worked out square to the hips, because the body can turn over them.
  const [one, two] = own[0][0][0] > own[1][0][0] ? own : [own[1], own[0]];
  const across = new Vector3(...one[0]).sub(new Vector3(...two[0])).normalize();
  const down = new Vector3(0, 1, 0).addScaledVector(across, -across.y).normalize();
  const square = new Matrix4().makeBasis(across, down, across.clone().cross(down)),
    into = square.clone().transpose();
  const turned = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(into).toArray();
  const legs = [one, two].map((leg) => leg.map((q) => turned(...q)));
  const center = (legs[0][0][0] + legs[1][0][0]) / 2;
  const [belly, back, foot] = [at(0, 0.45), at(0, -0.53), at(-1, -0.53)].map(([y, z]) => turned(0, y, z).slice(1) as [number, number]);
  const [dy, dz] = [back[0] - foot[0], back[1] - foot[1]]; // up the torso
  const sides = legs.map(([hip, knee, ankle]) => {
    const [thigh, shin] = [Math.hypot(knee[1] - hip[1], knee[2] - hip[2]), Math.hypot(ankle[1] - knee[1], ankle[2] - knee[2])];
    const a = [(knee[1] - hip[1]) / thigh, (knee[2] - hip[2]) / thigh], // along the thigh
      b = [(ankle[1] - knee[1]) / shin, (ankle[2] - knee[2]) / shin]; // and down the shin
    const n = [a[1], -a[0]];
    // How far along the thigh, at a height over its middle, a plane of the torso crosses it.
    const cross = ([y, z]: [number, number], high: number) =>
      ((y - hip[1] - n[0] * high) * dz - (z - hip[2] - n[1] * high) * dy) / Math.min(-0.35, a[0] * dz - a[1] * dy);
    // The corner of the knee: the outsides of thigh and shin meet on this line.
    const half = 1 + a[0] * b[0] + a[1] * b[1];
    const corner = [(a[1] + b[1]) / Math.max(0.4, half), -(a[0] + b[0]) / Math.max(0.4, half)];
    return (t: number, turn: number, high: number) => {
      // From the belly, or at the sides from behind the hips,
      const [front, rear] = [Math.min(0.7 * thigh, Math.max(-0.2, cross(belly, high))), Math.max(-0.9, Math.min(0, cross(back, high)))];
      const from = rear + (front - rear) * Math.min(1, Math.max(0, (turn - 0.85) / 0.1));
      const s = [0, 1].map((i) => hip[i + 1] + a[i] * from + n[i] * high);
      // over the lap to the knee,
      const m = [0, 1].map((i) => knee[i + 1] + corner[i] * high);
      const lap = (m[0] - s[0]) * a[0] + (m[1] - s[1]) * a[1],
        // Behind a sharply bent knee there is no room for the hem.
        fall = Math.max(Math.min(0.5, 0.48 * shin) * (0.88 + 0.12 * turn), (m[0] - knee[1]) * b[0] + (m[1] - knee[2]) * b[1] + 0.02);
      const e = [0, 1].map((i) => knee[i + 1] + b[i] * fall + (i ? -b[0] : b[1]) * high);
      const down = Math.hypot(e[0] - m[0], e[1] - m[1]);
      // and down to the hem, with a small round at the knee.
      const way = t * (lap + down) - lap,
        r = 0.07;
      const bend = Math.abs(way) < r ? (way + r) ** 2 / (4 * r) : Math.max(0, way);
      const [u, v] = [(bend - way) / Math.max(0.1, lap), bend / Math.max(0.1, down)];
      return [0, 1].map((i) => m[i] + (s[i] - m[i]) * u + (e[i] - m[i]) * v);
    };
  });
  const spot = new Vector3();
  for (let j = 0; j <= rows + 1; j++)
    for (let i = 0; i < around; i++) {
      const q = 3 * (j * around + i);
      const angle = (i / (around - 1)) * Math.PI * 2;
      const [s, c] = [Math.sin(angle), Math.cos(angle)];
      // A snug round the two legs, with the pleats and the tiers pressed flat.
      const box = Math.pow(Math.pow(Math.abs(s), 12) + Math.pow(Math.abs(c), 12), -1 / 12);
      const turn = c * box; // 1 on the lap, -1 on the seat
      const tier = tiers[Math.min(j, rows)];
      const out = j > rows ? 0.02 : 0.045 + 0.022 * pleat[i % 4] * (0.55 + 0.45 * c * c) + 0.42 * tier;
      const x = s * box * (0.995 + out - slim * Math.max(0, 1 - j / 4) * (0.5 + turn / 2)),
        high = turn * (turn > 0 ? 0.497 + out : 0.505);
      const t = Math.min(1, j / rows) - 0.7 * tier * (0.55 * scallops(angle) - 0.2);
      const [left, right] = sides.map((side) => side(t, turn, high));
      const share = Math.min(1, Math.max(0, 0.5 + x / 0.3));
      const [y, z] = [0, 1].map((n) => right[n] + (left[n] - right[n]) * share);
      spot.set(center + x, y, z).applyMatrix4(square);
      p[q] += (spot.x - p[q]) * k;
      p[q + 1] += (spot.y - p[q + 1]) * k;
      p[q + 2] += (spot.z / deep - p[q + 2]) * k;
    }
  g.attributes.position.needsUpdate = true;
  g.computeVertexNormals();
}

// A gathered strip that stands along the neckline of a sundress, front or back.
export function frill(z: number) {
  const p: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const n = 200;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // The painted neckline, in the units of the torso.
    const x = (99 + 314 * t) / 256 - 1,
      y = 1 - (110 + 70 * Math.sin(t * Math.PI)) / 256;
    const wave = Math.sin(t * Math.PI * 34) + 0.4 * Math.sin(t * 57);
    for (const [j, [up, out]] of [[-0.065, 0.012], [-0.025, 0.02], [0.05, 0.04 + 0.014 * wave], [0.068, 0.034 + 0.02 * wave]].entries()) {
      p.push(x + 0.012 * wave * (j > 1 ? 1 : 0), y + up + (j > 1 ? 0.012 * Math.sin(t * 90) : 0), Math.sign(z) * (Math.abs(z) + out));
      uv.push(t * 2.4, j * 0.06);
    }
    if (i)
      for (let j = 0; j < 3; j++) {
        const a = (i - 1) * 4 + j,
          b = a + 4;
        index.push(...(z > 0 ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1]));
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Extrusion settings by depth. The same object each time, because a new one
// would make React rebuild the shape every frame.
const depths = new Map<string, object>();
export function extrusion(depth: number, bevel = 0) {
  const key = depth + ':' + bevel;
  if (!depths.has(key))
    depths.set(key, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
  return depths.get(key)!;
}
export const outline = (points: [number, number][]) => {
  const s = new Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
};
