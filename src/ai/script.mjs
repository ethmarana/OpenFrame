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

// ---- What the script itself says about each piece ----

const NARRATOR = /^\s*(narrat(or|ion)|voice-?\s?over|v\.?\s?o\.?)\s*(\([^)]*\))?\s*:/i;
const HEADING = /^\s*(#|(scene|setting|place|location|title|act|chapter|part|int\.?|ext\.?|fade|cut to)\b)/i;
const SAYS =
  /^\s*["“”']?(.{1,30}?)\s+(says?|said|asks?|asked|shouts?|shouted|whispers?|whispered|replies|replied|answers?|answered|yells?|yelled|screams?|screamed|mutters?|muttered|cries|cried|calls?|called)\b[^:"“]{0,30}[:,]?\s*$/i;
// One role per piece: `narration` or `speech` when the script marks it so, `note`
// for headings, bracketed text and the names before a colon, otherwise `text`.
// `by` is who the script says is speaking.
export function rolesOf(script, names = []) {
  const { text, pieces } = script;
  const known = new Set(names.map((n) => n.toLowerCase()));
  let line = -1,
    mode = { role: 'text' };
  return pieces.map(({ start, end }) => {
    const from = text.lastIndexOf('\n', start - 1) + 1;
    const words = text.slice(start, end);
    if (from !== line) {
      line = from;
      const row = text.slice(from, (text.indexOf('\n', from) + 1 || text.length + 1) - 1);
      const label = /^\s*([^.:!?"“”()[\]]{1,40}):(?=\s|$)/.exec(row)?.[1].trim();
      const speaker = label && (SAYS.exec(label)?.[1] ?? (known.has(label.toLowerCase()) ? label : undefined));
      mode = NARRATOR.test(row)
        ? { role: 'narration' }
        : HEADING.test(row)
          ? { role: 'note' }
          : speaker
            ? { role: 'speech', by: speaker, quoted: /["“]/.test(row) }
            : { role: 'text' };
      mode.label = from + (label ? row.indexOf(':') + 1 : 0);
    }
    if (/^[([]/.test(words) || end <= mode.label) return { role: 'note' };
    // Beside a quote stands what they do, not what they say.
    if (mode.quoted && !/["“]/.test(text[start - 1] ?? '')) return { role: 'text' };
    return { role: mode.role, ...(mode.by ? { by: mode.by } : {}) };
  });
}
export const isMarked = (roles) => roles.some((r) => r.role === 'narration' || r.role === 'speech');

// Rough speaking time of some words in seconds, before any narration exists.
const STOP = /[.!?…]["”')\]]*$/,
  PAUSE = /[.,!?;:…—]["”')\]]*$/;
export const secondsOf = (words) =>
  words.reduce((t, w) => t + 0.1 + 0.036 * w.replace(/[^\p{L}\p{N}]/gu, '').length + (STOP.test(w) ? 0.2 : PAUSE.test(w) ? 0.14 : 0), 0);

// Why a script cannot become a video, in plain words, or nothing. Asked before the
// AI is, so a hopeless script costs nothing.
export function problemWith(script, limit) {
  const { text } = script;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (!letters) return 'Write the script first.';
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (latin < 0.7 * letters) return 'The narrator reads English only. Write the script in English.';
  if (text.split(/\s+/).some((w) => w.length > 200))
    return 'The narrator reads English words with spaces between them. Part of this script has no spaces.';
  const roles = rolesOf(script);
  const marked = isMarked(roles);
  const spoken = script.pieces.flatMap((_, i) =>
    (marked ? ['narration', 'speech'] : ['text']).includes(roles[i].role) ? pieceText(script, i + 1).split(/\s+/) : [],
  );
  const seconds = secondsOf(spoken);
  // The estimate can be a tenth off either way, so only refuse what is clearly too long.
  if (seconds <= limit * 1.1) return undefined;
  const cut = Math.ceil((spoken.length * (seconds - limit * 0.97)) / seconds / 10) * 10;
  return `This script takes about ${Math.round(seconds / 5) * 5} seconds to read, and a video can be ${limit} seconds long. Cut about ${cut} words.`;
}
