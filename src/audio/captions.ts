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
  'the a an of to at my your his her is and with for one that has i so then just way their you'.split(
    ' ',
  ),
);
function split(words: Word[], max: number) {
  const cost = Array(words.length + 1).fill(Infinity),
    next: number[] = [];
  cost[words.length] = 0;
  for (let i = words.length - 1; i >= 0; i--) {
    for (let j = i + 1; j <= Math.min(i + max, words.length); j++) {
      const text = words
        .slice(i, j)
        .map((x) => x.w)
        .join(' ');
      if (text.length > 18 && j > i + 1) break;
      const bad = j < words.length && glue.has(words[j - 1].w.toLowerCase().replace(/[^a-z]/g, ''));
      const score = cost[j] + 15 + (bad ? 10 : 0) + (j === i + 1 ? 3 : 0);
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
export function captionGroups(words: Word[], single = false) {
  const chunks: Word[][] = [];
  let start = 0;
  words.forEach((w, i) => {
    const next = words[i + 1];
    if (!next || next.line !== w.line || next.s - w.e > 0.3 || /[.,?!]["”]?$/.test(w.w)) {
      chunks.push(...split(words.slice(start, i + 1), single ? 1 : 3));
      start = i + 1;
    }
  });
  return chunks.map((group, i) => ({
    group,
    line: group[0].line,
    start: group[0].s,
    end: Math.min(group[group.length - 1].e + 0.25, chunks[i + 1]?.[0].s ?? Infinity),
  }));
}
