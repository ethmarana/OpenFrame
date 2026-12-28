import { STEP_FRAMES, earnings } from '../animation/treadmill.ts';
// Event table and synthesizers adapted from playlikemen's mix.py (MIT).
// All event times are absolute video frames. No recorded audio dependencies.
import { wordFrame } from './captions.ts';
import { FPS } from '../timeline.ts';
import { compile, drawnScale } from '../scene/compile.ts';
import { strides } from '../animation/walk.ts';
export const SR = 48000;
export const perFrame = SR / FPS;

// Contacts and accents that belong to a gesture, in frames from its start.
function actionCues(action, frames, label, put, accent) {
  switch (action) {
    case 'treadmill':
      for (let i = STEP_FRAMES; i < frames; i += STEP_FRAMES) {
        put('thump', i, 0.3);
        if (earnings(label, 0)) put('ding', i, 0.32);
      }
      break;
    case 'walk':
      // Five planted foot contacts, as in animation/walk.ts.
      for (let i = 1; i <= 5; i++) put('thump', (i * Math.min(84, frames - 1)) / 5, 0.35);
      break;
    case 'jump': {
      const hop = Math.min(35, frames - 1);
      put('boing', hop * 0.17);
      put('thump', hop * 0.81, 0.8);
      break;
    }
    case 'wish':
      put('ding', 9);
      break;
    case 'point':
      put('pop', accent ?? 8, 0.68);
      break;
    case 'react':
      put('pop', accent ?? 4);
      break;
    case 'wave':
      put('whoosh', 3, 0.55);
      break;
    case 'dance':
      for (let i = 0; i < Math.min(frames, 90); i += (Math.PI / 8) * FPS) put('thump', i, 0.34);
      break;
    default:
      return false;
  }
  return true;
}

// Version 2 sound follows the resolved events, so it lands on the drawn frames.
function sceneCues(project, words) {
  const cues = [];
  let start = 0,
    previous;
  const { shots } = compile(project, words);
  shots.forEach(({ shot, timed, actors, before }, line) => {
    const goesOn = shots[line + 1]?.before > 0;
    const put = (kind, offset, gain = 1) => {
      const at = Math.round(offset);
      // An action that spans a cut is listed in both shots. Each plays its own part.
      if ((before && at < 0) || (goesOn && at >= shot.frames)) return;
      cues.push({ kind, frame: start + Math.min(shot.frames - 1, at), gain, line });
    };
    if (previous && previous !== shot.location) put('whoosh', 0, 0.62);
    for (const [, { acts }] of actors)
      for (const a of acts)
        actionCues(a.action, a.end - a.start, shot.label, (kind, at, gain) => put(kind, a.start + at, gain));
    for (const [, actor] of actors)
      for (const s of actor.position.segments) {
        // One planted foot per stride, as in animation/walk.ts.
        const size = drawnScale(actor, s.start);
        const n = strides(Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]) / size) + 1;
        for (let i = 1; i <= n; i++) put('thump', s.start + (i * (s.end - s.start)) / n, 0.35);
      }
    for (const { event, start: at, end } of timed) {
      if (event.do === 'sound') put(event.sound, at, event.gain);
      if (event.do === 'take' || event.do === 'give' || event.do === 'put') put('pop', (at + end) / 2, 0.5);
    }
    previous = shot.location;
    start += shot.frames;
  });
  return cues;
}

export function cuesFor(ep, words) {
  const cues = [];
  if (!ep.audio?.effects || !ep.audio.fxLevel) return cues;
  if (ep.version === 2) return sceneCues(ep, words);
  let start = 0,
    previous;
  ep.shots.forEach((shot, line) => {
    const end = start + shot.frames;
    const location = shot.scene ?? ep.scene;
    const put = (kind, offset, gain = 1) => {
      const frame = Math.min(end - 1, Math.max(start, Math.round(start + offset)));
      cues.push({ kind, frame, gain, line });
    };
    const accent = words.find(
      (w) =>
        w.line === line && /^(boom|pop|wow|wait|look|yes|oh|ding|jump|stop|hey|no|finally)\b/i.test(w.w),
    );
    const selected = wordFrame(words, line, shot.cueWord);
    const anchor = (selected ?? (accent ? Math.ceil(accent.s * FPS) : start + 4)) - start;
    if (shot.effect && shot.effect !== 'auto') {
      if (shot.effect !== 'none') put(shot.effect, anchor);
    } else if (selected !== undefined) {
      // Explicit word timing switches from movement cues to one reveal.
      put(shot.action === 'wish' ? 'ding' : shot.action === 'jump' ? 'boing' : 'pop', anchor);
    } else {
      if (previous && previous !== location) put('whoosh', 0, 0.62);
      if (!actionCues(shot.action, shot.frames, shot.label, put, accent ? anchor : undefined) && accent)
        put('pop', anchor, 0.55);
    }
    previous = location;
    start = end;
  });
  return cues;
}

const lengths = { pop: 0.16, ding: 0.6, thump: 0.45, boing: 0.5, whoosh: 0.28 };
const tau = Math.PI * 2;
function synth(kind) {
  const signal = new Float32Array(Math.round(SR * lengths[kind]));
  let phase = 0,
    seed = 3,
    low = 0,
    high = 0;
  for (let i = 0; i < signal.length; i++) {
    const x = i / SR;
    const env = (a, d) => Math.min(1, x / a) * Math.exp(-x / d);
    const osc = (f) => Math.sin((phase += (tau * f) / SR));
    switch (kind) {
      case 'pop':
        signal[i] = osc(900 * Math.exp(-x * 9) + 380) * env(0.002, 0.05);
        break;
      case 'ding':
        signal[i] =
          (Math.sin(tau * 1320 * x) + 0.4 * Math.sin(tau * 1320 * 2.01 * x)) * env(0.002, 0.18) * 0.6;
        break;
      case 'thump':
        signal[i] = osc(70 * (1 + 2 * Math.exp(-x * 30))) * env(0.002, 0.14) * 1.2;
        break;
      case 'boing':
        signal[i] = osc(220 + 160 * Math.sin(tau * 9 * x) * Math.exp(-x * 5)) * env(0.003, 0.2) * 0.6;
        break;
      case 'whoosh': {
        // Deterministic filtered noise in place of the reference recording.
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const u = i / signal.length;
        low += (seed / 2147483648 - 1 - low) * (0.06 + 0.42 * u);
        high += (low - high) * 0.045;
        signal[i] = (low - high) * Math.sin(Math.PI * u) ** 2;
        break;
      }
    }
    signal[i] *= Math.min(1, (signal.length - 1 - i) / 240);
  }
  return signal;
}
const bank = new Map();
export function addEffects(mix, cues, duck, level) {
  for (const { kind, frame, gain } of cues) {
    if (!bank.has(kind)) bank.set(kind, synth(kind));
    const source = bank.get(kind),
      start = frame * perFrame;
    for (let i = 0; i < source.length && start + i < mix.length; i++) {
      mix[start + i] += source[i] * gain * level * 0.54 * (1 - 0.54 * duck[start + i]);
    }
  }
}
