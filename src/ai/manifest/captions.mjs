import { z } from 'zod';
import { graphicSchema, tones as known } from '../../scene/schema.ts';
import { anchor, indexOf, line, plain, wordsOf } from './tools.mjs';

const meaning = { quote: 'numbers, quotes', romance: 'love', danger: 'death, refusal', time: 'days, places, weather', object: 'things' };
export const tones = known.map((id) => ({ id, about: meaning[id] }));
const uses = {
  counter: '`text` over a big number or word in `detail`, such as DAY and 12',
  comment: 'a viewer comment, name in `detail`',
  'sound-word': 'a drawn noise such as ACHOO',
  rewind: 'time runs back',
  'end-card': 'closing question in `text`, two answers in `detail` split by |',
};
// A sticker is offered by the presets that use it.
export const graphics = graphicSchema.shape.kind.options.filter((id) => id !== 'sticker').map((id) => ({ id, about: uses[id] }));
const LABEL = 'label',
  CARD = 'end-card';
const drawable = (g) => g.kind === 'rewind' || g.text.trim();

export const area = {
  prompt: ({ tones, graphics }) => [
    'KEYWORDS color the captions: ' + line(tones) + '. Copy one or two words from about every phrase; the rest stay white.',
    'GRAPHICS appear on the word in `on`: ' +
      line([...graphics, { id: LABEL, about: 'a small sign of up to 12 characters' }]) +
      '. Use one only where the script calls for it; most scenes have none.',
  ],
  fields: ({ tones, graphics }) => ({
    keywords: z.array(z.strictObject({ word: z.string(), tone: z.enum(tones.map((t) => t.id)) })),
    graphics: z.array(
      z.strictObject({
        kind: z.enum([...graphics.map((g) => g.id), LABEL]),
        text: z.string(),
        detail: z.string(),
        on: z.string(),
      }),
    ),
  }),
  // Words on which something appears that viewers need time to read.
  holds: (scene, words) =>
    scene.graphics.filter((g) => ['counter', 'comment'].includes(g.kind)).map((g) => Math.max(0, indexOf(words, g.on))),

  // Keywords, label and at most one graphic for one shot.
  shot(scene, { words, starts, index, person }) {
    const said = words.slice(starts[index], starts[index + 1]);
    const keywords = [];
    for (const { word, tone } of scene.keywords) {
      // A phrase cut in two keeps its color on both sides.
      const whole = indexOf(words, word) >= 0;
      const text = wordsOf(word).filter((w) => plain(w) && indexOf(said, w) >= 0).join(' ').slice(0, 44);
      if (whole && text && keywords.length < 12 && !keywords.some((k) => k.word === text)) keywords.push({ word: text, tone });
    }
    const shown = scene.graphics
      .filter((g) => g.kind !== CARD && drawable(g))
      .map((g) => ({ ...g, word: indexOf(words, g.on) }))
      .filter((g) => starts.findLastIndex((s) => s <= Math.max(0, g.word)) === index);
    const label = shown.find((g) => g.kind === LABEL)?.text.trim().slice(0, 12) ?? '';
    // More than one at a time collides.
    const graphics = shown
      .filter((g) => g.kind !== LABEL)
      .slice(0, 1)
      .map((g) => ({
        kind: g.kind,
        text: g.text.trim().slice(0, 60),
        ...(g.kind === 'sticker' ? { ...(person?.(g.detail) ? { on: person(g.detail) } : {}) } : { detail: g.detail.trim().slice(0, 80) }),
        at: g.word < 0 ? 0 : { word: anchor(words, starts, index, g.word) },
      }));
    return { label, ...(keywords.length ? { keywords } : {}), ...(graphics.length ? { graphics } : {}) };
  },
  // It hides the captions, so it gets a silent shot of its own.
  endCard(scene) {
    const card = scene.graphics.find((g) => g.kind === CARD && g.text.trim());
    return card && { kind: CARD, text: card.text.trim().slice(0, 60), detail: card.detail.trim().slice(0, 80), at: 0 };
  },
};
