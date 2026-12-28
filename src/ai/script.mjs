// Cut the user's script into numbered pieces. The model refers to pieces by
// number, so it cannot reword a line, and anything it skips can be reported.
const LONG = 110,
  MAX = 200;
const piece = /\([^()\n]*\)|\[[^\]\n]*\]|"[^"\n]+"|“[^”\n]+”|(?:[^"“([.!?…]|[.!?…](?!\s|$|["“([]))+[.!?…]*|[^\s]/gu;

export function splitScript(source) {
  const text = source.replace(/\r\n?/g, '\n');
  const pieces = [];
  function add(start, end) {
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    // Bare punctuation stays reachable inside its neighbors' slice.
    if (!/[\p{L}\p{N}]/u.test(text.slice(start, end))) return;
    if (end - start > LONG) {
      const body = text.slice(start, end);
      const middle = body.length / 2;
      const breaks = [...body.matchAll(/[,;:—]\s/g)].map((m) => m.index + 1);
      if (!breaks.length && body.length > MAX) breaks.push(...[...body.matchAll(/\s/g)].map((m) => m.index));
      const best = breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
      if (best) {
        add(start, start + best);
        add(start + best, end);
        return;
      }
      if (body.length > MAX) {
        add(start, start + MAX);
        add(start + MAX, end);
        return;
      }
    }
    pieces.push({ start, end });
  }
  let offset = 0;
  for (const line of text.split('\n')) {
    // "Narrator:", "Scene 2:" and similar are their own piece.
    const label = /^\s*[^.:!?"“”()[\]]{1,40}:(?=\s|$)/.exec(line)?.[0].length ?? 0;
    if (label) add(offset, offset + label);
    for (const m of line.slice(label).matchAll(piece)) {
      const start = offset + label + m.index,
        end = start + m[0].length;
      const quoted = /^["“]/.test(m[0]) && m[0].length > 1;
      add(start + (quoted ? 1 : 0), end - (quoted ? 1 : 0));
    }
    offset += line.length + 1;
  }
  return { text, pieces };
}

export const pieceText = ({ text, pieces }, n) => text.slice(pieces[n - 1].start, pieces[n - 1].end);
export const numbered = (script) =>
  script.pieces.map((_, i) => `[${i + 1}] ${pieceText(script, i + 1).replace(/\s+/g, ' ')}`).join('\n');

// The user's exact words for some pieces. Neighbors keep the punctuation between them.
export function wording({ text, pieces }, numbers) {
  const runs = [];
  for (const n of numbers) {
    const last = runs.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs
    .map(([a, b]) => {
      let { start } = pieces[a - 1],
        { end } = pieces[b - 1];
      const slice = text.slice(start, end);
      if (/["”]/.test(text[end] ?? '') && /["“]/.test(slice)) end++;
      if (/["“]/.test(text[start - 1] ?? '') && /["”]/.test(slice)) start--;
      return text.slice(start, end).replace(/\s+/g, ' ');
    })
    .join(' ');
}
