import type { Word } from '../audio/captions';
import { WordCaptions } from '../audio/WordCaptions';
import type { Snapshot } from '../scene/evaluate';
import { Overlay } from './Overlay';

// All text over the picture: timed words, full lines, labels and graphics.
export function Captions({ snapshot, words, style }: { snapshot: Snapshot; words?: Word[]; style?: string }) {
  const { beat, labelAt } = snapshot;
  const { shot, index } = beat;
  const captions = shot.captionStyle ?? style;
  const animated =
    words?.length && (captions === 'bubble' || captions === 'phrase' || captions === 'word');
  return (
    <>
      <Overlay beat={beat} labelAt={labelAt} classic={!animated && captions !== 'off'} />
      {animated && words ? (
        <WordCaptions
          words={words}
          line={index}
          bubble={captions === 'bubble'}
          close={shot.camera.type === 'close'}
          single={captions === 'bubble' || captions === 'word'}
        />
      ) : null}
    </>
  );
}
