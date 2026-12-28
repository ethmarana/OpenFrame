import { z } from 'zod';
import { cast } from './characters.ts';
import { files } from './files.ts';
import { props } from './props.ts';
import { itemSchema, partSchema, type CharacterItem, type LibraryItem, type Part, type PropItem } from './schema.ts';
import { STANDING } from './gltf.ts';

// The library is a plain list. Built-in entries come first and cannot be
// replaced. Everything returns new data, so it is safe to use while rendering.
export type Library = readonly LibraryItem[];
type Vec = [number, number, number];
type Placed = Pick<Part, 'size' | 'at' | 'turn'> & Partial<Pick<Part, 'shape' | 'taper'>>;
const round = (v: number) => +v.toFixed(4);

// Room a set of parts takes up, after turning each one.
export function boundsOf(parts: Placed[]): { min: Vec; max: Vec } {
  const min: Vec = [Infinity, Infinity, Infinity],
    max: Vec = [-Infinity, -Infinity, -Infinity];
  for (const { size, at, turn = [0, 0, 0], shape, taper = 1 } of parts) {
    const wide = shape === 'cylinder' ? Math.max(1, taper) : 1; // it may flare toward the top
    const [a, b, c] = turn.map((d) => (d * Math.PI) / 180);
    for (let i = 0; i < 8; i++) {
      let [x, y, z] = size.map((s, k) => (((i >> k) & 1 ? s : -s) / 2) * (k === 1 ? 1 : wide));
      // The order three.js uses for its default angles: Z, then Y, then X.
      [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
      [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
      [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
      [x + at[0], y + at[1] + size[1] / 2, z + at[2]].forEach((v, k) => {
        min[k] = Math.min(min[k], v);
        max[k] = Math.max(max[k], v);
      });
    }
  }
  return { min, max };
}
// Joints of a built character standing still.
const body = { head: [0, 2.18, 0], eyes: [0, 2.15, 0.3], 'left-hand': [0.72, 1, 0], 'right-hand': [-0.72, 1, 0], seat: [0, 0.97, 0] };

// Fills in what can be measured, then checks the rest.
export function parseItem(data: unknown): LibraryItem {
  const raw = data as { model?: { type?: unknown; parts?: unknown; look?: { height?: unknown } }; attach?: object };
  if (raw?.model?.type === 'parts') {
    const parts = z.array(partSchema).min(1).max(40).parse(raw.model.parts);
    const { min, max } = boundsOf(parts);
    if (Math.abs(min[1]) > 0.1) throw Error('A prop must stand on y 0. This one starts at ' + round(min[1]) + '.');
    const size = max.map((v, i) => round(v - min[i]));
    return itemSchema.parse({ ...raw, size, attach: { grip: [0, 0, 0], top: [0, round(max[1]), 0], ...raw.attach } });
  }
  if (raw?.model?.type === 'look') {
    const given = raw.model.look?.height;
    const h = typeof given === 'number' ? given : 1;
    const attach = Object.fromEntries(Object.entries(body).map(([k, p]) => [k, p.map((v) => round(v * h))]));
    return itemSchema.parse({ ...raw, size: [1.93, STANDING, 0.55].map((v) => round(v * h)), attach });
  }
  return itemSchema.parse(raw);
}
export type Checked = { ok: true; item: LibraryItem } | { ok: false; reason: string };
export function checkItem(data: unknown): Checked {
  try {
    return { ok: true, item: parseItem(data) };
  } catch (e) {
    if (!(e instanceof z.ZodError)) return { ok: false, reason: (e as Error).message };
    return { ok: false, reason: e.issues.map((i) => (i.path.length ? i.path.join('.') + ': ' : '') + i.message).join('; ') };
  }
}

const source = { origin: 'built-in', license: 'Original to OpenFrame' };
export const builtIn: Library = [
  ...cast.map(({ look, ...about }) => parseItem({ ...about, kind: 'character', source, model: { type: 'look', look } })),
  ...props.map(({ parts, ...about }) => parseItem({ ...about, kind: 'prop', source, model: { type: 'parts', parts } })),
  ...files.map(parseItem),
];

export const listItems = (library: Library = builtIn, kind?: LibraryItem['kind']) =>
  library.filter((i) => !kind || i.kind === kind);
// By id first, then by name in any case.
export function findItem(library: Library, idOrName: string, kind?: LibraryItem['kind']) {
  const name = idOrName.trim().toLowerCase();
  const list = listItems(library, kind);
  return list.find((i) => i.id === name) ?? list.find((i) => i.name.toLowerCase() === name);
}
export const findCharacter = (library: Library, idOrName: string) =>
  findItem(library, idOrName, 'character') as CharacterItem | undefined;
export const findProp = (library: Library, idOrName: string) => findItem(library, idOrName, 'prop') as PropItem | undefined;

// Returns a new library. Only a saved entry can be replaced, and only on request.
export function addItem(library: Library, data: unknown, { replace = false } = {}): Library {
  const item = parseItem(data);
  if (builtIn.some((i) => i.id === item.id)) throw Error('The id ' + item.id + ' belongs to a built-in model.');
  const twin = library.find((i) => i.id === item.id) ?? library.find((i) => i.name.toLowerCase() === item.name.toLowerCase());
  if (twin && !(replace && twin.id === item.id)) throw Error('The library already has ' + twin.name + ' (' + twin.id + ').');
  return [...library.filter((i) => i.id !== item.id), item];
}
// Built-in entries plus the user's own.
export const openLibrary = (saved: readonly unknown[] = []): Library =>
  saved.reduce<Library>((library, item) => addItem(library, item), builtIn);

// What one project can use: its own embedded entries first, then the built-in ones.
// Lookups take the first match, so a project keeps its look if a later version of
// OpenFrame ships a model with the same id or name.
export const projectLibrary = (own: Library = []): Library => (own.length ? [...own, ...builtIn] : builtIn);

// Overall height of a character against a teenager, for the scene's scale.
export const statureOf = (item?: LibraryItem) =>
  item?.kind === 'character' && item.model.type === 'look' ? item.model.look.height : 1;

// One short line per entry, for the AI.
export const describe = (library: Library, kind?: LibraryItem['kind']) =>
  listItems(library, kind)
    .map((i) => `${i.id} (${i.kind}, ${i.size.map((v) => +v.toFixed(1)).join('x')}): ${i.description}`)
    .join('\n');
