import { renderMedia, selectComposition } from '@remotion/renderer';
import { checkProject as checked } from '../src/timeline.ts';
export { checked };
export async function exportMovie(input, serveUrl, outputLocation, onProgress, scale = 1) {
  const inputProps = checked(input);
  const gl = process.platform === 'linux' ? 'swangle' : 'angle';
  const shared = { serveUrl, inputProps, chromiumOptions: { gl } };
  const composition = await selectComposition({ ...shared, id: 'Reel' });
  await renderMedia({
    ...shared,
    composition,
    codec: 'h264',
    outputLocation,
    scale,
    concurrency: 2,
    onProgress: ({ progress }) => onProgress(progress),
  });
}
