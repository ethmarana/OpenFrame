import { drawFace } from '../characters/face.ts';
import type { Look } from '../characters/look.ts';
import type { ScreenKind } from '../library/schema.ts';

// Moving pictures for anything with a screen. Each one is drawn from its text, a
// seed and the frame number alone, so frames can be rendered in any order.
export type Tile = { name: string; look: Look; muted: boolean; id?: string };
export type ScreenState = {
  kind: ScreenKind;
  text: string; // parts of a page are separated by | or a new line
  frame: number;
  seed: number;
  tiles?: Tile[]; // people in a video class
  talking?: { id?: string; open: number };
};
type Pen = CanvasRenderingContext2D;
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
export const linesOf = (text: string) => text.split(/\s*(?:\||\n)\s*/).filter(Boolean);
const rnd = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function box(c: Pen, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fillStyle = color;
  c.fill();
}
// Text as large as fits a box, broken between words. Returns the bottom edge.
export function write(
  c: Pen,
  text: string,
  [x, y, w, h]: [number, number, number, number],
  { color = '#ffffff', size = 60, weight = 700, align = 'left' as CanvasTextAlign, most = 3, middle = false } = {},
) {
  let lines: string[] = [];
  for (; ; size *= 0.94) {
    c.font = `${weight} ${size}px ${FONT}`;
    lines = [];
    let now = '';
    for (const word of text.split(' ')) {
      const next = now ? now + ' ' + word : word;
      if (now && c.measureText(next).width > w) {
        lines.push(now);
        now = word;
      } else now = next;
    }
    lines.push(now);
    const fits = lines.length <= most && lines.length * size * 1.16 <= h && lines.every((l) => c.measureText(l).width <= w);
    if (fits || size < 9) break;
  }
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  const left = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
  const top = middle ? y + (h - lines.length * size * 1.16) / 2 : y;
  lines.forEach((l, i) => c.fillText(l, left, top + (i + 0.55) * size * 1.16));
  return top + lines.length * size * 1.16;
}

// ---- Trading chart ----
// Prices wander around a slow rise. A new candle starts every STEP frames and the
// last one is still moving.
const STEP = 16;
const priceAt = (t: number, s: number) =>
  100 + 7 * Math.sin(t * 0.23 + s) + 4.5 * Math.sin(t * 0.61 + s * 2.3) + 2.6 * Math.sin(t * 1.37 + s * 5.1) + 1.8 * Math.sin(t * 2.9 + s * 1.7) + 0.16 * t;
