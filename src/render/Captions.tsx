import { useMemo } from 'react';
import { useCurrentFrame } from 'remotion';
import { activeGroup, captionGroups, type Word } from '../audio/captions';
import { WordCaptions } from '../audio/WordCaptions';
import type { CompiledScene } from '../scene/compile';
import { evaluate, type Snapshot } from '../scene/evaluate';
import { Phrase } from './captions/Phrase';
import { useFont } from './captions/font';
import { layout } from './captions/place';
import { headBoxes, headOf } from './camera';
import { quotedWords, tonesOf } from './captions/tones';
import { EndShade } from './graphics/EndCard';
import { Graphics } from './graphics/Graphics';
import { RewindPicture } from './graphics/Rewind';
import { Overlay } from './Overlay';

const SAMPLE = 4; // frames between looks at where the heads are
function headsThrough(scene: CompiledScene, start: number, frames: number) {
  const looks = Array.from({ length: Math.ceil(frames / SAMPLE) }, (_, i) => i * SAMPLE);
  return [...looks, frames - 1].flatMap((f) => {
    const seen = evaluate(scene, start + f);
    return [...seen.heads, ...insertBox(seen)];
  });
}
// An insert is about its object, so text treats that object like a face.
function insertBox({ beat, camera, subjects, objects }: Snapshot) {
  const object = beat.shot.camera.type === 'insert' && objects.find((o) => o.id === subjects[0]?.id);
  if (!object) return [];
  const { parts, at, scale } = object;
  const tall = Math.max(...parts.map((p) => p.at[1] + p.size[1])),
    low = Math.min(...parts.map((p) => p.at[1])),
    wide = 2 * Math.max(...parts.map((p) => Math.abs(p.at[0]) + p.size[0] / 2));
  // Reuse the head projection: the ball around the object, at its middle.
  const ball = { ...subjects[0], scale: Math.max(tall - low, wide) * scale };
  const rise = headOf({ ...ball, at: [0, 0, 0] }).center[1];
  return headBoxes(camera, [{ ...ball, at: [at[0], at[1] + ((tall + low) / 2) * scale - rise, at[2]] }]);
}
const none: Word[] = [];

// All text over the picture: timed words, full lines, labels and graphics.
export function Captions({
  snapshot,
  scene,
  words = none,
  style,
}: {
  snapshot: Snapshot;
  // Lets the text stay put for a whole shot. Without it only this frame's heads are known.
  scene?: CompiledScene;
  words?: Word[];
  style?: string;
}) {
  const frame = useCurrentFrame();
  const { beat, labelAt, graphicsAt } = snapshot;
  const { shot, index, local } = beat;
  const captions = shot.captionStyle ?? style;
  const animated = words.length > 0 && (captions === 'bubble' || captions === 'phrase' || captions === 'word');
  const graphics = shot.graphics ?? [];

  const start = frame - local;
  const heads = useMemo(
    () => (scene ? headsThrough(scene, start, shot.frames) : [...snapshot.heads, ...insertBox(snapshot)]),
    [scene, start, scene ? null : snapshot],
  );
  const places = useMemo(() => layout(heads, graphics, shot.label), [heads, shot]);

  const groups = useMemo(() => captionGroups(words, captions !== 'phrase'), [words, captions]);
  const quoted = useMemo(() => quotedWords(words), [words]);
  const active = animated ? activeGroup(groups, index, frame) : undefined;
  const tones = useMemo(
    () => active && tonesOf(active.group, words.filter((w) => w.line === index), shot.keywords, quoted),
    [active, words, index, shot, quoted],
  );

  const ageOf = (kind: 'end-card' | 'rewind') =>
    Math.max(-1, ...graphics.map((g, i) => (g.kind === kind ? local - graphicsAt[i] : -1)));
  const rewind = ageOf('rewind'),
    ending = ageOf('end-card');
  // An end card is the text: it puts the question on screen itself.
  const speaking = ending < 0;
  if (!useFont()) return null;
  return (
    <>
      {rewind >= 0 && <RewindPicture age={rewind} />}
      {ending >= 0 && <EndShade age={ending} />}
      {speaking && (
        <Overlay
          beat={beat}
          labelAt={labelAt}
          place={places}
          classic={!animated && captions !== 'off'}
        />
      )}
      <Graphics graphics={graphics} startsAt={graphicsAt} boxes={places.graphics} frame={local} />
      {speaking && active && tones && captions !== 'bubble' && (
        <Phrase active={active} tones={tones} frame={frame} box={places.caption} />
      )}
      {speaking && active && captions === 'bubble' && <WordCaptions active={active} box={places.caption} />}
    </>
  );
}
