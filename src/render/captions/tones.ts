import type { Word } from '../../audio/captions.ts';
import type { SceneShot, Tone } from '../../scene/schema.ts';

// One palette for captions and graphics.
export const INK = '#12121c';
export const WHITE = '#ffffff';
export const toneColor: Record<Tone, string> = {
  quote: '#ffe22e',
  romance: '#ff7fd1',
  danger: '#ff3b42',
  time: '#8adcff',
  object: '#ff9f38',
};

const list = (s: string) => new Set(s.split(' '));
// Only words that carry the meaning almost everywhere. Anything subtler is the
// director's job, through shot.keywords.
const danger = list(
  'die dies died dying dead death deadly kill kills killed killer killing blood bloody danger dangerous monster murder murdered poison poisoned poisonous knife scream screamed screaming screams curse cursed trapped attack attacked explode exploded explosion terrified terrifying nightmare demon forbidden doomed',
);
const romance = list(
  'love loves loved crush kiss kissed kisses kissing girlfriend boyfriend soulmate soulmates wedding marry married romance romantic valentine sweetheart heart hearts',
);
const time = list(
  'monday tuesday wednesday thursday friday saturday sunday mondays tuesdays wednesdays thursdays fridays saturdays sundays today tonight tomorrow yesterday morning evening afternoon midnight noon night day days week weeks month months year years hour hours minute minutes seconds oclock am pm',
);
const number = list(
  'two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion twice',
);

const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const parts = (w: string) => w.split(/[-–—]/).map(plain).filter(Boolean);

function meaning(w: string): Tone | undefined {
  if (/^["“]?no[.!]+["”]?$/i.test(w)) return 'danger';
  // 3:15 is a time; any other figure is a number, which shares the quote yellow.
  if (/\d:\d\d/.test(w)) return 'time';
  if (/\d/.test(w)) return 'quote';
  const p = parts(w);
  if (p.some((x) => danger.has(x))) return 'danger';
  if (p.some((x) => romance.has(x))) return 'romance';
  if (p.some((x) => time.has(x))) return 'time';
  if (p.length && p.every((x) => number.has(x))) return 'quote';
}

// Words between quotation marks. A quote can run across shots, so this reads the
// whole video. An opening mark that never closes is ignored.
export function quotedWords(words: Word[]) {
  const found = new Set<Word>();
  let open = -1;
  words.forEach((word, i) => {
    const w = word.w;
    if (/^[('‘]*["“]/.test(w)) open = i;
    if (open >= 0 && /["”][.,?!;:)…'’]*$/.test(w) && !(open === i && /^["“][^"”]*$/.test(w))) {
      for (let k = open; k <= i; k++) found.add(words[k]);
      open = -1;
    }
  });
  return found;
}

// The tone of each word in a phrase. Keywords found in the shot win outright;
// without any, one run of words is chosen locally.
export function tonesOf(
  group: Word[],
  shotWords: Word[],
  keywords: SceneShot['keywords'],
  quoted: Set<Word>,
): (Tone | undefined)[] {
  if (keywords?.length) {
    const said = shotWords.map((w) => plain(w.w));
    const tones: (Tone | undefined)[] = said.map(() => undefined);
    // Shorter keywords first, so "grim reaper" overrides "reaper".
    for (const { word, tone } of [...keywords].sort((a, b) => a.word.length - b.word.length)) {
      const wanted = word.split(/\s+/).map(plain).filter(Boolean);
      if (!wanted.length) continue;
      for (let i = 0; i + wanted.length <= said.length; i++)
        if (wanted.every((w, k) => said[i + k] === w)) tones.fill(tone, i, i + wanted.length);
    }
    if (tones.some(Boolean)) return group.map((w) => tones[shotWords.indexOf(w)]);
  }
  if (group.some((w) => quoted.has(w))) return group.map((w) => (quoted.has(w) ? 'quote' : undefined));
  const found = group.map((w) => meaning(w.w));
  const best =
    (['danger', 'romance'] as const).find((t) => found.includes(t)) ??
    (found.includes('time') ? 'time' : found.includes('quote') ? 'quote' : undefined);
  if (!best) return found;
  // Grow over neighbors, so "Friday 98" or "ten years" stays one color.
  const joins = (t?: Tone) => t === best || (best === 'time' && t === 'quote');
  const at = found.indexOf(best);
  let from = at,
    to = at;
  while (from > 0 && joins(found[from - 1])) from--;
  while (to < found.length - 1 && joins(found[to + 1])) to++;
  return found.map((_, i) => (i >= from && i <= to ? best : undefined));
}

// Colors for text that is not spoken, such as an end-card question.
export function toneText(text: string) {
  const words = text.split(/\s+/).filter(Boolean).map((w, i) => ({ line: 0, w, s: i, e: i + 1 }));
  return tonesOf(words, words, undefined, quotedWords(words)).map((tone, i) => ({
    text: words[i].w.toUpperCase(),
    color: tone ? toneColor[tone] : WHITE,
  }));
}