export function candle(i: number, seed: number, upTo = 1) {
  const n = 8;
  const points = Array.from({ length: n + 1 }, (_, k) => priceAt(i + (k / n) * upTo, seed) + 2.2 * (rnd(i * 13 + (k / n) * upTo * 7 + seed) - 0.5) * (k && k < n ? 1 : 0));
  return { open: priceAt(i, seed), close: priceAt(i + upTo, seed), high: Math.max(...points), low: Math.min(...points) };
}
const names = ['ACME', 'ZENO', 'BOLT', 'KITE', 'ORCA', 'NOVA', 'PIXL', 'FERN'];
function chart(c: Pen, w: number, h: number, { text, frame, seed }: ScreenState) {
  const u = Math.min(w, h * 1.3) / 100;
  c.fillStyle = '#0a111f';
  c.fillRect(0, 0, w, h);
  const [top, right, foot] = [12 * u, w > 60 * u ? 15 * u : 0, 13 * u];
  const [cw, ch] = [w - right, h - top - foot];
  const count = Math.max(12, Math.round(cw / (4.3 * u)));
  const t = frame / STEP + 40 + (seed % 17);
  const last = Math.floor(t);
  const list = Array.from({ length: count + 1 }, (_, k) => {
    const i = last - count + k;
    return { i, ...candle(i, seed, i === last ? Math.max(0.06, t - last) : 1) };
  });
  const [lo, hi] = [Math.min(...list.map((p) => p.low)), Math.max(...list.map((p) => p.high))];
  const y = (p: number) => top + ch * (0.94 - (0.86 * (p - lo)) / (hi - lo));
  const slot = cw / (count + 1.2);
  const x = (i: number) => (i - (last - count) + 0.5 - (t - last) * 0.9 + 0.6) * slot;
  c.strokeStyle = '#1c2a42';
  c.lineWidth = Math.max(1, 0.3 * u);
  for (let k = 0; k < 5; k++) {
    const level = top + (ch * (k + 0.5)) / 5;
    c.beginPath();
    c.moveTo(0, level);
    c.lineTo(cw, level);
    c.stroke();
    // The current price has a tag of its own, which needs the room.
    if (right && Math.abs(level - y(list.at(-1)!.close)) > 5.5 * u) {
      const price = lo + ((0.94 - (k + 0.5) / 5) * (hi - lo)) / 0.86;
      write(c, price.toFixed(1), [cw + 1.5 * u, level - 2.5 * u, right - 2 * u, 5 * u], { size: 4 * u, color: '#7f90ad', weight: 500, most: 1 });
    }
  }
  for (let i = last - count; i <= last; i++)
    if (i % 6 === 0) {
      c.beginPath();
      c.moveTo(x(i), top);
      c.lineTo(x(i), h);
      c.stroke();
    }
  c.save();
  c.beginPath();
  c.rect(0, top, cw, h - top);
  c.clip();
  for (const p of list) {
    const up = p.close >= p.open;
    const color = up ? '#22d18b' : '#ff4d5e';
    c.fillStyle = color;
    const px = x(p.i);
    c.fillRect(px - 0.35 * u, y(p.high), 0.7 * u, Math.max(1, y(p.low) - y(p.high)));
    c.fillRect(px - slot * 0.34, Math.min(y(p.open), y(p.close)), slot * 0.68, Math.max(u, Math.abs(y(p.open) - y(p.close))));
    c.globalAlpha = 0.45;
    const volume = (0.25 + 0.75 * rnd(p.i * 3.7 + seed)) * foot * 0.8;
    c.fillRect(px - slot * 0.34, h - volume, slot * 0.68, volume);
    c.globalAlpha = 1;
  }
  // A moving average over the candles.
  c.beginPath();
  for (const p of list) c.lineTo(x(p.i), y((p.open + priceAt(p.i - 2, seed) + priceAt(p.i - 4, seed) + priceAt(p.i - 6, seed)) / 4));
  c.strokeStyle = '#ffc547';
  c.lineWidth = 0.9 * u;
  c.lineJoin = 'round';
  c.stroke();
  c.restore();
  const now = list.at(-1)!;
  const up = now.close >= list[Math.max(0, list.length - 12)].open;
  const tint = up ? '#22d18b' : '#ff4d5e';
  c.setLineDash([1.6 * u, 1.6 * u]);
  c.strokeStyle = tint;
  c.lineWidth = 0.4 * u;
  c.beginPath();
  c.moveTo(0, y(now.close));
  c.lineTo(cw, y(now.close));
  c.stroke();
  c.setLineDash([]);
  if (right) {
    box(c, cw, y(now.close) - 3.4 * u, right, 6.8 * u, u, tint);
    write(c, now.close.toFixed(1), [cw + 1.2 * u, y(now.close) - 3 * u, right - 2 * u, 6 * u], { size: 4.6 * u, color: '#06101c', most: 1, middle: true });
  }
  c.fillStyle = '#111c30';
  c.fillRect(0, 0, w, top - u);
  write(c, linesOf(text)[0] ?? names[seed % names.length], [3 * u, u, w * 0.52, 9 * u], { size: 7 * u, most: 1, middle: true });
  const change = (now.close / list[0].open - 1) * 100;
  write(c, (change < 0 ? '−' : '+') + Math.abs(change).toFixed(2) + '%', [w * 0.56, u, w * 0.44 - 3 * u, 9 * u], { size: 6.4 * u, color: change < 0 ? '#ff4d5e' : '#22d18b', align: 'right', most: 1, middle: true });
}

