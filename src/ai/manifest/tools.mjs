// Helpers shared by the manifest files.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : 0));
export const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#b9803f');
export const wordsOf = (caption) => caption.split(/\s+/).filter(Boolean);
// "id (about), id" for the prompt.
export const line = (list) => list.map((x) => x.id + (x.about ? ' (' + x.about + ')' : '')).join(', ');

// Where a word or phrase is spoken, from `start`. Returns -1 when it is not.
export function indexOf(words, phrase, start = 0) {
  const wanted = wordsOf(phrase).map(plain).filter(Boolean);
  if (!wanted.length) return -1;
  const said = words.map(plain);
  for (let i = start; i + wanted.length <= said.length; i++)
    if (wanted.every((w, k) => said[i + k] === w)) return i;
  // A phrase copied imperfectly still names its first word.
  return said.indexOf(wanted[0], start);
}
// Names a word of one shot by its text, which survives an edited line, or by its
// position when the shot says it twice.
export function anchor(words, starts, shot, index) {
  const said = words.slice(starts[shot], starts[shot + 1]);
  const at = index - starts[shot];
  return said.findIndex((w) => plain(w) === plain(words[index])) === at ? words[index].slice(0, 44) : at;
}

// Turns the plan's ids into safe, unique project ids.
export function nameBook() {
  const ids = new Map();
  return {
    add(raw) {
      const base = (raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || 'item').slice(0, 26);
      let id = base;
      for (let n = 2; id === 'camera' || [...ids.values()].includes(id); n++) id = base + '-' + n;
      ids.set(raw, id);
      return id;
    },
    get: (raw) => ids.get(raw),
    has: (raw) => ids.has(raw),
  };
}
