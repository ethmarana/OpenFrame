// Node only. The English frontend and duration indexing follow HeadTTS.
// See THIRD_PARTY_NOTICES.md. No audio, text, prompts or credentials leave the machine.
import { createHash, randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, basename } from 'node:path';
import { createRequire } from 'node:module';

const repo = 'https://huggingface.co/met4citizen/Kokoro-82M-v1.0-ONNX-HeadTTS/resolve/main/';
const files = {
  'onnx/model_quantized.onnx': 'bb43b05c5a5c52833ed82445be2e138b39745345bb626d385877752b6c56f536',
  'tokenizer.json': '77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34',
  'voices/af_heart.bin': 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b',
  'voices/am_michael.bin': '1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1',
};
const cache = process.env.OPENFRAME_VOICE_CACHE || join(homedir(), '.cache', 'openframe', 'kokoro-v1');
export class AudioError extends Error {}
async function asset(name, progress) {
  if (!Object.hasOwn(files, name)) throw new AudioError('Choose a supported voice.');
  const path = join(cache, basename(name));
  const valid = (b) => createHash('sha256').update(b).digest('hex') === files[name];
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    const saved = await readFile(path).catch(() => null);
    if (saved && valid(saved)) return saved;
    progress('Downloading ' + basename(name) + ' from Hugging Face…');
    const response = await fetch(repo + name, { signal: AbortSignal.timeout(240000) });
    if (!response.ok) throw Error('Download failed');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!valid(bytes)) throw Error('Unexpected asset');
    await mkdir(cache, { recursive: true });
    await writeFile(temp, bytes, { flag: 'wx' });
    await rename(temp, path);
    return bytes;
  } catch (cause) {
    await rm(temp, { force: true }).catch(() => {});
    throw new AudioError(
      'Could not download or verify ' +
        basename(name) +
        '. Check internet access and free space, then retry.',
      { cause },
    );
  }
}
let engine;
const voices = new Map(),
  lines = new Map();
async function load(progress) {
  const { Language } = await import('@met4citizen/headtts/modules/language-en-us.mjs');
  const ort = await import('onnxruntime-node');
  const language = new Language();
  await language.loadDictionary(
    createRequire(import.meta.url).resolve('@met4citizen/headtts/dictionaries/en-us.txt'),
  );
  const vocab = JSON.parse(await asset('tokenizer.json', progress)).model.vocab;
  const model = await asset('onnx/model_quantized.onnx', progress);
  progress('Starting local narrator…');
  const session = await ort.InferenceSession.create(model, {
    executionProviders: ['cpu'],
    intraOpNumThreads: 2,
    interOpNumThreads: 1,
  });
  return { language, ort, session, vocab };
}
export async function speak(text, { narrator, speed }, progress = () => {}) {
  const key = JSON.stringify([text, narrator, speed]);
  if (lines.has(key)) return lines.get(key);
  engine ??= await load(progress);
  if (!voices.has(narrator)) {
    const bytes = await asset('voices/' + narrator + '.bin', progress);
    voices.set(narrator, new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4));
  }
  const { language, ort, session, vocab } = engine;
  const { phonemes, metadata: m } = language.generate(text.replace(/’/g, "'").replace(/\s+/g, ' '));
  // Map phoneme offsets to model token boundaries, including the leading sentinel.
  const ids = [0],
    offsets = [];
  for (const p of phonemes) {
    offsets.push(ids.length);
    if (Object.hasOwn(vocab, p)) ids.push(vocab[p]);
  }
  offsets.push(ids.length);
  const n = ids.length - 1;
  if (!n || n > 509 || !m.words.length || !/[a-z0-9]/i.test(text))
    throw new AudioError('Use a short English line or clear the caption to leave silence.');
  ids.push(0);
  const result = await session.run({
    input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    style: new ort.Tensor('float32', voices.get(narrator).slice(n * 256, (n + 1) * 256), [1, 256]),
    speed: new ort.Tensor('float32', Float32Array.of(speed), [1]),
  });
  const samples = result.waveform.data;
  const ticks = [0];
  for (const d of result.durations.data) ticks.push(ticks.at(-1) + d);
  // Remove model padding only. Leave 40 ms of room at both edges.
  let first = 0,
    last = samples.length,
    peak = 0;
  while (first < last && Math.abs(samples[first]) < 0.003) first++;
  while (last > first && Math.abs(samples[last - 1]) < 0.003) last--;
  if (first === last) throw new AudioError('No speech found. Try spelling out the line.');
  first = Math.max(0, first - 960);
  last = Math.min(samples.length, last + 960);
  const pcm = samples.slice(first, last);
  for (const x of pcm) peak = Math.max(peak, Math.abs(x));
  if (!Number.isFinite(peak)) throw new AudioError('Unable to read line. Try different wording.');
  for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.89 / peak;
  const at = (i) =>
    Math.max(
      0,
      Math.min(pcm.length, Math.round((ticks[offsets[i]] * samples.length) / ticks.at(-1)) - first),
    ) / 24000;
  const words = m.words
    .map((w, i) => ({ w: w.trim(), s: at(m.wtimes[i]), e: at(m.wdurations[i]) }))
    .filter((w) => w.w && w.e > w.s);
  if (!words.length) throw new AudioError('Unable to time this line. Try spelling it out.');
  const line = { pcm, words };
  if (lines.size >= 128) lines.delete(lines.keys().next().value);
  lines.set(key, line);
  return line;
}
