import { places as built, sets as shared } from './data/index.ts';
import { BUDGET, intrudes, raise, stage, type Staged } from './stage.ts';
import { placeSchema, setSchema, type Place, type PlaceInput, type PlaceSet } from './schema.ts';

// Built places by id. Free of React, so the director, tests and exporter can use it.
const index = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
const sets = index(shared.map((s) => setSchema.parse(s)));
const places = index(built.map((p) => placeSchema.parse(p)));
export const placeIds = [...places.keys()];
export const hasPlace = (id: string) => places.has(id);
export function placeOf(id: string): Place {
  const found = places.get(id);
  if (!found) throw Error('Unknown place ' + id + '. Known places: ' + placeIds.join(', '));
  return found;
}
export const setOf = (id: string): PlaceSet | undefined => sets.get(id);

// Everything wrong with a place, in words the AI can act on. Empty means usable.
export function placeProblems(input: unknown): string[] {
  const parsed = placeSchema.safeParse(input);
  if (!parsed.success) return parsed.error.issues.map((i) => (i.path.join('.') || 'place') + ': ' + i.message);
  const place = parsed.data,
    problems: string[] = [];
  if (place.view && !sets.has(place.view.set)) return ['view.set: unknown set ' + place.view.set];
  let staged: Staged;
  try {
    staged = stage(place, place.view && sets.get(place.view.set), BUDGET);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  const names = [...staged.spots, ...staged.rests].map((s) => s.name);
  for (const [list, what] of [
    [staged.spots, 'spot'],
    [staged.rests, 'surface'],
  ] as const) {
    const seen = new Set<string>();
    for (const { name } of list) {
      if (seen.has(name)) problems.push('two ' + what + 's are called ' + name);
      seen.add(name);
    }
  }
  if (!names.length) problems.push('the place names no spots');
  if (!place.view || place.view.scale === 1) {
    const blocked = new Set(staged.solids.filter((s) => intrudes(s)).map((s) => s.part));
    for (const part of blocked) problems.push(part + ' stands in the acting area (x -2.6 to 2.6, z -2.6 to 1)');
  }
  return problems;
}
const staged = new Map<string, Staged>();
const KEEP = 8;
// Shapes for a place, remembered for the few most recent ones. Rooms rise for a
// character who would not fit under the ceiling.
export function stageOf(built: Place, tallest = 1): Staged {
  const place = raise(built, tallest),
    set = place.view && sets.get(place.view.set),
    room = set && raise(set, tallest);
  const key = JSON.stringify([place, room === set ? 0 : tallest]);
  let found = staged.get(key);
  if (found) staged.delete(key);
  else found = stage(place, room);
  staged.set(key, found);
  if (staged.size > KEEP) staged.delete(staged.keys().next().value!);
  return found;
}
export const resolve = (place: string | Place | PlaceInput) => (typeof place === 'string' ? placeOf(place) : placeSchema.parse(place));
export const spotsOf = (place: string | Place) => stageOf(resolve(place)).spots;
export const restsOf = (place: string | Place) => stageOf(resolve(place)).rests;
// Lamps of a place, for the Light component.
export const practicalsOf = (place: string | Place) => stageOf(resolve(place)).practicals;

// One compact line per place for the AI.
export const placeList = () =>
  placeIds.map((id) => {
    const p = placeOf(id);
    return { id, name: p.name, about: p.about, indoor: p.indoor, mood: p.mood, spots: spotsOf(p).map((s) => s.name), surfaces: restsOf(p).map((r) => r.name) };
  });
