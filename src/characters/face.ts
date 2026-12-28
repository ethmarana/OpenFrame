import { rnd } from './shared.ts';
import type { FaceExpression, Look } from './look.ts';

export type FaceState = {
  look: Look['face'];
  expression: FaceExpression;
  open: number; // speech, 0 to 1
  blink: boolean;
  gaze: number; // -1 to 1 follows the head
  surprise: number;
  dance: number;
};
export const inkColor = '#180f16';

// How much each expression reddens (or pales) the whole head.
export const flush: Partial<Record<FaceExpression, [color: string, amount: number]>> = {
  embarrassed: ['#ec5a55', 0.3],
  angry: ['#e0402f', 0.2],
  love: ['#f07a86', 0.12],
  scared: ['#a9bccb', 0.24],
};

// Flat drawn features on a transparent canvas, 384 x 256 units with the origin
// between the eyes. Follows references/face_reference: solid eyes, thin lines.
export function drawFace(c: CanvasRenderingContext2D, state: FaceState) {
  const { look, open, dance } = state;
  const ink = inkColor;
  // The react gesture and the surprised expression share one drawing.
  const expression = state.surprise > 0.5 && state.expression === 'neutral' ? 'surprised' : state.expression;
  const s = expression === 'surprised' ? Math.max(state.surprise, 0.999) : state.surprise;
  const shut = state.blink || expression === 'eyes-closed';
  const shift = 9 * state.gaze + (expression === 'embarrassed' ? 7 : expression === 'smug' ? 3 : 0);
  const [ew, eh] = { oval: [13.5, 25], round: [16.5, 23], small: [10.5, 17] }[look.eyes];
  const brow = { thin: look.iris ? 2.4 : 4.5, normal: 7, thick: 11 }[look.brows];
  const browInk = look.browColor ?? ink;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  function oval(x: number, y: number, w: number, h: number, color: string, outline = 0, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
    if (outline) {
      c.strokeStyle = ink;
      c.lineWidth = outline;
      c.stroke();
    }
  }
  function line(points: number[], width: number, color = ink) {
    const [x, y, cx, cy, ex, ey] = points;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(cx, cy, ex, ey);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  function wavy(x: number, y: number, w: number, h: number, n: number, width: number) {
    c.beginPath();
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      c.lineTo(x - w + 2 * w * u, y + h * Math.sin(u * Math.PI * n));
    }
    c.lineWidth = width;
    c.strokeStyle = ink;
    c.stroke();
  }
  function heart(x: number, y: number, r: number, color: string) {
    c.beginPath();
    c.moveTo(x, y + r);
    c.bezierCurveTo(x - r * 1.9, y - r * 0.25, x - r * 0.95, y - r * 1.45, x, y - r * 0.45);
    c.bezierCurveTo(x + r * 0.95, y - r * 1.45, x + r * 1.9, y - r * 0.25, x, y + r);
    c.fillStyle = color;
    c.fill();
  }
  function drop(x: number, y: number, r: number) {
    c.beginPath();
    c.moveTo(x, y - r * 1.9);
    c.quadraticCurveTo(x + r * 1.15, y - r * 0.3, x + r, y + r * 0.25);
    c.arc(x, y + r * 0.25, r, 0, Math.PI);
    c.quadraticCurveTo(x - r * 1.15, y - r * 0.3, x, y - r * 1.9);
    c.fillStyle = '#8fd0f5';
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = '#3c80b4';
    c.stroke();
  }

  // Skin details first, under the ink.
  if (look.freckles)
    for (const d of [-1, 1])
      for (const [x, y] of [[66, 42], [77, 36], [87, 43], [76, 49]]) oval(d * x, y, 2.5, 2.3, 'rgba(150,80,45,0.55)');
  const warm = expression === 'embarrassed' || expression === 'love' ? 1 : expression === 'happy' ? 0.55 : look.blush ? 0.5 : 0;
  if (warm)
    for (const d of [-1, 1]) {
      const x = d * 80 + shift * 0.5;
      oval(x, 47, 21, 11.5, 'rgba(240,88,96,' + 0.52 * warm + ')');
      if (warm === 1) for (const k of [-10, 0, 10]) line([x + k + 4, 41, x + k, 47, x + k - 4, 53], 2.8, 'rgba(196,40,62,0.75)');
    }
  if (look.wrinkles) {
    const fold = 'rgba(96,48,32,0.42)';
    for (const d of [-1, 1]) {
      line([d * 68, 6, d * 77, 3, d * 84, -3], 2.8, fold);
      line([d * 68, 14, d * 78, 14, d * 86, 12], 2.8, fold);
      line([d * 33, 41, d * 45, 47, d * 57, 42], 2.8, fold);
      line([d * 41, 52, d * 49, 62, d * 44, 75], 3, fold);
    }
    line([-32, -62, 0, -66, 32, -62], 2.8, fold);
  }
  if (look.beard === 'stubble') {
    c.fillStyle = look.beardColor ?? '#4a3a36';
    c.globalAlpha = 0.42;
    for (let i = 0; i < 1100; i++) {
      const x = -178 + rnd(i) * 356,
        y = 34 + rnd(i + 2000) * 98;
      if (y > 88 - 0.28 * Math.max(0, Math.abs(x) - 40) || (y > 46 && y < 54 && Math.abs(x) < 34)) c.fillRect(x, y, 2, 2.6);
    }
    c.globalAlpha = 1;
  }

  for (const d of [-1, 1]) {
    const x = look.iris ? d * 69 : d * 45 + shift;
    const lash = (y: number, up = 1) => {
      if (!look.lashes) return;
      line([x + d * (ew - 3), y - 1, x + d * (ew + 5), y - 5 * up, x + d * (ew + 11), y - 10 * up], 4.2);
      line([x + d * (ew - 1), y + 7, x + d * (ew + 6), y + 4 * up, x + d * (ew + 12), y + 1 * up], 3.6);
    };
    // Eyes, with lids that cut straight across like the reference.
    const cut = (inner: number, outer: number) => {
      c.save();
      c.beginPath();
      c.moveTo(x - d * 30, 13 + inner);
      c.lineTo(x + d * 30, 13 + outer);
      c.lineTo(x + d * 30, 60);
      c.lineTo(x - d * 30, 60);
      c.closePath();
      c.clip();
      oval(x, 13, ew + 1.5, eh, ink);
      oval(x + 3.5, 16, 3.6, 5, '#ffffff');
      c.restore();
      line([x - d * (ew + 4), 13 + inner * 1, x, 13 + (inner + outer) / 2, x + d * (ew + 4), 13 + outer], 5);
      lash(13 + outer);
    };
    if (expression === 'happy') {
      line([x - 18, 20, x, -13, x + 18, 20], 7);
      if (look.lashes) lash(14, 0.4);
    } else if (shut) {
      line([x - 17, 12, x, 21 + (look.lashes ? 4 : 0), x + 17, 12], 6.5);
      if (look.lashes) for (const k of [0, 1]) line([x + d * (16 - k * 9), 14 + k * 3, x + d * (20 - k * 9), 18 + k * 4, x + d * (22 - k * 8), 22 + k * 4], 3.6);
    } else if (expression === 'love') heart(x, 12, 21, '#e8335f'), oval(x - 9, 3, 3.6, 4.6, 'rgba(255,255,255,0.85)');
    else if (look.iris) {
      c.save();
      c.translate(x, 19 - 5 * s);
      c.scale(d * 1.25, 1.3 + 0.24 * s);
      const tilt = expression === 'sad' ? 0.23 : expression === 'angry' ? -0.28 : 0;
      c.rotate(tilt);
      if (expression === 'smug') c.scale(1, 0.62);
      const lid = new Path2D('M-34 1 Q-21 -32 34 -14 Q31 26 -4 23 Q-32 23 -34 1');
      c.fillStyle = '#fff8f1';
      c.fill(lid);
      c.strokeStyle = '#492e2c';
      c.lineWidth = 1.4;
      c.stroke(lid);
      c.save();
      c.clip(lid);
      c.translate(-2 + d * shift * 0.7, 0);
      const iris = c.createLinearGradient(0, -15, 0, 23);
      iris.addColorStop(0, '#0e1918');
      iris.addColorStop(0.62, look.iris);
      iris.addColorStop(1, '#99c478');
      c.fillStyle = iris;
      c.beginPath();
      c.ellipse(0, 0, expression === 'scared' ? 13 : 22, 26, 0, 0, 2 * Math.PI);
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = '#132623';
      c.stroke();
      oval(0, -5, 9, 18, '#10201e');
      oval(-6, -9, 4, 5, '#ffffff');
      oval(11, 13, 2.7, 2.7, '#ffffff');
      oval(4, 5, 1.4, 1.4, '#ffffff');
      c.restore();
      c.fillStyle = ink;
      c.fill(new Path2D('M-35 4 Q-23 -32 23 -22 Q38 -16 45 -20 L29 7 L30 -10 Q-14 -27 -35 4'));
      if (look.lashes) c.fill(new Path2D('M12 -20 L22 -31 L19 -19 M25 -19 L36 -26 L31 -16 M28 6 L36 8 L26 10'));
      line([-26, -19, -3, -36, 26, -26], 1.1, browInk);
      c.restore();
    } else if (expression === 'scared') {
      oval(x, 10, 26, 30, '#fbfaf6', 5.5);
      oval(x + shift * 0.4, 12, 6, 7.5, ink);
      lash(-6);
    } else if (expression === 'sad') cut(-17, -3);
    else if (expression === 'angry') cut(-1, -16);
    else if (expression === 'smug') cut(d > 0 ? -7 : -4, d > 0 ? -7 : -4);
    else {
      oval(x, 13 - 4 * s, ew + 3 * s, eh + 4 * s, ink);
      oval(x + 3.5, 3 - 5 * s + (25 - eh) * 0.4, look.eyes === 'round' ? 5.4 : 4, look.eyes === 'round' ? 6.6 : 6, '#ffffff');
      if (look.eyes === 'round') oval(x - 5, 24, 2.6, 3.2, 'rgba(255,255,255,0.8)');
      if (look.lashes) {
        line([x - d * (ew - 5), 13 - eh - 3 * s + 3, x + d * 3, 7 - eh - 5 * s, x + d * (ew + 1), 13 - eh * 0.62 - 3 * s], 4.6);
        lash(13 - eh * 0.6 - 3 * s);
      }
    }
    // Brows: [inner end, middle, outer end], each up from their resting line.
    const [inner, middle, outer] = {
      // Heavy or fine brows at Dino's slant would look cross.
      neutral: look.brows === 'normal' ? [0, 0, 0] : [8, 2, 0],
      surprised: [9, 10, 9],
      'eyes-closed': [0, 0, 0],
      happy: [5, 8, 3],
      sad: [15, 4, -6],
      angry: [-19, -8, 9],
      scared: [21, 17, 2],
      smug: d > 0 ? [6, 17, 11] : [-9, -7, -4],
      embarrassed: [11, 6, -3],
      love: [7, 11, 5],
    }[expression];
    const base = -31;
    line([x - d * 19, base - inner - (expression === 'neutral' || expression === 'surprised' ? -6 : 0), x, base - 6 - middle, x + d * 19, base - outer], brow, browInk);
  }

  // Mouth. Speech opens whichever mouth the expression has.
  const talk = Math.max(open, 0.7 * dance);
  const mx = shift * 0.6;
  const lips = look.lips;
  const cavity = (w: number, top: number, sag: number, h: number, teeth: boolean) => {
    const shape = new Path2D();
    shape.moveTo(mx - w, top);
    shape.quadraticCurveTo(mx, top + sag, mx + w, top);
    shape.bezierCurveTo(mx + w * 0.9, top + 2 + h, mx - w * 0.9, top + 2 + h, mx - w, top);
    c.fillStyle = ink;
    c.fill(shape);
    c.save();
    c.clip(shape);
    if (teeth) {
      c.beginPath();
      c.moveTo(mx - w, top - 4);
      c.quadraticCurveTo(mx, top + sag, mx + w, top - 4);
      c.lineWidth = 15;
      c.strokeStyle = '#fbf8f0';
      c.stroke();
    }
    oval(mx, top + 4 + h, w * 0.62, 10, '#e8676a');
    c.restore();
    c.lineWidth = lips ? 5.5 : 3.5;
    c.strokeStyle = lips ?? ink;
    c.stroke(shape);
  };
  const frown = (w: number, h: number) => {
    c.beginPath();
    c.moveTo(mx - w, 78);
    c.quadraticCurveTo(mx, 78 - h * 2, mx + w, 78);
    c.quadraticCurveTo(mx, 88, mx - w, 78);
    c.fillStyle = ink;
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = lips ?? ink;
    c.stroke();
  };
  if (expression === 'surprised') oval(mx, 72, 13, 17, ink), oval(mx, 82, 8, 6, '#e8676a');
  else if (expression === 'happy' || expression === 'love') cavity(expression === 'love' ? 25 : 33, 54, 8, 30 + 16 * talk, true);
  else if (expression === 'scared') {
    if (talk > 0.12) oval(mx, 76, 20, 9 + 12 * talk, ink);
    else {
      c.beginPath();
      c.roundRect(mx - 25, 64, 50, 19, 8);
      c.fillStyle = '#fbf8f0';
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = ink;
      c.stroke();
      for (const k of [-12, 0, 12]) line([mx + k, 65, mx + k, 73, mx + k, 82], 2.6);
      wavy(mx, 73, 24, 2.2, 6, 2.6);
    }
  } else if (expression === 'sad') {
    if (talk > 0.12) frown(20, 6 + 12 * talk);
    else line([mx - 22, 78, mx, 58, mx + 22, 78], 6.5, lips ?? ink);
  } else if (expression === 'angry') {
    if (talk > 0.12) frown(29, 8 + 15 * talk);
    else line([mx - 27, 77, mx, 60, mx + 27, 77], 8, lips ?? ink);
  } else if (talk > 0.12) cavity(27, 60, 8, 9 + 24 * talk, false);
  else if (expression === 'smug') {
    line([mx - 21, 70, mx + 14, 78, mx + 31, 54], 6.5, lips ?? ink);
    line([mx + 26, 51, mx + 32, 52, mx + 36, 57], 4.5, lips ?? ink);
  } else if (expression === 'embarrassed') wavy(mx, 68, 20, 4.5, 3, 6);
  else if (look.iris) line([-11, 73, 0, 70, 11, 73], 2.3, lips ?? ink);
  else if (look.wrinkles) line([-24, 64, 0, 78, 24, 64], 5.5, lips ?? ink);
  else line([-29, 60, 0, 84, 29, 60], 6.5, lips ?? ink);

  if (expression === 'sad') drop(-62 + shift, 53, 8);
  if (expression === 'scared' || expression === 'embarrassed') drop(100, -30, 9);
  // A vein mark on the temple.
  if (expression === 'angry') for (const k of [0, 1, 2, 3]) {
    c.save();
    c.translate(104, -34);
    c.rotate((k * Math.PI) / 2 + 0.3);
    line([4, 13, 4, 4, 13, 4], 4, '#b3202a');
    c.restore();
  }
}