// ---- Search page ---- the query, then one card for each result
function search(c: Pen, w: number, h: number, { text, frame }: ScreenState) {
  const u = Math.min(w, h * 1.5) / 100;
  const [query = 'search', ...found] = linesOf(text);
  c.fillStyle = '#eef1f6';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#2b6a78';
  c.fillRect(0, 0, w, 4 * u);
  for (const [i, tint] of ['#ffb648', '#ff7a6b', '#8fe0c8'].entries()) {
    c.beginPath();
    c.arc((3 + i * 3.4) * u, 2 * u, u, 0, 7);
    c.fillStyle = tint;
    c.fill();
  }
  const bar = 13 * u;
  box(c, 3 * u, 7.6 * u, w - 6 * u, bar, bar, '#c9d1dd');
  box(c, 3.5 * u, 7.6 * u, w - 7 * u, bar - 0.9 * u, bar, '#ffffff');
  const end = w - 16 * u;
  write(c, query, [8 * u, 7.6 * u, end - 9 * u, bar], { size: 7.4 * u, color: '#1b2430', weight: 600, most: 1, middle: true });
  const typed = Math.min(end - 9 * u, c.measureText(query).width);
  if (frame % 30 < 18) box(c, 8.6 * u + typed, 10.4 * u, 0.7 * u, 7.4 * u, 0, '#2b6a78');
  c.beginPath();
  c.arc(w - 11 * u, 13.2 * u, 2.6 * u, 0, 7);
  c.moveTo(w - 9 * u, 15.2 * u);
  c.lineTo(w - 6.8 * u, 17.4 * u);
  c.strokeStyle = '#2b6a78';
  c.lineWidth = 1.2 * u;
  c.stroke();
  // The first result is the answer: a big card. Others follow in smaller ones.
  let y = 24 * u;
  const room = h - y - 3 * u;
  found.slice(0, 3).forEach((line, i, all) => {
    const tall = i ? (room * 0.42) / (all.length - 1) - 2 * u : all.length > 1 ? room * 0.56 : Math.min(room, 38 * u);
    if (!i) box(c, 3 * u, y, w - 6 * u, tall, 2 * u, '#c9d1dd');
    box(c, 3.3 * u, y, w - 6.6 * u, tall - 0.8 * u, 2 * u, '#ffffff');
    c.fillStyle = i ? '#9fb0c4' : '#2b6a78';
    c.fillRect(3.3 * u, y + 1.6 * u, 1.2 * u, tall - 4 * u);
    const [head, tail] = splitPrice(line);
    if (!i && tail) {
      write(c, head, [7.5 * u, y + 2 * u, w - 15 * u, tall * 0.38], { size: 8.4 * u, color: '#1f4fa8', most: 1, middle: true });
      write(c, tail, [7.5 * u, y + tall * 0.42, w - 15 * u, tall * 0.5], { size: 15 * u, color: '#138a4e', weight: 800, most: 1, middle: true });
    } else write(c, line, [7.5 * u, y + u, w - 15 * u, tall - 3 * u], { size: (i ? 5.6 : 8.4) * u, color: '#1f4fa8', weight: i ? 500 : 700, most: i ? 1 : 2, middle: true });
    y += tall + 2 * u;
  });
  for (; y < h - 6 * u && found.length < 2; y += 9 * u) {
    box(c, 4 * u, y + u, w * 0.5, 2.6 * u, u, '#b9c6e2');
    box(c, 4 * u, y + 4.8 * u, w * 0.74, 1.8 * u, u, '#d3d9e3');
  }
}
// "Quantitative Trader - $500,000" as a name and an amount.
export function splitPrice(line: string): [string, string] {
  const at = line.search(/[$€£]\s?\d/);
  if (at < 0) {
    const dash = line.split(/\s+[-–—]\s+/);
    return [dash[0], dash.slice(1).join(' - ')];
  }
  return [line.slice(0, at).replace(/[\s\-–—:,]+$/, ''), line.slice(at)];
}

