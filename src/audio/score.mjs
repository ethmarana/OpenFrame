import { checkAny, isScene, settle } from '../scene/project.ts';
import { duration, FPS, MIN_SHOT, MIN_CUT, MAX_FRAMES, audioKey } from '../timeline.ts';
import { speak, AudioError } from './kokoro.mjs';
import { SR, perFrame, cuesFor, addEffects } from './effects.mjs';

const lead = 0.05,
  tail = 0.12;
const MAX_BREATH = 380; // characters in one recording

// Keep cuts unless a line overruns. Share the deficit proportionally across
// spare frames. Rounding cumulative totals preserves the exact requested end.
export function fitSpeech(ep, lines) {
  const need = lines.map((l) =>
    l ? Math.max(MIN_SHOT, Math.ceil((l.pcm.length / 24000 + lead + tail) * FPS)) : MIN_SHOT,
  );
  const slack = ep.shots.map(({ frames }, i) => Math.max(0, frames - need[i]));
  const spare = slack.reduce((a, b) => a + b, 0);
  const minimum = need.reduce((a, b) => a + b, 0);
  const left = duration(ep) - minimum;
  if (left < 0)
    throw new AudioError(
      'Speech needs ' +
        Math.ceil(minimum / FPS) +
        's. Shorten the captions, increase speed or use Fit length.',
    );
  if (spare === left) return ep;
  let cumulative = 0,
    allocated = 0;
  return {
    ...ep,
    shots: ep.shots.map((s, i) => {
      cumulative += slack[i];
      const target = Math.round((left * cumulative) / spare);
      const frames = need[i] + target - allocated;
      allocated = target;
      return { ...s, frames };
    }),
  };
}

// Scenes follow the script: a shot lasts as long as its line and actions need.
function fitScene(ep, lines, wordsFor) {
  const shots = ep.shots.map((s, i) => {
    if (!lines[i]) return s;
    const { need, fixed } = lines[i];
    // Inside a running sentence the cut falls on a word, so the length is exact.
    // It rounds up, like captions, so the new shot opens with its first word showing.
    if (fixed) return { ...s, frames: need, auto: false };
    return { ...s, frames: s.auto ? need : Math.max(s.frames, need) };
  });
  const settled = settle({ ...ep, shots }, wordsFor);
  const next = {
    ...settled,
    shots: settled.shots.map((s, i) => (ep.shots[i].auto === undefined ? s : { ...s, auto: ep.shots[i].auto })),
  };
  if (duration(next) > MAX_FRAMES)
    throw new AudioError(
      'This script runs ' +
        Math.ceil(duration(next) / FPS) +
        's. The limit is ' +
        MAX_FRAMES / FPS +
        's. Shorten it or increase the speech speed.',
    );
  return next.shots.every((s, i) => s.frames === ep.shots[i].frames) ? ep : next;
}

