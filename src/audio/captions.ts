import { z } from 'zod';
import { episodeSchema, FPS } from '../timeline.ts';
import { sceneSchema } from '../scene/schema.ts';

// Only the renderer accepts a derived track. Project files cannot supply media URLs.
const word = z.strictObject({
  line: z.int().nonnegative(),
  w: z.string(),
  s: z.number().nonnegative(),
  e: z.number().positive(),
});
const track = z
  .strictObject({ file: z.string().regex(/^openframe-[a-f0-9-]+\.wav$/), words: z.array(word) })
  .optional();
export const renderSchema = z.union([episodeSchema.extend({ track }), sceneSchema.extend({ track })]);
export type Word = z.infer<typeof word>;
export type RenderEpisode = z.infer<typeof renderSchema>;

// All consumers address a word by its position within the spoken shot.
// Round up to the first frame where that word is highlighted.
export function wordFrame(words: Word[], line: number, index?: number) {
  if (index === undefined) return undefined;
  const word = words.filter((w) => w.line === line)[index];
  return word ? Math.ceil(word.s * FPS) : undefined;
}

// Adapted from playlikemen's captions.py (MIT). Dynamic programming keeps
// long phrases bounded while preferring balanced chunks and natural breaks.
const glue = new Set(
  'of to at my your his her is and with for one that has i so then just way their you in on we was were our its but or from as it into'.split(
    ' ',
  ),
);
const articles = new Set(['the', 'a', 'an', 'mr', 'mrs', 'ms', 'dr']);
const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const LONGEST = 22; // letters across a phrase, unless one word alone is longer

function split(words: Word[], max: number) {
  const cost = Array(words.length + 1).fill(Infinity),
    next: number[] = [];
  cost[words.length] = 0;
  for (let i = words.length - 1; i >= 0; i--) {
    for (let j = i + 1; j <= Math.min(i + max, words.length); j++) {
      const group = words.slice(i, j);
      const { length } = group.map((x) => x.w).join(' ');
      if (length > LONGEST && j > i + 1) break;
      const last = bare(words[j - 1].w);
      const score =
        cost[j] +
        15 +
        (j === words.length ? 0 : articles.has(last) ? 40 : glue.has(last) ? 10 : 0) +
        (j === i + 1 ? 3 : 0) +
        // Long phrases would have to shrink, and very short ones only flicker.
        (j === i + 1 ? 0 : length > 16 ? 20 : length > 13 ? 6 : 0) +
        (words[j - 1].e - words[i].s < 0.25 ? 6 : 0) +
        // A quotation reads better when it opens its own phrase.
        (group.slice(1).some((x) => /^["“]/.test(x.w)) ? 6 : 0);
      if (score < cost[i]) {
        cost[i] = score;
        next[i] = j;
      }
    }
  }
  const chunks: Word[][] = [];
  for (let i = 0; i < words.length; i = next[i]) chunks.push(words.slice(i, next[i]));
  return chunks;
}

const LINGER = 0.25; // seconds a phrase stays after its last word
const BLINK = 0.6; // shorter silences keep the phrase up instead of flashing it off
export function captionGroups(words: Word[], single = false) {
  const chunks: Word[][] = [];
  let start = 0;
  words.forEach((w, i) => {
    const next = words[i + 1];
    const title = articles.has(bare(w.w));
    if (
      !next ||
      next.line !== w.line ||
      (!title && (next.s - w.e > 0.3 || /[.,?!;:…—]["”')]*$/.test(w.w)))
    ) {
      chunks.push(...split(words.slice(start, i + 1), single ? 1 : 3));
      start = i + 1;
    }
  });
  return chunks.map((group, i) => {
    const last = group[group.length - 1].e;
    const next = chunks[i + 1]?.[0].s ?? Infinity;
    return {
      group,
      line: group[0].line,
      start: group[0].s,
      end: next - last < BLINK ? next : last + LINGER,
    };
  });
}
export type CaptionGroup = ReturnType<typeof captionGroups>[number];

// The phrase on screen at a frame. Compared in whole frames, so a word timed to
// a cut shows on the cut's first frame despite rounding in the seconds.
const onset = (s: number) => Math.ceil(s * FPS - 1e-4);
export const activeGroup = (groups: CaptionGroup[], line: number, frame: number) =>
  groups.findLast((c) => c.line === line && onset(c.start) <= frame && frame < onset(c.end));