// ---- Video lesson ---- a player with the title on a chalk-colored first slide
function lesson(c: Pen, w: number, h: number, { text, frame }: ScreenState) {
  const u = Math.min(w, h * 1.5) / 100;
  const list = linesOf(text);
  const [name, part] = list.length > 1 ? [list[0], list.slice(1).join(' ')] : splitPrice(list[0] ?? 'Lesson 1');
  c.fillStyle = '#101319';
  c.fillRect(0, 0, w, h);
  const foot = 11 * u;
  const grade = c.createLinearGradient(0, 0, w, h);
  grade.addColorStop(0, '#234e8f');
  grade.addColorStop(1, '#3a2a78');
  box(c, 2 * u, 2 * u, w - 4 * u, h - foot - 2 * u, 1.5 * u, '#234e8f');
  c.fillStyle = grade;
  c.fillRect(2.6 * u, 2.6 * u, w - 5.2 * u, h - foot - 3.2 * u);
  // Building blocks, drawn plainly.
  for (const [i, tint] of ['#ffce4a', '#6fd3ff', '#ff8f7a'].entries()) box(c, w - (27 - i * 7) * u, 6 * u + (i % 2) * 3 * u, 6 * u, 6 * u, u, tint);
  write(c, name, [7 * u, h * 0.2, w - 14 * u, h * 0.32], { size: 13.5 * u, weight: 800, most: 2, middle: true });
  if (part) {
    c.font = `700 ${7 * u}px ${FONT}`;
    const wide = Math.min(w - 14 * u, c.measureText(part).width + 7 * u);
    box(c, 7 * u, h * 0.56, wide, 11 * u, 2 * u, '#ffce4a');
    write(c, part, [9 * u, h * 0.56, wide - 4 * u, 11 * u], { size: 7 * u, color: '#1c1a2c', most: 1, middle: true, align: 'center' });
  }
  const played = 0.06 + ((frame / 30 / 90) % 0.9);
  box(c, 12 * u, h - 6.2 * u, w - 34 * u, 1.6 * u, u, '#4a505e');
  box(c, 12 * u, h - 6.2 * u, (w - 34 * u) * played, 1.6 * u, u, '#ff6a4d');
  c.beginPath();
  c.arc(12 * u + (w - 34 * u) * played, h - 5.4 * u, 1.7 * u, 0, 7);
  c.fillStyle = '#ffffff';
  c.fill();
  c.fillRect(5 * u, h - 8 * u, 1.6 * u, 5.2 * u);
  c.fillRect(7.8 * u, h - 8 * u, 1.6 * u, 5.2 * u);
  const time = Math.floor(played * 742);
  write(c, Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0'), [w - 19 * u, h - 8.6 * u, 15 * u, 6.6 * u], { size: 4.6 * u, color: '#c9cfdb', weight: 500, most: 1, align: 'right', middle: true });
}

// ---- Title card ---- one bold line, and an accent line for a price or a subtitle
function title(c: Pen, w: number, h: number, { text, frame }: ScreenState) {
  const u = Math.min(w, h * 1.5) / 100;
  const list = linesOf(text);
  const [head, tail] = list.length > 1 ? [list[0], list.slice(1).join(' ')] : splitPrice(list[0] ?? '');
  const grade = c.createLinearGradient(0, 0, 0, h);
  grade.addColorStop(0, '#171235');
  grade.addColorStop(1, '#4b1d6b');
  c.fillStyle = grade;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h * 0.42);
  c.rotate(frame / 260);
  c.fillStyle = 'rgba(255,206,90,0.09)';
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(w, -w * 0.12);
    c.lineTo(w, w * 0.12);
    c.fill();
  }
  c.restore();
  write(c, head, [5 * u, h * 0.08, w - 10 * u, h * (tail ? 0.5 : 0.84)], { size: 19 * u, weight: 900, align: 'center', most: 3, middle: true });
  if (!tail) return;
  const pulse = 1 + 0.015 * Math.sin(frame / 7);
  const [bw, bh] = [(w - 12 * u) * pulse, h * 0.26 * pulse];
  box(c, (w - bw) / 2, h * 0.77 - bh / 2, bw, bh, 3 * u, '#ffce3a');
  write(c, tail, [9 * u, h * 0.77 - bh / 2, w - 18 * u, bh], { size: 13 * u, weight: 900, color: '#2a1140', align: 'center', most: 1, middle: true });
}