// A single PCM master for both the player and AAC export.
function encode(mix) {
  const bytes = Buffer.alloc(44 + mix.length * 4);
  bytes.write('RIFF');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(SR, 24);
  bytes.writeUInt32LE(SR * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(mix.length * 4, 40);
  let peak = 0;
  for (const x of mix) peak = Math.max(peak, Math.abs(x));
  const gain = (32767 * 0.95) / Math.max(0.95, peak);
  for (let i = 0; i < mix.length; i++) {
    const v = Math.round(mix[i] * gain * Math.min(1, (mix.length - 1 - i) / 240));
    bytes.writeInt16LE(v, 44 + i * 4);
    bytes.writeInt16LE(v, 46 + i * 4);
  }
  return bytes;
}

// Consecutive shots joined by `continues` are spoken as one sentence.
export function utterances(ep) {
  const groups = [];
  ep.shots.forEach((shot, i) => {
    if (!shot.caption.trim()) return;
    const last = groups.at(-1);
    if (shot.continues && last?.at(-1) === i - 1) last.push(i);
    else groups.push([i]);
  });
  // The narrator accepts about 440 characters at once. Pause at a full stop or
  // comma if there is one, so a long run never stops the video.
  const text = (i) => ep.shots[i].caption.trim();
  const size = (g) => g.reduce((n, i) => n + text(i).length + 1, 0);
  return groups.flatMap((group) => {
    const parts = [];
    while (size(group) > MAX_BREATH && group.length > 1) {
      let fits = 1;
      while (size(group.slice(0, fits + 1)) <= MAX_BREATH) fits++;
      const pause = group.slice(0, fits).findLastIndex((i) => /[.!?,;:…]["”']?$/.test(text(i))) + 1;
      parts.push(group.slice(0, pause || fits));
      group = group.slice(pause || fits);
    }
    return [...parts, group];
  });
}
// Share the words of one utterance between its shots by counting letters, which
// survives a narrator that joins or splits words differently from the text.
export function shareWords(captions, words) {
  const size = (t) => t.replace(/[^\p{L}\p{N}]/gu, '').length;
  const spoken = words.reduce((n, w) => n + size(w.w), 0),
    written = captions.reduce((n, c) => n + size(c), 0) || 1;
  const parts = captions.map(() => []);
  const ends = captions.map((_, i) => (captions.slice(0, i + 1).reduce((n, c) => n + size(c), 0) * spoken) / written);
  let seen = 0;
  for (const w of words) {
    const middle = seen + size(w.w) / 2;
    seen += size(w.w);
    const at = ends.findIndex((e) => middle <= e + 1e-6);
    parts[at < 0 ? captions.length - 1 : at].push(w);
  }
  return parts;
}

export async function prepareAudio(input, progress = () => {}, synth = speak) {
  const ep = checkAny(input);
  // One entry per shot: its words from the start of the shot, plus the recording
  // on the first shot of each utterance.
  const lines = ep.shots.map(() => null);
  if (ep.audio && ep.audio.narrator !== 'off')
    for (const group of utterances(ep)) {
      const captions = group.map((i) => ep.shots[i].caption.trim());
      const where = 'shot ' + (group[0] + 1);
      progress('Narrating ' + where + ' of ' + ep.shots.length + '…');
      let voice;
      try {
        voice = await synth(captions.join(' '), ep.audio, progress);
      } catch (cause) {
        const detail =
          cause instanceof AudioError
            ? cause.message
            : 'Narrator failed. Run npm ci with Node 24 and try again.';
        throw new AudioError('S' + where.slice(1) + ' · ' + detail, { cause });
      }
      const parts = shareWords(captions, voice.words);
      let from = 0; // frames from the start of the utterance
      group.forEach((i, k) => {
        const next = parts.slice(k + 1).find((p) => p.length);
        const fixed = k < group.length - 1;
        const end = fixed
          ? Math.max(from + MIN_CUT, next ? Math.ceil((lead + next[0].s) * FPS - 1e-6) : from + MIN_CUT)
          : Math.max(from + (group.length > 1 ? MIN_CUT : MIN_SHOT), Math.ceil((voice.pcm.length / 24000 + lead + tail) * FPS));
        lines[i] = {
          pcm: k ? null : voice.pcm,
          fixed,
          need: end - from,
          words: parts[k].map((w) => ({ ...w, s: w.s - from / FPS, e: w.e - from / FPS })),
        };
        from = end;
      });
    }
  function place(project) {
    let frame = 0;
    const words = [];
    const offsets = project.shots.map((shot, line) => {
      const start = frame / FPS + lead;
      for (const { w, s, e } of lines[line]?.words ?? [])
        words.push({ line, w, s: start + s, e: start + e });
      frame += shot.frames;
      return Math.round(start * SR);
    });
    return { words, offsets, frame };
  }
  const episode = isScene(ep) ? fitScene(ep, lines, (p) => place(p).words) : fitSpeech(ep, lines);
  const { words, offsets, frame } = place(episode);
  const cues = cuesFor(episode, words);
  const result = { episode, words, cues, adjusted: ep !== episode };
  if (!cues.length && !words.length) return { ...result, wav: null };
  progress('Mixing voice and effects…');
  const mix = new Float32Array(frame * perFrame);
  const duck = new Float32Array(mix.length);
  lines.forEach((line, i) => {
    if (!line?.pcm) return;
    const { pcm } = line;
    const start = offsets[i],
      end = start + pcm.length * 2;
    // Linear interpolation from Kokoro's 24 kHz mono to 48 kHz.
    for (let n = 0; n < pcm.length; n++) {
      mix[start + n * 2] = pcm[n] * ep.audio.voiceLevel;
      mix[start + n * 2 + 1] = (pcm[n] + (pcm[n + 1] ?? 0)) * 0.5 * ep.audio.voiceLevel;
    }
    for (let j = start - 1200; j < Math.min(end + 4800, duck.length); j++) {
      duck[j] = Math.max(
        duck[j],
        Math.min(1, 1 + (j - start) / 1200, 1 + (end - j) / 4800) * ep.audio.voiceLevel,
      );
    }
  });
  addEffects(mix, cues, duck, ep.audio.fxLevel);
  return { ...result, wav: encode(mix) };
}

// Keep the last master in the desktop process. Even on a cache hit always use
// the caller's latest visual edits, never a previously cached storyboard.
export function studioMixer() {
  let last;
  return async (input, progress) => {
    const ep = checkAny(input);
    if (last && last.key === audioKey(ep)) return { ...last.score, episode: ep, adjusted: false };
    const score = await prepareAudio(ep, progress);
    last = { key: audioKey(score.episode), score };
    return score;
  };
}
