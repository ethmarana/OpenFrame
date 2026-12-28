import { Color } from 'three';
import type { FaceState } from './face.ts';

// The face for looks with a colored iris: very large, low, wide-set eyes with a
// heavy winged lash line, thin brows far above them and a tiny mouth. Drawn in the
// same units as drawFace. Follows references/girlface_reference.
type P = [number, number];
const ink = '#1a1012';
const X = 91, // middle of each eye
  Y = 40,
  SIZE = 0.95,
  MOUTH = 105;

// One eye, measured from its middle, with the outer corner toward +x.
const lashTop: P[] = [[-60, 4], [-52, -17], [-36, -31], [-12, -39], [8, -40.5], [21, -39]];
const lashOuter: P[] = [
  [28, -43], [33, -52], [32, -37], [45, -32.5], [53, -36], [59, -45], [57, -29], [67, -26], [77, -29],
  [66, -8], [55, 11], [64, 14], [52, 17], [45, 24], [54, 28], [41, 28], [32, 34],
];
const lashInner: P[] = [[42, 19], [46.5, 5], [45, -9], [35, -16.5], [22, -20], [-4, -24], [-32, -21], [-49, -8]];
const ball: P[] = [[-50, -8], [-32, -24], [-4, -28], [22, -23], [36, -19], [46, -9], [47, 5], [43, 19], [33, 33], [22, 40], [-6, 43], [-34, 37], [-47, 20]];
const lower: P[] = [[-38, 34], [-22, 40], [-6, 42.5], [10, 42.5], [26, 38]];

type Eye = {
  open?: number; // height of the upper lid, 1 at rest
  low?: number; // depth of the lower lid
  tilt?: number; // lowers the outer corner; negative lowers the inner one
  iris?: number;
  brow: [inner: number, middle: number, outer: number]; // up from rest
};
const eyes: Record<FaceState['expression'], Eye> = {
  neutral: { brow: [0, 0, 0] },
  happy: { brow: [4, 8, 4] },
  sad: { open: 0.8, tilt: 0.17, brow: [17, 4, -9] },
  angry: { open: 0.86, low: 0.9, tilt: -0.24, iris: 0.92, brow: [-29, -15, 5] },
  surprised: { open: 1.2, low: 1.08, iris: 0.82, brow: [12, 15, 11] },
  scared: { open: 1.16, low: 1.08, iris: 0.5, brow: [20, 11, -4] },
  smug: { open: 0.5, low: 0.86, brow: [-10, -6, -3] },
  embarrassed: { open: 0.74, low: 0.92, tilt: 0.08, brow: [14, 6, -5] },
  love: { open: 1.08, brow: [8, 12, 7] },
  'eyes-closed': { brow: [-2, -2, -2] },
};