// ---- Online class ---- people in tiles, drawn from their looks
const walls = ['#c9b79c', '#8fb3bf', '#b7a3c9', '#a9bd94', '#d3a58c', '#93a2c4', '#c4b3a4', '#9cbcae', '#bfa0a9'];
function person(c: Pen, { look, id }: Tile, x: number, y: number, w: number, h: number, n: number, { frame, talking }: ScreenState) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.fillStyle = walls[n % walls.length];
  c.fillRect(x, y, w, h);
  // A shelf or a window behind them.
  const s = Math.min(w / 300, h / 230);
  c.fillStyle = 'rgba(60,40,40,0.16)';
  if (n % 2) for (const k of [0.16, 0.42]) c.fillRect(x, y + h * k, w, 7 * s);
  else c.fillRect(x + w * 0.08, y + h * 0.1, w * 0.28, h * 0.42);
  c.translate(x + w / 2, y + h * 0.53 + 2.2 * s * Math.sin(frame / 19 + n * 2));
  c.scale(s * 1.12, s * 1.12);
  const { skin, hair, top, glasses, headwear, face } = look;
  const bald = hair.style === 'bald';
  const long = ['long', 'bob', 'pigtails', 'ponytail'].includes(hair.style);
  if (long) box(c, -86, -74, 172, hair.style === 'long' ? 190 : 150, 44, hair.color);
  if (hair.style === 'bun') box(c, -34, -122, 68, 60, 30, hair.color);
  // Shoulders and an open collar.
  box(c, -122, 74, 244, 150, 22, top.color);
  c.fillStyle = top.inner;
  if (['blazer', 'jacket', 'vest'].includes(top.style)) c.fillRect(-34, 74, 68, 150);
  box(c, -72, -76, 144, 156, 30, skin);
  if (face.beard === 'full') box(c, -74, 26, 148, 66, 30, face.beardColor ?? hair.color);
  c.save();
  c.translate(0, 6);
  c.scale(0.72, 0.72);
  const mine = talking && talking.id !== undefined && talking.id === id;
  drawFace(c, { look: face, expression: 'neutral', open: mine ? talking.open : 0, blink: (frame + n * 37) % 97 < 4, gaze: 0.35 * Math.sin(frame / 41 + n), surprise: 0, dance: 0 });
  c.restore();
  if (!bald) {
    box(c, -80, -92, 160, 44, 24, hair.color);
    box(c, -80, -80, 20, hair.style === 'short' || hair.style === 'buzz' ? 50 : 74, 9, hair.color);
    box(c, 60, -80, 20, hair.style === 'short' || hair.style === 'buzz' ? 50 : 74, 9, hair.color);
    if (['messy', 'spiky', 'curly', 'fringe', 'swept'].includes(hair.style)) for (let i = 0; i < 7; i++) box(c, -78 + i * 22, -98 + 7 * (i % 2), 26, 58, 13, hair.color);
  }
  if (glasses) {
    c.strokeStyle = glasses.color;
    c.lineWidth = 5;
    for (const d of [-1, 1]) {
      c.beginPath();
      c.roundRect(d * 27 - 21, -14, 42, 38, glasses.style === 'round' ? 19 : 8);
      c.stroke();
    }
  }
  if (headwear && !['headphones', 'bow', 'headband'].includes(headwear.kind)) {
    box(c, -84, -118, 168, 70, 34, headwear.color);
    box(c, headwear.kind === 'beanie' ? -86 : -98, -62, headwear.kind === 'beanie' ? 172 : 196, headwear.kind === 'beanie' ? 24 : 12, 6, headwear.kind === 'beanie' ? headwear.trim : headwear.color);
  }
  if (headwear?.kind === 'headphones') for (const d of [-1, 1]) box(c, d * 82 - 15, -22, 30, 56, 12, headwear.color);
  c.restore();
}
function microphone(c: Pen, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = '#e8394a';
  c.fill();
  box(c, x - r * 0.22, y - r * 0.6, r * 0.44, r * 0.8, r * 0.22, '#ffffff');
  c.strokeStyle = '#ffffff';
  c.lineWidth = r * 0.13;
  c.beginPath();
  c.arc(x, y - r * 0.02, r * 0.42, 0.15, Math.PI - 0.15);
  c.moveTo(x, y + r * 0.4);
  c.lineTo(x, y + r * 0.64);
  c.moveTo(x - r * 0.6, y - r * 0.62);
  c.lineTo(x + r * 0.6, y + r * 0.62);
  c.stroke();
}
export const gridOf = (n: number, wide: boolean) => {
  const across = n < 2 ? 1 : n < 5 ? (wide || n > 2 ? 2 : 1) : 3;
  return [across, Math.ceil(n / across)] as const;
};
function classroom(c: Pen, w: number, h: number, state: ScreenState) {
  const u = Math.min(w, h * 1.5) / 100;
  const tiles = state.tiles ?? [];
  c.fillStyle = '#15181f';
  c.fillRect(0, 0, w, h);
  const foot = 8 * u;
  const [across, rows] = gridOf(tiles.length, w > h);
  const gap = 1.2 * u;
  const [tw, th] = [(w - gap * (across + 1)) / across, (h - foot - gap * (rows + 1)) / Math.max(1, rows)];
  tiles.forEach((tile, i) => {
    const row = Math.floor(i / across);
    const short = row === rows - 1 ? tiles.length - across * (rows - 1) : across; // a short last row is centered
    const x = gap + (i % across) * (tw + gap) + ((across - short) * (tw + gap)) / 2,
      y = gap + row * (th + gap);
    person(c, tile, x, y, tw, th, i, state);
    const size = Math.min(6 * u, th * 0.17);
    c.font = `700 ${size}px ${FONT}`;
    const wide = Math.min(tw - 2 * u, c.measureText(tile.name).width + size * 1.1);
    box(c, x + u, y + th - size * 1.6 - u, wide, size * 1.6, u, 'rgba(12,14,20,0.78)');
    write(c, tile.name, [x + u, y + th - size * 1.6 - u, wide, size * 1.6], { size, most: 1, align: 'center', middle: true });
    if (tile.muted) microphone(c, x + tw - Math.min(8 * u, th * 0.17), y + Math.min(8 * u, th * 0.17), Math.min(6 * u, th * 0.13));
    if (state.talking?.id !== undefined && state.talking.id === tile.id) {
      c.strokeStyle = '#4ee08c';
      c.lineWidth = 0.9 * u;
      c.strokeRect(x, y, tw, th);
    }
  });
  for (const [i, tint] of ['#39404d', '#39404d', '#e8394a', '#39404d', '#39404d'].entries()) box(c, w / 2 + (i - 2) * 9 * u - 3.6 * u, h - foot + 1.2 * u, 7.2 * u, 5 * u, 2.5 * u, tint);
}

