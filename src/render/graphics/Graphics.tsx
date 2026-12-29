import { interpolate, useVideoConfig } from 'remotion';
import type { SceneShot } from '../../scene/schema';
import { Ink } from '../captions/Ink';
import { shown, type Box } from '../captions/place';
import { toneColor, WHITE } from '../captions/tones';
import { Comments } from './Comments';
import { EndCard } from './EndCard';
import { RewindLabel } from './Rewind';

type Graphic = NonNullable<SceneShot['graphics']>[number];
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Slams in slightly large and settles.
const slam = (age: number) => interpolate(age, [0, 3, 6], [1.45, 0.95, 1], clamp);

// "FRIDAY / 98": a small line over a large number.
function Counter({ g, age, box }: { g: Graphic; age: number; box: Box }) {
  const { width, height } = useVideoConfig();
  const tall = (box.bottom - box.top) * height,
    wide = (box.right - box.left) * width;
  // The number lands a beat after its label.
  const late = age - 3;
  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        transform: `rotate(-4deg) scale(${slam(age)})`,
        opacity: interpolate(age, [-1, 1], [0, 1], clamp),
      }}
    >
      {g.text && <Ink runs={[{ text: g.text.toUpperCase() }]} size={tall * 0.36} width={wide} outline={0.22} />}
      {g.detail && (
        <div style={{ marginTop: -tall * 0.06, opacity: late < 0 ? 0 : 1, transform: `scale(${slam(late)})` }}>
          <Ink
            runs={[{ text: g.detail.toUpperCase(), color: toneColor.quote }]}
            size={tall * 0.64}
            width={wide}
            outline={0.17}
          />
        </div>
      )}
    </div>
  );
}

const SOUND = 34; // frames a sound word stays
const STICKER = 32;
// A small comic mark that pops up on its word, bobs and shrinks away. The timing is the
// one of the stickers in roblox-reels-skill; see THIRD_PARTY_NOTICES.md.
function Sticker({ g, age, box }: { g: Graphic; age: number; box: Box }) {
  const { width, height } = useVideoConfig();
  if (age >= STICKER) return null;
  const grow = interpolate(age, [0, 3, 6, STICKER - 4, STICKER], [0.6, 1.15, 1, 1, 0], clamp);
  const color = /^[-−]|!/.test(g.text) ? toneColor.danger : toneColor.quote;
  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transform: `translateY(${Math.sin(age * 0.25) * 0.003 * height}px) rotate(8deg) scale(${grow})`,
      }}
    >
      <Ink runs={[{ text: g.text.toUpperCase(), color }]} size={0.062 * height} width={(box.right - box.left) * width} outline={0.2} />
    </div>
  );
}

function SoundWord({ g, age, box, turn }: { g: Graphic; age: number; box: Box; turn: number }) {
  const { width, height } = useVideoConfig();
  if (age >= SOUND) return null;
  const rattle = Math.exp(-age / 4) * Math.sin(age * 2.6) * 5;
  const grow = interpolate(age, [0, 3, 6, SOUND], [0.4, 1.18, 1, 1.05], clamp);
  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: interpolate(age, [SOUND - 6, SOUND], [1, 0], clamp),
        transform: `rotate(${turn + rattle}deg) skewX(-10deg) scale(${grow})`,
      }}
    >
      <Ink
        runs={[
          { text: g.text.toUpperCase(), color: toneColor.object },
          ...(g.detail ? [{ text: g.detail, color: WHITE }] : []),
        ]}
        size={0.066 * height}
        width={(box.right - box.left) * width * 0.92}
        rim={WHITE}
      />
    </div>
  );
}

export function Graphics({
  graphics,
  startsAt,
  boxes,
  frame,
}: {
  graphics: Graphic[];
  startsAt: number[];
  boxes: Box[];
  frame: number; // of the shot
}) {
  const { width, height } = useVideoConfig();
  const comments = graphics.flatMap((g, i) => (g.kind === 'comment' ? [{ g, age: frame - startsAt[i] }] : []));
  const first = graphics.findIndex((g) => g.kind === 'comment');
  const up = shown(graphics, startsAt, frame);
  return graphics.map((g, i) => {
    const age = frame - startsAt[i];
    const box = boxes[i];
    // All comments draw together, in the place of the first one listed.
    if (g.kind === 'comment' ? i !== first || !up.some((on, k) => on && graphics[k].kind === 'comment') : !up[i])
      return null;
    return (
      <div
        key={i}
        style={{
          position: 'absolute',
          left: box.left * width,
          top: box.top * height,
          width: (box.right - box.left) * width,
          height: (box.bottom - box.top) * height,
        }}
      >
        {g.kind === 'counter' && <Counter g={g} age={age} box={box} />}
        {g.kind === 'comment' && <Comments cards={comments} />}
        {g.kind === 'sound-word' && <SoundWord g={g} age={age} box={box} turn={i % 2 ? 6 : -8} />}
        {g.kind === 'sticker' && <Sticker g={g} age={age} box={box} />}
        {g.kind === 'rewind' && <RewindLabel text={g.text || 'Rewind'} detail={g.detail} age={age} />}
        {g.kind === 'end-card' && <EndCard question={g.text} detail={g.detail} age={age} />}
      </div>
    );
  });
}
