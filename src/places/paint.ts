import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { SHEET, type Print, type Slot } from './atlas.ts';
import { random, type Random } from './random.ts';

// Pictures drawn in code. Surface textures are near white, because the color of
// each piece is multiplied in.
type C = CanvasRenderingContext2D;
const N = 512;
const gray = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;
const tint = (r: Random, low: number, high: number) => gray(Math.round(r.between(low, high)));
function speckle(c: C, r: Random, n: number, low: number, high: number, size: number, alpha = 0.5) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = gray(Math.round(r.between(low, high)), alpha);
    c.fillRect(r() * N, r() * N, size * r.between(0.5, 1.5), size * r.between(0.5, 1.5));
  }
}
// Soft stains that wrap around the edges.
function mottle(c: C, r: Random, n: number, v: number, size: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const [x, y, s] = [r() * N, r() * N, size * r.between(0.5, 1.3)];
    for (const dx of [-N, 0, N])
      for (const dy of [-N, 0, N]) {
        if (Math.abs(x + dx - N / 2) > N / 2 + s || Math.abs(y + dy - N / 2) > N / 2 + s) continue;
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
        g.addColorStop(0, gray(v, alpha));
        g.addColorStop(1, gray(v, 0));
        c.fillStyle = g;
        c.fillRect(x + dx - s, y + dy - s, s * 2, s * 2);
      }
  }
}
// Rows of blocks, each row shifted, with joints and a worn lit edge.
function blocks(c: C, r: Random, cols: number, rows: number, joint: number, low: number, high: number, mortar: number, shift = 0.5, round = 3) {
  c.fillStyle = gray(mortar);
  c.fillRect(0, 0, N, N);
  const [w, h] = [N / cols, N / rows];
  for (let j = 0; j < rows; j++) {
    const first = Math.round(r.between(low, high));
    for (let i = -1; i < cols; i++) {
      const v = i < 0 || i === cols - 1 ? first : Math.round(r.between(low, high));
      const x = (i + (j % 2 ? shift : 0)) * w,
        y = j * h;
      c.fillStyle = gray(v);
      c.beginPath();
      c.roundRect(x + joint / 2, y + joint / 2, w - joint, h - joint, round);
      c.fill();
      c.fillStyle = gray(255, 0.28);
      c.fillRect(x + joint, y + joint / 2, w - joint * 2, 2);
      c.fillStyle = gray(0, 0.2);
      c.fillRect(x + joint, y + h - joint / 2 - 3, w - joint * 2, 3);
    }
  }
}
// Five round petals around a deeper heart.
function flower(c: C, x: number, y: number, size: number, turn: number, v: number) {
  for (let k = 0; k < 5; k++) {
    const a = turn + k * 1.2566,
      [px, py] = [x + Math.cos(a) * size * 0.56, y + Math.sin(a) * size * 0.56];
    c.fillStyle = `rgb(${v},${v - 6},${v - 2})`;
    c.beginPath();
    c.ellipse(px, py, size * 0.5, size * 0.38, a, 0, 7);
    c.fill();
    c.strokeStyle = 'rgba(190,120,165,0.35)';
    c.lineWidth = 2;
    c.stroke();
  }
  c.fillStyle = '#d9789f';
  c.beginPath();
  c.arc(x, y, size * 0.17, 0, 7);
  c.fill();
}
const surfaces: Record<string, (c: C, r: Random) => void> = {
  plaster(c, r) {
    c.fillStyle = gray(240);
    c.fillRect(0, 0, N, N);
    mottle(c, r, 26, 210, 110, 0.28);
    mottle(c, r, 26, 255, 110, 0.4);
    speckle(c, r, 5000, 205, 255, 2, 0.35);
  },
  paper(c, r) {
    c.fillStyle = gray(236);
    c.fillRect(0, 0, N, N);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = gray(252);
      c.fillRect(i * 128, 0, 60, N);
      c.fillStyle = gray(214);
      c.fillRect(i * 128 + 60, 0, 3, N);
      for (let j = 0; j < 4; j++) {
        // Small leaves between the stripes.
        const [x, y] = [i * 128 + 96, j * 128 + (i % 2) * 64 + 32];
        c.fillStyle = gray(205);
        for (const s of [-1, 1]) {
          c.beginPath();
          c.ellipse(x + s * 11, y, 14, 6, s * -0.7, 0, 7);
          c.fill();
        }
        c.beginPath();
        c.arc(x, y - 14, 6, 0, 7);
        c.fill();
      }
    }
    speckle(c, r, 2500, 210, 255, 2, 0.25);
  },
  brick(c, r) {
    blocks(c, r, 4, 12, 7, 176, 250, 232);
    speckle(c, r, 5000, 140, 255, 2.4, 0.22);
    mottle(c, r, 14, 120, 90, 0.14);
  },
  stone(c, r) {
    blocks(c, r, 3, 6, 6, 205, 248, 170, 0.5, 6);
    speckle(c, r, 6000, 170, 255, 2.4, 0.3);
    mottle(c, r, 16, 150, 90, 0.18);
  },
  siding(c, r) {
    for (let i = 0; i < 8; i++) {
      const g = c.createLinearGradient(0, i * 64, 0, i * 64 + 64);
      g.addColorStop(0, gray(255));
      g.addColorStop(0.8, gray(236));
      g.addColorStop(0.9, gray(206));
      g.addColorStop(0.91, gray(120));
      g.addColorStop(1, gray(165));
      c.fillStyle = g;
      c.fillRect(0, i * 64, N, 64);
    }
    for (let i = 0; i < 260; i++) {
      c.fillStyle = gray(r.chance(0.5) ? 255 : 200, 0.16);
      c.fillRect(r() * N, r() * N, r.between(30, 160), 1.5);
    }
  },
  shingle(c, r) {
    blocks(c, r, 6, 8, 5, 176, 246, 96, 0.5, 5);
    speckle(c, r, 5000, 140, 255, 2.4, 0.22);
  },
  boards(c, r) {
    // Floor boards run along the picture's width.
    for (let j = 0; j < 8; j++) {
      const cut = r() * N * 0.5,
        next = cut + N * r.between(0.35, 0.5);
      // The second board carries on past the edge, so tiles join unseen.
      c.fillStyle = tint(r, 205, 250);
      c.fillRect(0, j * 64, N, 64);
      c.fillStyle = tint(r, 205, 250);
      c.fillRect(cut, j * 64, next - cut, 64);
      for (let i = 0; i < 26; i++) {
        c.fillStyle = gray(r.chance(0.6) ? 150 : 255, r.between(0.06, 0.2));
        c.fillRect(r() * N, j * 64 + r() * 62, r.between(60, 300), r.between(1, 2.6));
      }
      c.fillStyle = gray(70, 0.85);
      c.fillRect(0, j * 64, N, 3);
      c.fillRect(cut, j * 64, 3, 64);
      c.fillRect(next, j * 64, 3, 64);
      c.fillStyle = gray(255, 0.35);
      c.fillRect(0, j * 64 + 3, N, 2);
    }
  },
  wood(c, r) {
    c.fillStyle = gray(236);
    c.fillRect(0, 0, N, N);
    for (let i = 0; i < 90; i++) {
      const y = r() * N,
        bend = r.between(-9, 9);
      c.strokeStyle = gray(r.chance(0.65) ? 145 : 255, r.between(0.12, 0.4));
      c.lineWidth = r.between(1, 5);
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(N * 0.3, y + bend, N * 0.7, y - bend, N, y);
      c.stroke();
    }
    for (let i = 0; i < 2; i++) {
      const [x, y] = [r.between(80, 430), r.between(60, 450)];
      for (let k = 5; k > 0; k--) {
        c.strokeStyle = gray(140, 0.32);
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(x, y, k * 11, k * 4.4, 0, 0, 7);
        c.stroke();
      }
    }
  },
  tile(c, r) {
    c.fillStyle = gray(176);
    c.fillRect(0, 0, N, N);
    for (let i = 0; i < 9; i++) {
      const s = N / 3,
        [x, y] = [(i % 3) * s, Math.floor(i / 3) * s];
      const g = c.createLinearGradient(x, y, x + s, y + s);
      const v = r.int(238, 252);
      g.addColorStop(0, gray(v));
      g.addColorStop(1, gray(v - 14));
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(x + 2.5, y + 2.5, s - 5, s - 5, 5);
      c.fill();
    }
  },
  terrazzo(c, r) {
    c.fillStyle = '#f6f1e6';
    c.fillRect(0, 0, N, N);
    speckle(c, r, 3000, 200, 255, 2, 0.4);
    const chips = ['#2f3a3a', '#c98f74', '#6f8a78', '#a8a296', '#d8b48c', '#4c5a5a', '#b7bdb8', '#8a5f4e'];
    for (let i = 0; i < 300; i++) {
      const s = i < 70 ? r.between(9, 19) : r.between(3, 9),
        [x, y, a] = [r() * N, r() * N, r() * 6.3];
      const n = r.int(4, 6),
        points = Array.from({ length: n }, (_, k) => [Math.cos(a + (k / n) * 6.283) * s * r.between(0.6, 1.1), Math.sin(a + (k / n) * 6.283) * s * r.between(0.5, 0.9)]);
      c.fillStyle = r.pick(chips);
      for (const dx of [-N, 0, N])
        for (const dy of [-N, 0, N]) {
          if (Math.abs(x + dx - N / 2) > N / 2 + 20 || Math.abs(y + dy - N / 2) > N / 2 + 20) continue;
          c.beginPath();
          points.forEach(([px, py], k) => (k ? c.lineTo(x + dx + px, y + dy + py) : c.moveTo(x + dx + px, y + dy + py)));
          c.fill();
        }
    }
  },
  ceiling(c, r) {
    c.fillStyle = gray(244);
    c.fillRect(0, 0, N, N);
    speckle(c, r, 5000, 200, 235, 2.2, 0.6);
    for (let i = 0; i < 2; i++) {
      c.fillStyle = gray(255);
      c.fillRect(i * 256, 0, 11, N);
      c.fillRect(0, i * 256, N, 11);
      c.fillStyle = gray(165);
      c.fillRect(i * 256 + 11, 0, 3, N);
      c.fillRect(0, i * 256 + 11, N, 3);
    }
  },
  carpet(c, r) {
    c.fillStyle = gray(222);
    c.fillRect(0, 0, N, N);
    speckle(c, r, 26000, 165, 255, 4, 0.5);
  },
  fabric(c, r) {
    c.fillStyle = gray(226);
    c.fillRect(0, 0, N, N);
    const s = 8;
    for (let y = 0; y < N; y += s)
      for (let x = 0; x < N; x += s) {
        c.fillStyle = gray((x / s + y / s) % 2 ? r.int(196, 216) : r.int(236, 255));
        c.fillRect(x, y, s - 1, s - 1);
      }
  },
  asphalt(c, r) {
    c.fillStyle = gray(214);
    c.fillRect(0, 0, N, N);
    mottle(c, r, 18, 165, 130, 0.22);
    speckle(c, r, 22000, 130, 255, 2.4, 0.42);
    for (let i = 0; i < 2; i++) {
      c.strokeStyle = gray(105, 0.45);
      c.lineWidth = 1.6;
      c.beginPath();
      let [x, y] = [r() * N, r() * N];
      c.moveTo(x, y);
      for (let k = 0; k < 7; k++) c.lineTo((x += r.between(-26, 34)), (y += r.between(4, 34)));
      c.stroke();
    }
  },
  concrete(c, r) {
    c.fillStyle = gray(236);
    c.fillRect(0, 0, N, N);
    mottle(c, r, 22, 190, 120, 0.22);
    speckle(c, r, 9000, 190, 255, 2, 0.35);
  },
  paving(c, r) {
    blocks(c, r, 3, 5, 6, 214, 250, 128, 0.5, 6);
    speckle(c, r, 12000, 180, 255, 2.2, 0.3);
    mottle(c, r, 14, 165, 110, 0.16);
  },
  cobble(c, r) {
    blocks(c, r, 6, 7, 11, 186, 250, 112, 0.5, 20);
    speckle(c, r, 6000, 160, 255, 2.4, 0.25);
  },
  grass(c, r) {
    c.fillStyle = gray(206);
    c.fillRect(0, 0, N, N);
    mottle(c, r, 26, 165, 120, 0.25);
    mottle(c, r, 20, 255, 110, 0.25);
    for (let i = 0; i < 11000; i++) {
      const [x, y, a] = [r() * N, r() * N, r.between(-0.7, 0.7)],
        s = r.between(6, 15);
      c.strokeStyle = gray(r.int(140, 255), 0.5);
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.sin(a) * s, y - Math.cos(a) * s);
      c.stroke();
    }
  },
  leaf(c, r) {
    c.fillStyle = gray(204);
    c.fillRect(0, 0, N, N);
    for (let i = 0; i < 1500; i++) {
      const [x, y, a, s] = [r() * N, r() * N, r() * 6.3, r.between(9, 19)];
      c.fillStyle = gray(r.int(196, 255), 0.85);
      c.beginPath();
      c.ellipse(x, y, s, s * 0.55, a, 0, 7);
      c.fill();
      c.strokeStyle = gray(150, 0.3);
      c.lineWidth = 1.4;
      c.stroke();
    }
  },
  bark(c, r) {
    c.fillStyle = gray(212);
    c.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) {
      const [x, y, s] = [r() * N, r() * N, r.between(40, 170)];
      c.strokeStyle = gray(r.chance(0.6) ? 110 : 255, 0.4);
      c.lineWidth = r.between(2, 7);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + r.between(-12, 12), y + s / 2, x + r.between(-6, 6), y + s);
      c.stroke();
    }
  },
  // A window pane: dark glass, sky at the top, one reflected streak.
  pane(c) {
    const g = c.createLinearGradient(0, 0, 0, N);
    g.addColorStop(0, '#a9c8d6');
    g.addColorStop(0.45, '#6d8d9f');
    g.addColorStop(1, '#3f5768');
    c.fillStyle = g;
    c.fillRect(0, 0, N, N);
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.beginPath();
    c.moveTo(90, 0);
    c.lineTo(230, 0);
    c.lineTo(20, N);
    c.lineTo(-120, N);
    c.fill();
  },
  // Clusters on a clear background: blossom, and leaves for other trees.
  petals(c, r) {
    c.fillStyle = 'rgba(255,255,255,0.02)';
    c.fillRect(0, 0, N, N);
    for (let i = 0; i < 46; i++) {
      // Fuller in the middle, ragged at the rim.
      const d = Math.sqrt(r()) * 200,
        a = r() * 6.3,
        size = r.between(24, 40);
      flower(c, N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, size, r() * 6.3, r.int(226, 255));
    }
  },
  foliage(c, r) {
    c.fillStyle = 'rgba(255,255,255,0.02)';
    c.fillRect(0, 0, N, N);
    for (let i = 0; i < 110; i++) {
      const d = Math.sqrt(r()) * 200,
        a = r() * 6.3,
        [x, y, s, turn] = [N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, r.between(24, 42), r() * 6.3];
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillStyle = gray(r.int(178, 255));
      c.beginPath();
      c.moveTo(-s, 0);
      c.quadraticCurveTo(0, -s * 0.75, s, 0);
      c.quadraticCurveTo(0, s * 0.75, -s, 0);
      c.fill();
      c.strokeStyle = gray(130, 0.6);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-s, 0);
      c.lineTo(s * 0.8, 0);
      c.stroke();
      c.restore();
    }
  },
  contact(c) {
    const g = c.createRadialGradient(N / 2, N / 2, N * 0.12, N / 2, N / 2, N / 2);
    g.addColorStop(0, gray(255));
    g.addColorStop(0.55, gray(120));
    g.addColorStop(1, gray(0));
    c.fillStyle = gray(0);
    c.fillRect(0, 0, N, N);
    c.fillStyle = g;
    c.fillRect(0, 0, N, N);
  },
  corner(c) {
    const g = c.createLinearGradient(0, N, 0, 0);
    g.addColorStop(0, gray(150));
    g.addColorStop(0.35, gray(48));
    g.addColorStop(1, gray(0));
    c.fillStyle = g;
    c.fillRect(0, 0, N, N);
  },
};
function canvas(size: number, draw: (c: C) => void) {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  draw(el.getContext('2d')!);
  return new CanvasTexture(el);
}
const kept = new Map<string, Texture>();
export function texture(name: string) {
  let map = kept.get(name);
  if (!map) {
    map = canvas(N, (c) => surfaces[name](c, random(name)));
    map.wrapS = map.wrapT = RepeatWrapping;
    map.anisotropy = 8;
    map.colorSpace = name === 'contact' || name === 'corner' ? NoColorSpace : SRGBColorSpace;
    kept.set(name, map);
  }
  return map;
}