// ---- Code editor, messages and a plain document ----
function code(c: Pen, w: number, h: number, { text, frame, seed }: ScreenState) {
  const u = Math.min(w, h * 1.5) / 100;
  c.fillStyle = '#161a24';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#222838';
  c.fillRect(0, 0, w, 10 * u);
  write(c, linesOf(text)[0] ?? 'two_sum.py', [4 * u, 0, w - 8 * u, 10 * u], { size: 5.4 * u, color: '#d6dcec', most: 1, middle: true });
  const tints = ['#ff8fa3', '#7fd1ff', '#ffd166', '#9be28f', '#c9b6ff'];
  const rows = Math.floor((h - 13 * u) / (5.4 * u));
  // The last line is still being typed.
  const total = rows - 1 + Math.floor(frame / 45);
  for (let r = 0; r < rows; r++) {
    const n = total - rows + 1 + r;
    const y = 13 * u + r * 5.4 * u;
    write(c, String(n + 1), [1.5 * u, y - u, 5 * u, 5 * u], { size: 3.2 * u, color: '#566078', weight: 500, most: 1, align: 'right' });
    let x = (9 + 5 * Math.floor(rnd(n * 3 + seed) * 3)) * u;
    const stop = r === rows - 1 ? x + ((frame % 45) / 45) * 50 * u : w;
    for (let k = 0; k < 2 + rnd(n + seed) * 3; k++) {
      const long = (6 + 15 * rnd(n * 7 + k * 3 + seed)) * u;
      if (x + long > w - 4 * u) break;
      if (x < stop) box(c, x, y, Math.min(long, stop - x), 2.7 * u, u, tints[Math.floor(rnd(n * 5 + k + seed) * 5)]);
      x += long + 2 * u;
    }
  }
}
function messages(c: Pen, w: number, h: number, { text }: ScreenState) {
  const u = w / 50;
  c.fillStyle = '#dcecf5';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#4d9fc7';
  c.fillRect(0, 0, w, 10 * u);
  const list = linesOf(text);
  let y = 14 * u;
  for (const [i, line] of (list.length ? list : ['', '', '']).entries()) {
    const mine = i % 2 === 1;
    const wide = w * 0.76;
    if (!line) {
      box(c, mine ? w - wide * 0.7 - 3 * u : 3 * u, y, wide * 0.7, 12 * u, 4 * u, mine ? '#4cc38a' : '#ffffff');
      y += 16 * u;
      continue;
    }
    c.save();
    c.globalAlpha = 0;
    const end = write(c, line, [0, 0, wide - 6 * u, h * 0.4], { size: 6.4 * u, most: 4 });
    c.restore();
    box(c, mine ? w - wide - 3 * u : 3 * u, y, wide, end + 4 * u, 4 * u, mine ? '#4cc38a' : '#ffffff');
    write(c, line, [(mine ? w - wide - 3 * u : 3 * u) + 3 * u, y + 2 * u, wide - 6 * u, h * 0.4], { size: 6.4 * u, most: 4, color: mine ? '#ffffff' : '#20303c', weight: 600 });
    y += end + 7 * u;
  }
}
function page(c: Pen, w: number, h: number, { text, seed }: ScreenState) {
  const u = Math.min(w, h * 1.5) / 100;
  c.fillStyle = '#3f74c4';
  c.fillRect(0, 0, w, h);
  box(c, 12 * u, 7 * u, w - 24 * u, h, 2 * u, '#f7f9fc');
  let y = 13 * u;
  if (text) y = write(c, linesOf(text).join(' '), [18 * u, y, w - 36 * u, h * 0.5], { size: 9 * u, color: '#22304a' }) + 3 * u;
  else box(c, 18 * u, y, w * 0.42, 5 * u, u, '#33507f'), (y += 10 * u);
  for (let i = 0; y < h; y += 5.4 * u, i++) box(c, 18 * u, y, (w - 36 * u) * (i % 5 === 4 ? 0.5 : 0.82 + 0.18 * rnd(i + seed)), 2 * u, u, '#bcc8da');
}

