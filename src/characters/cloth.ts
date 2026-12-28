import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, RepeatWrapping, Shape, SRGBColorSpace } from 'three';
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
      g.strokeStyle = trim;
      g.lineWidth = 10;
      g.stroke();
    }
    for (let y = 196; y < 330; y += 18) {
      for (const d of [-1, 1]) stitch([256, y, 256 + d * 48, y - 12, 256 + d * 108, y - 17], 4, shade(top.color, 0.86));
    }
    stitch([256, 180, 256, 339], 9, trim);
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
      const fold = [0, 0.7, 1, 0.55][i % 4] * 0.05 * (0.25 + 0.75 * u);
      const inside = j > rows ? -0.07 : 0; // turn the hem under
      const tier = ruffles ? [0, 0, 0, 0, 0.015, 0.05, 0.09, 0.14, 0, 0, 0, 0, 0.015, 0.045, 0.08, 0.11, 0.14][Math.min(j, rows)] : 0;
      const scallop = tier * (0.23 * Math.cos(18 * a) - 0.36);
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
