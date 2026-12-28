import { renderMedia, selectComposition } from '@remotion/renderer';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { checkAny as checked } from '../src/scene/project.ts';
import { prepareAudio } from '../src/audio/score.mjs';
export { checked };

export async function exportMovie(
  input,
  serveUrl,
  outputLocation,
  onProgress,
  scale = 1,
  mix = prepareAudio,
) {
  const score = await mix(checked(input));
  const file = 'openframe-' + randomUUID() + '.wav';
  const folder = join(serveUrl, 'public');
  const path = join(folder, file);
  const inputProps = score.wav
    ? { ...score.episode, track: { file, words: score.words } }
    : score.episode;
  const gl = process.platform === 'linux' ? 'swangle' : 'angle';
  const shared = { serveUrl, inputProps, chromiumOptions: { gl } };
  try {
    if (score.wav) {
      await mkdir(folder, { recursive: true });
      await writeFile(path, score.wav, { flag: 'wx' });
    }
    const composition = await selectComposition({ ...shared, id: 'Reel' });
    await renderMedia({
      ...shared,
      composition,
      codec: 'h264',
      ...(score.wav ? { audioCodec: 'aac', audioBitrate: '192k', sampleRate: 48000 } : {}),
      outputLocation,
      scale,
      concurrency: 2,
      onProgress: ({ progress }) => onProgress(progress),
    });
    return score;
  } finally {
    if (score.wav) await rm(path, { force: true });
  }
}