export function drawDollFace(c: CanvasRenderingContext2D, state: FaceState) {
  const { look, gaze } = state;
  const expression = state.surprise > 0.5 && state.expression === 'neutral' ? 'surprised' : state.expression;
  const startled = expression === 'surprised' ? 0 : 0.18 * state.surprise;
  const shut = expression === 'happy' ? 'up' : state.blink || expression === 'eyes-closed' ? 'down' : null;
  const eye = eyes[expression];
  const tone = (k: number, to = '#0b0f0e') => '#' + new Color(look.iris).lerp(new Color(to), k).getHexString();
  const lips = look.lips ?? '#8a3b40';
  const browInk = look.browColor ?? ink;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // A smooth closed or open curve through points; sharp ones keep their corner.
  const trace = (points: P[]) => points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  const curve = (points: P[]) => {
    points.forEach(([x, y], i) => {
      if (!i) return c.moveTo(x, y);
      const next = points[i + 1];
      if (next) c.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
      else c.lineTo(x, y);
    });
  };
  // A brush stroke along a bend, thick in the middle and gone at both ends.
  const brush = ([a, b, e]: [P, P, P], width: number, color: string, start = 0) => {
    const at = (u: number): P => [0, 1].map((i) => a[i] * (1 - u) ** 2 + 2 * b[i] * u * (1 - u) + e[i] * u * u) as P;
    const edge: P[] = [],
      back: P[] = [];
    for (let i = 0; i <= 20; i++) {
      const u = i / 20,
        [x, y] = at(u),
        [p, q] = [at(Math.max(0, u - 0.02)), at(Math.min(1, u + 0.02))];
      const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const w = (width / 2) * Math.max(start * (1 - u), Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.02)) ** 0.7);
      edge.push([x - ((q[1] - p[1]) / n) * w, y + ((q[0] - p[0]) / n) * w]);
      back.unshift([x + ((q[1] - p[1]) / n) * w, y - ((q[0] - p[0]) / n) * w]);
    }
    c.beginPath();
    trace([...edge, ...back]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  const oval = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  };
  const heart = (x: number, y: number, r: number, color: string) => {
    c.beginPath();
    c.moveTo(x, y + r);
    c.bezierCurveTo(x - r * 1.9, y - r * 0.25, x - r * 0.95, y - r * 1.45, x, y - r * 0.45);
    c.bezierCurveTo(x + r * 0.95, y - r * 1.45, x + r * 1.9, y - r * 0.25, x, y + r);
    c.fillStyle = color;
    c.fill();
  };

  const strong = expression === 'embarrassed' || expression === 'love';
  for (const d of [-1, 1]) {
    c.save();
    c.translate(d * X, Y);
    c.scale(d * SIZE, SIZE);
    // Blush under the outer half of the eye, with fine slanted strokes. These lean
    // the same way on both cheeks.
    if (look.blush || strong) {
      const glow = c.createRadialGradient(12, 56, 3, 12, 56, 50);
      const k = strong ? 0.78 : 0.46;
      glow.addColorStop(0, 'rgba(238,92,98,' + k + ')');
      glow.addColorStop(0.45, 'rgba(238,92,98,' + 0.55 * k + ')');
      glow.addColorStop(1, 'rgba(238,92,98,0)');
      c.fillStyle = glow;
      c.fillRect(-42, 2, 112, 98);
      for (const x of [-24, -13, 0, 11, 24]) {
        const long = 14 + (x > 5 ? 5 : 0);
        brush([[x + d * 3, 58], [x, 58 + long / 2], [x - d * 4, 58 + long]], strong ? 3.2 : 1.9, 'rgba(158,48,56,' + (strong ? 0.85 : 0.62) + ')');
      }
    }
    // Brows.
    const [inner, middle, outer] = expression === 'smug' && d > 0 ? [6, 15, 9] : eye.brow;
    const lift = startled * 60;
    brush([[-54, -88 - inner - lift], [2, -110 - middle - lift], [58, -83 - outer - lift]],
      { thin: 4.6, normal: 6.5, thick: 9 }[look.brows], browInk);

    if (shut) {
      // Closed lids keep the wing and the spikes.
      const up = shut === 'up';
      const [end, bend] = up ? [22, -44] : [12, 52];
      const on = (u: number): P => [-48 + 100 * u, end * (1 - 2 * u * (1 - u)) + bend * 2 * u * (1 - u)];
      const top: P[] = [],
        under: P[] = [];
      for (let i = 0; i <= 24; i++) {
        const u = i / 24,
          [x, y] = on(u),
          w = 1 + 5.2 * Math.sin(Math.PI * u * 0.86) ** 0.8 + 1.5 * u;
        top.push([x, y - w]);
        under.unshift([x, y + w * 0.75]);
      }
      c.beginPath();
      trace([...top, [66, up ? 21 : 2], ...under]);
      c.closePath();
      c.fillStyle = ink;
      c.fill();
      for (const u of up ? [0.8, 0.92] : [0.62, 0.78, 0.92]) {
        const [x, y] = on(u);
        const way = up ? -1 : 1;
        c.beginPath();
        trace([[x - 4, y], [x + 11, y + way * (up ? 13 : 15)], [x + 5, y - way * 1]]);
        c.closePath();
        c.fill();
      }
      if (!up) brush([[-34, 0], [6, 12], [46, -4]], 2, 'rgba(70,34,30,0.6)');
      c.restore();
      continue;
    }

    const open = (eye.open ?? 1) + startled,
      low = eye.low ?? 1,
      tilt = eye.tilt ?? 0;
    // Lids move toward the middle of the eye.
    const lid = ([x, y]: P): P => [x, (y < 12 ? 12 + (y - 12) * open : 12 + (y - 12) * low) + tilt * x * (y < 12 ? 1 : 0.35)];
    const round = ball.map(lid);
    c.save();
    c.beginPath();
    trace(round);
    c.closePath();
    const white = c.createLinearGradient(0, -26, 0, 40);
    white.addColorStop(0, '#b9b0b4');
    white.addColorStop(0.5, '#ece5e4');
    white.addColorStop(0.56, '#fffdfa');
    c.fillStyle = white;
    c.fill();
    c.clip();
    // The iris fills the inner part of the eye and slides with the gaze.
    const side = 8 * gaze + (expression === 'embarrassed' ? 13 : expression === 'smug' ? 5 : 0);
    const size = eye.iris ?? 1;
    c.translate(-12 + d * side + (1 - size) * 10, 3 + (1 - open) * 8 + tilt * -8);
    c.scale(d * size, size); // light falls from the same side on both eyes
    if (expression === 'love') {
      oval(0, 0, 38, 41, '#5b1230');
      oval(0, 3, 34, 37, '#d23c6c');
      heart(0, 6, 25, '#ffc2d4');
      heart(0, 6, 19, '#ff5d8f');
    } else {
      oval(0, 0, 38.5, 41.5, tone(0.86));
      const glass = c.createLinearGradient(0, -36, 0, 38);
      glass.addColorStop(0, tone(0.9));
      glass.addColorStop(0.32, tone(0.74));
      glass.addColorStop(0.66, tone(0.12));
      glass.addColorStop(1, tone(0.5, '#eef6dc'));
      oval(0, 0, 34, 38, glass);
      // Streaks run down the iris and bow with its edge.
      for (const x of [-27, -20, 19, 26]) brush([[x * 0.8, -24], [x * 1.12, 2], [x * 0.62, 24]], 4.2, tone(0.7));
      for (const x of [-23, -15, 14, 23]) brush([[x * 0.7, 2], [x * 1.05, 17], [x * 0.55, 33]], 3, tone(0.62, '#f4fbe2'));
      // The pupil narrows to a point.
      c.beginPath();
      curve([[-16, -32], [-18, -8], [-11, 12], [-1, 28], [-1, 28], [8, 12], [15, -8], [14, -32], [0, -36]]);
      c.closePath();
      c.fillStyle = tone(0.88);
      c.fill();
      c.beginPath();
      curve([[-9, -4], [-7, 8], [-1, 20], [-1, 20], [6, 8], [8, -4], [0, -10]]);
      c.closePath();
      c.fillStyle = tone(0.74);
      c.fill();
    }
    const k = 1 / Math.max(0.7, size);
    c.save();
    c.scale(k, k);
    c.rotate(0.18);
    oval(-13, -12, 6.4, 8.6, '#ffffff');
    oval(-4, -14, 1.9, 4.6, '#ffffff');
    c.restore();
    oval(10 * k, 9 * k, 2.6 * k, 2.6 * k, '#ffffff');
    if (size > 0.7) {
      oval(24, 24, 6, 5.4, tone(0.86));
      oval(24, 24, 4.4, 3.9, '#ffffff');
    }
    c.restore();
    // The lashes go over everything.
    const line = [...lashTop, ...lashOuter].map(lid);
    c.beginPath();
    c.moveTo(...line[0]);
    line.slice(1, 6).forEach(([x, y], i) => {
      const next = line[i + 2];
      c.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
    });
    line.slice(6).forEach(([x, y]) => c.lineTo(x, y));
    lashInner.map(lid).forEach(([x, y], i, all) => {
      const next = all[i + 1] ?? line[0];
      c.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
    });
    c.closePath();
    c.fillStyle = ink;
    c.fill();
    c.beginPath();
    curve(lower.map(lid));
    c.lineWidth = 2.6;
    c.strokeStyle = '#3a1f1f';
    c.stroke();
    if (look.lashes)
      for (const x of [-9, 12]) {
        const [a, y] = lid([x, 42]);
        brush([[a - 5, y - 1], [a + 2, y + 1], [a + 4, y + 7]], 4, '#3a1f1f', 1);
      }
    brush([lid([16, 45]), lid([36, 44]), lid([50, 32])], 1.8, 'rgba(150,60,60,0.55)');
    // The crease of the lid.
    const [from, bend, to] = ([[-42, -36], [2, -67], [52, -38]] as P[]).map(lid);
    brush([from, bend, to], 2.6, 'rgba(52,26,24,0.85)');
    c.restore();
  }

  // Mouth: tiny, but it opens and bends enough to read.
  const talk = Math.max(state.open, 0.7 * state.dance);
  const speak = talk > 0.12;
  const mx = 3 * gaze;
  const hole = (w: number, top: number, sag: number, h: number, teeth: boolean) => {
    const shape = () => {
      c.beginPath();
      c.moveTo(mx - w, top);
      c.quadraticCurveTo(mx, top + sag, mx + w, top);
      c.bezierCurveTo(mx + w * 0.86, top + h * 1.3, mx - w * 0.86, top + h * 1.3, mx - w, top);
      c.closePath();
    };
    shape();
    c.fillStyle = '#4a1420';
    c.fill();
    c.save();
    c.clip();
    oval(mx, top + h * 1.05, w * 0.72, h * 0.45, '#e8747a');
    if (teeth) {
      c.beginPath();
      c.moveTo(mx - w, top - 3);
      c.quadraticCurveTo(mx, top + sag - 1, mx + w, top - 3);
      c.lineWidth = 8;
      c.strokeStyle = '#fffaf4';
      c.stroke();
    }
    c.restore();
    shape();
    c.lineWidth = 2.6;
    c.strokeStyle = lips;
    c.stroke();
  };
  const bent = (w: number, bend: number, width = 3.4) => brush([[mx - w, MOUTH + bend * 0.3], [mx, MOUTH - bend], [mx + w, MOUTH + bend * 0.3]], width, lips, 0.6);
  const wave = (w: number, h: number, n: number) => {
    c.beginPath();
    for (let i = 0; i <= 24; i++) c.lineTo(mx - w + (2 * w * i) / 24, MOUTH + h * Math.sin((i / 24) * Math.PI * n));
    c.lineWidth = 3.4;
    c.strokeStyle = lips;
    c.stroke();
  };
  if (expression === 'happy') hole(20 + 2 * talk, MOUTH - 9, 5, 14 + 6 * talk, true);
  else if (expression === 'love') hole(15 + 2 * talk, MOUTH - 7, 4, 11 + 8 * talk, true);
  else if (expression === 'surprised') hole(8 + talk, MOUTH - 7, -6, 14 + 4 * talk, false);
  else if (expression === 'scared') speak ? hole(16, MOUTH - 4, -7, 7 + 9 * talk, false) : wave(16, 3, 5);
  else if (expression === 'sad') speak ? hole(14, MOUTH, -8, 5 + 9 * talk, false) : bent(16, 10, 4.6);
  else if (expression === 'angry') speak ? hole(17, MOUTH - 2, -9, 6 + 11 * talk, true) : bent(17, 8, 5);
  else if (expression === 'smug') {
    if (speak) hole(13, MOUTH - 5, 5, 4 + 9 * talk, false);
    else brush([[mx - 13, MOUTH + 1], [mx + 9, MOUTH + 8], [mx + 21, MOUTH - 9]], 4.4, lips, 0.6);
  } else if (expression === 'embarrassed') speak ? hole(10, MOUTH - 3, -3, 3 + 9 * talk, false) : wave(13, 2.6, 3);
  else if (speak) hole(12 + 3 * talk, MOUTH - 5, 1, 3 + 14 * talk, false);
  else {
    // At rest, a thin line with darker corners and a touch of color between.
    brush([[mx - 11, MOUTH + 1], [mx, MOUTH - 1], [mx + 11, MOUTH + 1]], 5, 'rgba(214,110,112,0.75)');
    bent(16, 3, 2.8);
  }

  const drop = (x: number, y: number, r: number) => {
    c.beginPath();
    c.moveTo(x, y - r * 1.9);
    c.quadraticCurveTo(x + r * 1.15, y - r * 0.3, x + r, y + r * 0.25);
    c.arc(x, y + r * 0.25, r, 0, Math.PI);
    c.quadraticCurveTo(x - r * 1.15, y - r * 0.3, x, y - r * 1.9);
    c.fillStyle = '#a6dbf7';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#4a8dbd';
    c.stroke();
  };
  if (expression === 'sad') drop(-62, 89, 7.5);
  if (expression === 'scared' || expression === 'embarrassed') drop(22, -50, 8);
}