// A fuel pump: what it costs so far, and how much has gone in.
function meter(c: Pen, w: number, h: number, { frame }: ScreenState) {
  c.fillStyle = '#10161a';
  c.fillRect(0, 0, w, h);
  const filled = 8.4 + frame * 0.021;
  for (const [i, [name, value]] of [['$', (filled * 3.49).toFixed(2)], ['GAL', filled.toFixed(3)]].entries()) {
    const y = h * (0.06 + 0.47 * i);
    box(c, w * 0.04, y, w * 0.92, h * 0.41, h * 0.05, '#c7d8b4');
    write(c, name, [w * 0.08, y, w * 0.2, h * 0.41], { size: h * (i ? 0.13 : 0.24), color: '#1c2a1e', most: 1, middle: true });
    write(c, value, [w * 0.26, y, w * 0.67, h * 0.41], { size: h * 0.32, color: '#1c2a1e', most: 1, align: 'right', middle: true });
  }
}
const painters: Record<ScreenKind, (c: Pen, w: number, h: number, s: ScreenState) => void> = {
  chart, search, lesson, class: classroom, title, code, messages, page, meter,
};
export function drawScreen(c: Pen, w: number, h: number, state: ScreenState) {
  c.save();
  c.setLineDash([]);
  c.globalAlpha = 1;
  painters[state.kind](c, w, h, state);
  c.restore();
}
