import { checkAny, isScene, settle } from '../scene/project.ts';
import { duration, FPS, MIN_SHOT, MAX_FRAMES, audioKey } from '../timeline.ts';
import { speak, AudioError } from './kokoro.mjs';
import { SR, perFrame, cuesFor, addEffects } from './effects.mjs';

const lead = 0.05,
  tail = 0.12;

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
    const need = Math.max(MIN_SHOT, Math.ceil((lines[i].pcm.length / 24000 + lead + tail) * FPS));
    return { ...s, frames: s.auto ? need : Math.max(s.frames, need) };
  });
  const next = settle({ ...ep, shots }, wordsFor);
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

export async function prepareAudio(input, progress = () => {}, synth = speak) {
  const ep = checkAny(input);
  const lines = [];
  for (const [i, shot] of ep.shots.entries()) {
    const text = shot.caption.trim();
    if (!ep.audio || ep.audio.narrator === 'off' || !text) {
      lines.push(null);
      continue;
    }
    progress('Narrating shot ' + (i + 1) + ' of ' + ep.shots.length + '…');
    try {
      lines.push(await synth(text, ep.audio, progress));
    } catch (cause) {
      const detail =
        cause instanceof AudioError
          ? cause.message
          : 'Narrator failed. Run npm ci with Node 24 and try again.';
      throw new AudioError('Shot ' + (i + 1) + ' · ' + detail, { cause });
    }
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
    if (!line) return;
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
