import { z } from 'zod';
import { shade, type Vec } from '../builder.ts';
import { color, flag, length, part, seq, sides, text } from './define.ts';

// Things with writing or pictures. Wall kinds hang with their back at z = 0 and
// `at` is their middle.
export const themes = ['space', 'sport', 'music', 'mountain', 'cat', 'sea', 'science', 'map', 'letters', 'smile', 'flower', 'abstract'] as const;
const papers = ['#fff6b8', '#fdfcf6', '#ffd9de', '#d5ecf7', '#dff2cf'];
const size = (w: number, h: number) => z.tuple([length(w, 0.2, 20), length(h, 0.1, 8)]).default([w, h]);
export const signs = {
  sign: part(
    'A flat sign with readable text',
    { text: text('WELCOME'), detail: text('', 60).optional(), size: size(3, 0.8), ink: color('#ffffff'), paper: color('#23314d'), font: z.enum(['bold', 'serif', 'hand', 'neat']).default('bold'), frame: color('#d9b75f').optional(), glow: flag(false) },
    (b, p) => {
      const [w, h] = p.size;
      if (p.frame) b.box('satin', p.frame, [w + 0.16, h + 0.16, 0.1], [0, -h / 2 - 0.08, 0.05], { bevel: 0.03 });
      b.box('satin', p.paper, [w, h, 0.13], [0, -h / 2, 0.065]);
      b.print({ kind: 'sign', text: p.text, detail: p.detail, ink: p.ink, paper: p.paper, font: p.font }, [w, h], [0, 0, 0.133], undefined, p.glow ? 'screen' : 'print');
    },
  ),
  picture: part('A framed poster or painting', { theme: z.enum(themes).default('mountain'), text: text('', 18).optional(), size: size(1.1, 1.5), frame: color('#3a2a20').optional() }, (b, p) => {
    const [w, h] = p.size;
    if (p.frame) {
      b.box('wood', p.frame, [w + 0.18, h + 0.18, 0.07], [0, -h / 2 - 0.09, 0.035], { bevel: 0.02 });
      b.box('paint', '#f7f3e8', [w + 0.02, h + 0.02, 0.08], [0, -h / 2 - 0.01, 0.04]);
    }
    const inset = p.frame ? 0.16 : 0;
    b.print({ kind: 'poster', theme: p.theme, text: p.text, seed: b.rand.int(0, 99) }, [w - inset, h - inset], [0, 0, p.frame ? 0.083 : 0.02]);
  }),
  notice_board: part(
    'A cork notice board covered with pinned notes',
    { size: size(3.4, 2), notes: z.array(z.string().max(24)).max(12).default(['SNAIL RACE, ROOM 9', 'MITTEN SEEKS HAND', 'TUBA FOR SALE. LOUD.', 'PLEASE FEED THE FERN', 'WHO MOVED THE MOON?']), color: color('#7a4a2b') },
    (b, p) => {
      const [w, h] = p.size;
      b.box('wood', p.color, [w + 0.18, h + 0.18, 0.1], [0, -h / 2 - 0.09, 0.05], { bevel: 0.03 });
      b.box('carpet', '#c99f68', [w, h, 0.12], [0, -h / 2, 0.06]);
      const cols = Math.max(2, Math.round(w / 0.95)),
        rows = Math.max(1, Math.round(h / 0.95));
      const [cw, ch] = [w / cols, h / rows];
      for (const i of seq(cols * rows)) {
        const x = ((i % cols) + 0.5 - cols / 2) * cw + b.rand.between(-0.06, 0.06),
          y = (Math.floor(i / cols) + 0.5 - rows / 2) * -ch;
        const note = p.notes[i],
          paper: [number, number] = [cw * b.rand.between(0.72, 0.86), ch * b.rand.between(0.68, 0.84)],
          rot: Vec = [0, 0, b.rand.between(-7, 7)];
        if (note) b.print({ kind: 'lines', lines: [note], ink: b.rand.pick(['#33406b', '#8c2f39', '#2d4a35']), paper: b.rand.pick(papers), font: 'hand' }, paper, [x, y, 0.13], rot);
        else b.print({ kind: 'poster', theme: b.rand.pick(themes), seed: b.rand.int(0, 20) }, paper, [x, y, 0.13], rot);
        b.ball('satin', b.rand.pick(['#d4392f', '#3e7fae', '#e9b93e', '#4d9b61']), [0.045, 0.045, 0.045], [x, y + paper[1] * 0.4, 0.15], { detail: 1 });
      }
    },
  ),
  board: part(
    'A chalkboard, whiteboard or menu board with several lines of writing',
    { style: z.enum(['chalk', 'white', 'menu']).default('chalk'), size: size(5.5, 2.4), title: text('', 30).optional(), lines: z.array(z.string().max(46)).max(9).default([]), accent: color('#ffd84d') },
    (b, p) => {
      const [w, h] = p.size,
        white = p.style === 'white';
      const paper = { chalk: '#26483b', white: '#f8faf9', menu: '#1f1d1e' }[p.style];
      b.box(white ? 'metal' : 'wood', white ? '#b9bfc5' : '#7a4a2b', [w + 0.22, h + 0.22, 0.1], [0, -h / 2 - 0.11, 0.05], { bevel: 0.03 });
      b.print({ kind: 'lines', title: p.title, lines: p.lines, ink: white ? '#2b3f86' : '#f4f1e6', paper, font: white ? 'hand' : 'chalk', accent: white ? '#c93a3a' : p.accent }, [w, h], [0, 0, 0.105]);
      if (p.style === 'menu') return;
      b.box('satin', white ? '#b9bfc5' : '#8a5a35', [w, 0.07, 0.24], [0, -h / 2 - 0.12, 0.16]);
      for (const i of seq(3)) b.box('paint', white ? ['#2b3f86', '#c93a3a', '#2e7d46'][i] : ['#ffffff', '#ffe27a', '#f5a3b4'][i], [0.22, 0.05, 0.06], [w * 0.2 + i * 0.32, -h / 2 - 0.05, 0.18]);
      b.box('fabric', '#4a5a8a', [0.4, 0.14, 0.18], [-w * 0.3, -h / 2 - 0.05, 0.17], { bevel: 0.03 });
    },
  ),
  clock: part('A round wall clock', { radius: length(0.5, 0.15, 3), hour: z.number().min(0).max(12).default(3), minute: z.number().min(0).max(59).default(15), color: color('#2b2f36'), roman: flag(false) }, (b, p) => {
    b.tube('satin', p.color, [p.radius * 1.12, p.radius * 1.12, 0.12], [0, 0, 0], { rot: [90, 0, 0], seg: 36 });
    b.print({ kind: 'clock', hour: p.hour, minute: p.minute, ink: '#1f2328', paper: '#fbf9f1', roman: p.roman }, [p.radius * 1.97, p.radius * 1.97], [0, 0, 0.125]);
  }),
  banner: part('A cloth banner with text, hung from its top edge', { text: text('SCHOOL FAIR'), size: size(3.6, 0.9), ink: color('#ffd84d'), paper: color('#a5333f') }, (b, p) => {
    const [w, h] = p.size;
    b.box('fabric', p.paper, [w, h, 0.05], [0, -h, 0]);
    for (const s of sides) b.print({ kind: 'sign', text: p.text, ink: p.ink, paper: p.paper, font: 'bold' }, [w, h], [0, -h / 2, s * 0.028], [0, s > 0 ? 0 : 180, 0]);
    b.rod('wood', '#5a3823', [-w / 2 - 0.1, 0, 0], [w / 2 + 0.1, 0, 0], 0.04);
  }),
  bunting: part('A string of small colored flags across `length`', { length: length(8, 1, 40), sag: length(0.8, 0, 4) }, (b, p) => {
    const n = Math.round(p.length / 0.62),
      tints = ['#e0574f', '#f3c64c', '#4d9bc4', '#f7f3e8', '#67ab6b'],
      y = (i: number) => -p.sag * (1 - ((2 * i) / n - 1) ** 2);
    const list = [];
    for (const i of seq(n)) {
      const x = (i / n - 0.5) * p.length;
      b.rod('paint', '#efe7d8', [x, y(i), 0], [x + p.length / n, y(i + 1), 0], 0.015, 0.015, 4);
      list.push({ points: [[x + 0.06, y(i + 0.1), 0], [x + 0.56, y(i + 0.9), 0], [x + 0.31, y(i + 0.5) - 0.55, 0]] as Vec[], normal: [0, 0.3, 1] as Vec, color: tints[i % 5] });
    }
    b.shards(list);
  }),
  post_sign: part(
    'A street sign on a pole: round, square or a street name plate',
    { text: text('STOP', 16), shape: z.enum(['round', 'square', 'name']).default('round'), color: color('#c8322d'), ink: color('#ffffff'), height: length(4.2, 1, 9), pole: color('#8d949a') },
    (b, p) => {
      b.contact([0.6, 0.6]);
      b.tube('metal', p.pole, [0.07, 0.07, p.height], [0, 0, 0], { seg: 10 });
      const y = p.height - 0.35;
      if (p.shape === 'round') {
        b.tube('satin', shade(p.color, 0.8), [0.72, 0.72, 0.07], [0, y, 0.06], { rot: [90, 0, 0], seg: 30 });
        b.print({ kind: 'round', text: p.text, ink: p.ink, paper: p.color, border: '#ffffff' }, [1.42, 1.42], [0, y, 0.135]);
        return;
      }
      const plate: [number, number] = p.shape === 'name' ? [2, 0.5] : [1.1, 1.1];
      b.box('satin', p.color, [...plate, 0.06], [0, y - plate[1] / 2, 0.09], { bevel: 0.02 });
      for (const s of sides) b.print({ kind: 'sign', text: p.text, ink: p.ink, paper: p.color, border: p.ink, font: 'bold' }, plate, [0, y, 0.09 + s * 0.032], [0, s > 0 ? 0 : 180, 0]);
    },
  ),
  easel: part('A folding pavement board with a chalk message', { title: text('TODAY', 20), lines: z.array(z.string().max(24)).max(5).default(['fresh bread', 'hot cocoa']) }, (b, p) => {
    b.contact([1.4, 1.3]);
    for (const s of sides)
      b.put([0, 0, s * 0.33], s > 0 ? 0 : 180, () => {
        b.box('wood', '#8a5a35', [1.15, 1.75, 0.07], [0, 0.02, 0], { rot: [-10, 0, 0], bevel: 0.02 });
        b.print({ kind: 'lines', title: p.title, lines: p.lines, ink: '#f4f1e6', paper: '#24282b', font: 'chalk', accent: '#ffd84d' }, [0.98, 1.4], [0, 0.95, -0.12], [-10, 0, 0]);
      });
  }),
};