// Fonts travel with OpenFrame, so a sign looks the same on every computer.
const fonts = {
  bold: '800 %px "OpenFrame Display"',
  neat: '800 %px "OpenFrame Display"',
  serif: '400 %px "OpenFrame Sign"',
  hand: '400 %px "OpenFrame Hand"',
  chalk: '400 %px "OpenFrame Hand"',
};
// The largest size at which the text fits the box, broken into lines if allowed.
function fit(c: C, text: string, font: keyof typeof fonts, w: number, h: number, wrap = false) {
  const words = text.split(' ');
  let best = { size: 6, lines: [text] };
  for (let n = 1; n <= (wrap ? words.length : 1); n++) {
    const lines: string[] = [];
    const goal = text.length / n;
    for (const word of words) {
      const last = lines.at(-1);
      if (last !== undefined && (lines.length === n || last.length + word.length / 2 < goal)) lines[lines.length - 1] = last + ' ' + word;
      else lines.push(word);
    }
    c.font = fonts[font].replace('%', '100');
    const wide = Math.max(...lines.map((l) => c.measureText(l).width));
    const size = Math.min((w / wide) * 100, h / lines.length / 1.12);
    if (size > best.size) best = { size, lines };
  }
  c.font = fonts[font].replace('%', String(Math.floor(best.size)));
  return best;
}
function write(c: C, text: string, font: keyof typeof fonts, x: number, y: number, w: number, h: number, wrap = false) {
  const { size, lines } = fit(c, text, font, w, h, wrap);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((l, i) => c.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.12 + size * 0.04));
}
const hsl = (h: number, s: number, l: number) => `hsl(${h},${s}%,${l}%)`;
const posters: Record<string, (c: C, w: number, h: number, r: Random) => void> = {
  // A rocket leaving a striped trail over a pale moon.
  space(c, w, h, r) {
    c.fillStyle = r.pick(['#1f4a5c', '#3d2f63', '#7a3a4a']);
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f2ead2';
    for (let i = 0; i < 26; i++) c.fillRect(r() * w, r() * h * 0.7, w * 0.012, w * 0.012);
    c.beginPath();
    c.arc(w * 0.2, h * 1.02, w * 0.62, 0, 7);
    c.fill();
    c.save();
    c.translate(w * 0.56, h * 0.36);
    c.rotate(0.5);
    for (const [k, color] of ['#e8743b', '#f3b23f', '#f7e3a0'].entries()) {
      c.fillStyle = color;
      c.fillRect(-w * 0.09 + k * w * 0.06, h * 0.12, w * 0.06, h * (0.34 - k * 0.05));
    }
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(0, 0, w * 0.115, h * 0.17, 0, 0, 7);
    c.fill();
    c.fillStyle = '#2b8f8a';
    c.beginPath();
    c.arc(0, -h * 0.03, w * 0.05, 0, 7);
    c.fill();
    c.restore();
  },
  // A bat and ball on a two-tone table.
  sport(c, w, h) {
    c.fillStyle = '#f0a43a';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2c6f8f';
    c.beginPath();
    c.moveTo(0, h * 0.62);
    c.lineTo(w, h * 0.4);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.fill();
    c.save();
    c.translate(w * 0.42, h * 0.38);
    c.rotate(-0.6);
    c.fillStyle = '#e8d2a8';
    c.fillRect(-w * 0.05, w * 0.18, w * 0.1, w * 0.3);
    c.fillStyle = '#b8323a';
    c.beginPath();
    c.ellipse(0, 0, w * 0.21, w * 0.24, 0, 0, 7);
    c.fill();
    c.restore();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(w * 0.78, h * 0.22, w * 0.065, 0, 7);
    c.fill();
  },
  music(c, w, h, r) {
    c.fillStyle = r.pick(['#5a2f7a', '#b8364a', '#1f5f74']);
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffd84d';
    for (const x of [0.32, 0.66]) {
      c.beginPath();
      c.ellipse(w * x, h * 0.6, w * 0.1, w * 0.075, -0.4, 0, 7);
      c.fill();
      c.fillRect(w * (x + 0.07), h * 0.26, w * 0.03, h * 0.34);
    }
    c.fillRect(w * 0.39, h * 0.24, w * 0.37, h * 0.07);
  },
  mountain(c, w, h, r) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#6fb4d6');
    g.addColorStop(1, '#fbe3bd');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff2c4';
    c.beginPath();
    c.arc(w * 0.72, h * 0.24, w * 0.09, 0, 7);
    c.fill();
    for (const [k, color] of ['#7d93ad', '#587391', '#3f6b58'].entries()) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, h);
      for (let i = 0; i <= 6; i++) c.lineTo((w * i) / 6, h * (0.45 + k * 0.16 + (i % 2 ? -0.1 : 0.05) * r.between(0.6, 1.4)));
      c.lineTo(w, h);
      c.fill();
    }
  },
  sea(c, w, h, r) {
    c.fillStyle = '#9ed6ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2d6f9c';
    c.fillRect(0, h * 0.55, w, h);
    c.fillStyle = '#f6f3ea';
    c.beginPath();
    c.moveTo(w * 0.5, h * 0.18);
    c.lineTo(w * 0.5, h * 0.52);
    c.lineTo(w * 0.76, h * 0.52);
    c.fill();
    c.fillStyle = r.pick(['#c8443c', '#e8a33a']);
    c.fillRect(w * 0.28, h * 0.54, w * 0.5, h * 0.08);
  },
  cat(c, w, h, r) {
    c.fillStyle = r.pick(['#f3c9a8', '#bfe0d2', '#f7e3a0']);
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#3a3340';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(w * (0.5 + s * 0.28), h * 0.24);
      c.lineTo(w * (0.5 + s * 0.27), h * 0.5);
      c.lineTo(w * (0.5 + s * 0.06), h * 0.37);
      c.fill();
    }
    c.beginPath();
    c.ellipse(w / 2, h * 0.52, w * 0.29, h * 0.19, 0, 0, 7);
    c.fill();
    c.fillStyle = '#ffe27a';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(w * (0.5 + s * 0.12), h * 0.5, w * 0.05, 0, 7);
      c.fill();
    }
  },
  science(c, w, h) {
    c.fillStyle = '#e8f2f4';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#2f6d8c';
    c.lineWidth = w * 0.025;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(w / 2, h * 0.44, w * 0.34, w * 0.13, i * 1.047, 0, 7);
      c.stroke();
    }
    c.fillStyle = '#d4493f';
    c.beginPath();
    c.arc(w / 2, h * 0.44, w * 0.07, 0, 7);
    c.fill();
  },
  map(c, w, h, r) {
    c.fillStyle = '#8cc4dc';
    c.fillRect(0, 0, w, h);
    const lands = [[0.2, 0.32, 0.13], [0.29, 0.68, 0.09], [0.52, 0.28, 0.1], [0.55, 0.56, 0.12], [0.74, 0.34, 0.17], [0.86, 0.72, 0.08]];
    for (const [i, [x, y, s]] of lands.entries()) {
      c.fillStyle = ['#e0b457', '#8fb95c', '#d9826a', '#c9a04e', '#7fae6b', '#c78fb0'][i];
      for (let k = 0; k < 9; k++) {
        c.beginPath();
        c.ellipse(w * x + r.between(-1, 1) * w * s * 0.6, h * y + r.between(-1, 1) * h * s, w * s * 0.42, h * s * 0.62, r() * 3, 0, 7);
        c.fill();
      }
    }
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    c.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      c.strokeRect((w * i) / 8, 0, 0.1, h);
      c.strokeRect(0, (h * i) / 8, w, 0.1);
    }
  },
  letters(c, w, h) {
    c.fillStyle = '#fdf8ea';
    c.fillRect(0, 0, w, h);
    ['A', 'B', 'C', '1', '2', '3'].forEach((t, i) => {
      c.fillStyle = ['#d4493f', '#3e7fae', '#4d9b61', '#e8a33a', '#7a5b93', '#d4493f'][i];
      write(c, t, 'bold', w * (0.2 + (i % 3) * 0.3), h * (0.3 + Math.floor(i / 3) * 0.4), w * 0.25, h * 0.34);
    });
  },
  smile(c, w, h, r) {
    c.fillStyle = r.pick(['#fff6b8', '#fdfcf6', '#d5ecf7']);
    c.fillRect(0, 0, w, h);
    c.strokeStyle = r.pick(['#d4493f', '#3e7fae', '#4d9b61']);
    c.lineWidth = w * 0.04;
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.3, 0, 7);
    c.stroke();
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.17, 0.3, 2.84);
    c.stroke();
    for (const s of [-1, 1]) c.strokeRect(w * (0.5 + s * 0.1), h / 2 - w * 0.1, 1, w * 0.04);
  },
  flower(c, w, h, r) {
    c.fillStyle = r.pick(['#fdf3e0', '#dfeee2', '#f7dfe0']);
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#4d8a52';
    c.lineWidth = w * 0.03;
    c.beginPath();
    c.moveTo(w / 2, h * 0.88);
    c.lineTo(w / 2, h * 0.4);
    c.stroke();
    c.fillStyle = r.pick(['#d4596f', '#e8a33a', '#7f6fb8']);
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.ellipse(w / 2 + Math.cos(i * 0.9) * w * 0.15, h * 0.36 + Math.sin(i * 0.9) * w * 0.15, w * 0.11, w * 0.075, i * 0.9, 0, 7);
      c.fill();
    }
    c.fillStyle = '#ffe27a';
    c.beginPath();
    c.arc(w / 2, h * 0.36, w * 0.085, 0, 7);
    c.fill();
  },
  abstract(c, w, h, r) {
    const base = r.int(0, 360);
    c.fillStyle = hsl(base, 35, 82);
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      c.fillStyle = hsl(base + r.int(-50, 180), 48, r.int(38, 68));
      c.beginPath();
      if (i % 2) c.arc(w * r(), h * r(), w * r.between(0.12, 0.3), 0, 7);
      else c.roundRect(w * r.between(0, 0.6), h * r.between(0, 0.7), w * r.between(0.2, 0.5), h * r.between(0.1, 0.3), 4);
      c.fill();
    }
  },
};
function clockHand(c: C, r: number, turn: number, long: number, wide: number) {
  c.save();
  c.rotate(turn * Math.PI * 2);
  c.beginPath();
  c.roundRect(-wide * r, -long * r, wide * 2 * r, (long + 0.16) * r, wide * r);
  c.fill();
  c.restore();
}
function paint(c: C, art: Print, w: number, h: number) {
  if (art.kind === 'poster') {
    const r = random('poster ' + art.theme + art.seed);
    posters[art.theme](c, w, h, r);
    if (art.text) {
      c.fillStyle = 'rgba(20,22,30,0.82)';
      c.fillRect(0, h * 0.76, w, h * 0.24);
      c.fillStyle = '#ffffff';
      write(c, art.text, 'bold', w / 2, h * 0.88, w * 0.88, h * 0.2, true);
    }
  } else if (art.kind === 'sign') {
    c.fillStyle = art.paper;
    c.fillRect(0, 0, w, h);
    if (art.border) {
      c.strokeStyle = art.border;
      c.lineWidth = Math.max(2, h * 0.05);
      c.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
    }
    c.fillStyle = art.ink;
    const main = art.detail ? 0.42 : 0.5;
    write(c, art.text, art.font ?? 'bold', w / 2, h * main, w * 0.9, h * (art.detail ? 0.56 : 0.74), h > w * 0.4);
    if (art.detail) write(c, art.detail, 'neat', w / 2, h * 0.82, w * 0.86, h * 0.2);
  } else if (art.kind === 'lines') {
    c.fillStyle = art.paper;
    c.fillRect(0, 0, w, h);
    const chalk = art.font === 'chalk';
    if (chalk && w > 150) {
      // Half-wiped chalk dust.
      const r = random(art.lines.join());
      for (let i = 0; i < 16; i++) {
        c.fillStyle = gray(255, 0.025);
        c.beginPath();
        c.ellipse(r() * w, r() * h, w * 0.2, h * 0.07, r.between(-0.4, 0.4), 0, 7);
        c.fill();
      }
    }
    const rows = art.lines.length + (art.title ? 1.5 : 0),
      step = (h * 0.88) / Math.max(1, rows);
    let y = h * 0.06;
    if (art.title) {
      c.fillStyle = art.accent ?? art.ink;
      write(c, art.title, art.font ?? 'neat', w / 2, y + step * 0.65, w * 0.9, step * 1.25);
      y += step * 1.5;
    }
    c.fillStyle = art.ink;
    for (const line of art.lines) {
      write(c, line, art.font ?? 'neat', w / 2, y + step / 2, w * 0.86, art.lines.length === 1 && !art.title ? h * 0.8 : step * 0.86, art.lines.length === 1);
      y += step;
    }
  } else if (art.kind === 'round') {
    c.fillStyle = art.border;
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2, 0, 7);
    c.fill();
    c.fillStyle = art.paper;
    c.beginPath();
    c.arc(w / 2, h / 2, w * 0.43, 0, 7);
    c.fill();
    c.fillStyle = art.ink;
    write(c, art.text, 'bold', w / 2, h / 2, w * 0.68, h * 0.4, art.text.includes(' '));
  } else if (art.kind === 'clock') {
    const r = w / 2;
    c.translate(r, h / 2);
    c.fillStyle = art.paper;
    c.beginPath();
    c.arc(0, 0, r, 0, 7);
    c.fill();
    c.fillStyle = art.ink;
    for (let i = 0; i < 60; i++) {
      c.save();
      c.rotate((i / 60) * Math.PI * 2);
      const big = i % 5 === 0;
      c.fillRect(-r * (big ? 0.018 : 0.007), -r * 0.95, r * (big ? 0.036 : 0.014), r * (big ? 0.1 : 0.05));
      c.restore();
    }
    const names = art.roman ? ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'] : Array.from({ length: 12 }, (_, i) => String(i || 12));
    names.forEach((n, i) => write(c, n, art.roman ? 'serif' : 'neat', Math.sin(i * 0.5236) * r * 0.7, -Math.cos(i * 0.5236) * r * 0.7, r * 0.3, r * 0.24));
    clockHand(c, r, (art.hour + art.minute / 60) / 12, 0.46, 0.035);
    clockHand(c, r, art.minute / 60, 0.7, 0.024);
    c.beginPath();
    c.arc(0, 0, r * 0.06, 0, 7);
    c.fill();
  } else if (art.kind === 'screen') {
    const r = random('screen ' + art.theme + art.seed);
    if (art.theme === 'desktop') {
      posters.mountain(c, w, h, r);
      c.fillStyle = '#f8f9fb';
      c.beginPath();
      c.roundRect(w * 0.14, h * 0.14, w * 0.6, h * 0.58, 4);
      c.fill();
      c.fillStyle = '#4a78b5';
      c.fillRect(w * 0.14, h * 0.14, w * 0.6, h * 0.08);
      c.fillStyle = '#b9c0ca';
      for (let i = 0; i < 6; i++) c.fillRect(w * 0.18, h * (0.28 + i * 0.07), w * r.between(0.3, 0.5), h * 0.025);
      c.fillStyle = 'rgba(20,24,34,0.8)';
      c.fillRect(0, h * 0.92, w, h * 0.08);
    } else if (art.theme === 'code' || art.theme === 'chart') {
      c.fillStyle = '#1b2130';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 11; i++) {
        c.fillStyle = r.pick(['#7fc7ff', '#ffd479', '#a5e08a', '#e58fb0', '#c8cfda']);
        c.fillRect(w * (0.06 + r.int(0, 3) * 0.05), h * (0.07 + i * 0.082), w * r.between(0.15, 0.6), h * 0.035);
      }
      if (art.theme === 'chart') {
        c.fillStyle = '#0c1526';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#223352';
        for (let i = 1; i < 5; i++) c.fillRect(0, (h * i) / 5, w, Math.max(1, h * 0.006));
        // Candles that follow on from each other, with wicks.
        let price = r.between(0.4, 0.6);
        for (let i = 0; i < 15; i++) {
          const next = Math.min(0.84, Math.max(0.16, price + r.between(-0.13, 0.15))),
            [top, low] = [1 - Math.max(price, next), 1 - Math.min(price, next)],
            x = w * (0.04 + i * 0.0625);
          c.fillStyle = next >= price ? '#2be39a' : '#ff5767';
          c.fillRect(x, h * top, w * 0.04, Math.max(2, h * (low - top)));
          c.fillRect(x + w * 0.016, h * (top - r.between(0.02, 0.07)), w * 0.008, h * (low - top + 0.1));
          price = next;
        }
      }
    } else if (art.theme === 'game') {
      c.fillStyle = '#6cc0ee';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#5aa845';
      c.fillRect(0, h * 0.72, w, h);
      c.fillStyle = '#c9803f';
      for (let i = 0; i < 6; i++) c.fillRect(w * (0.1 + i * 0.15), h * r.between(0.3, 0.6), w * 0.1, h * 0.07);
      c.fillStyle = '#ffd84d';
      write(c, 'SCORE 1200', 'bold', w * 0.24, h * 0.1, w * 0.36, h * 0.1);
    } else {
      posters.sea(c, w, h, r);
      c.fillStyle = '#b8303a';
      c.fillRect(0, h * 0.78, w, h * 0.13);
      c.fillStyle = '#ffffff';
      write(c, 'EVENING NEWS', 'bold', w * 0.32, h * 0.85, w * 0.5, h * 0.1);
    }
  } else {
    // Rugs.
    c.fillStyle = art.paper;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = c.fillStyle = art.ink;
    const s = Math.min(w, h);
    if (art.style === 'stripes') for (let i = 0; i < 9; i += 2) c.fillRect((w * (i + 0.5)) / 9, 0, w / 9, h);
    else {
      c.lineWidth = s * 0.035;
      c.strokeRect(s * 0.07, s * 0.07, w - s * 0.14, h - s * 0.14);
      c.lineWidth = s * 0.014;
      c.strokeRect(s * 0.13, s * 0.13, w - s * 0.26, h - s * 0.26);
      if (art.style === 'medallion')
        for (const k of [0.3, 0.21, 0.1]) {
          c.beginPath();
          c.ellipse(w / 2, h / 2, w * k, h * k, 0, 0, 7);
          c.stroke();
        }
    }
    const r = random('rug');
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = gray(r.chance(0.5) ? 255 : 0, 0.07);
      c.fillRect(r() * w, r() * h, 3, 1.5);
    }
  }
}
// The single picture holding everything printed in a place.
export function printed(slots: Slot[]) {
  const map = canvas(SHEET, (c) => {
    for (const { art, x, y, w, h } of slots) {
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.translate(x, y);
      paint(c, art, w, h);
      c.restore();
    }
  });
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
