import { z } from 'zod';
import { generate } from './generate.ts';
import { hasPlace, placeOf, stageOf } from './registry.ts';
import { requestSchema } from './request.ts';
import { placeSchema, type Place } from './schema.ts';
import { measure } from './stage.ts';

// Places a project carries with it: a request that builds the same place every
// time, or the full data of one that was edited.
const id = z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/);
export const ownPlaceSchema = z.union([z.strictObject({ id, request: requestSchema }), z.strictObject({ id, place: placeSchema })]);
export type OwnPlace = z.infer<typeof ownPlaceSchema>;
const HEAVY = 500_000; // triangles

const made = new WeakMap<OwnPlace, Place | string>();
// The place for an entry, or what is wrong with it.
function build(entry: OwnPlace): Place | string {
  let result = made.get(entry);
  if (result !== undefined) return result;
  try {
    result = 'request' in entry ? generate(entry.request) : entry.place;
    // Requests are built within limits; data can be anything.
    if ('place' in entry && measure(stageOf(result)).triangles > HEAVY) result = 'is too detailed to draw';
  } catch (error) {
    result = 'cannot be built: ' + (error instanceof Error ? error.message : String(error));
  }
  made.set(entry, result);
  return result;
}
// The place a shot's location names, or null for an older set or an unknown id.
export function placeAt(location: string, own: readonly OwnPlace[] = []): Place | null {
  if (hasPlace(location)) return placeOf(location);
  const entry = own.find((p) => p.id === location),
    found = entry && build(entry);
  return typeof found === 'object' ? found : null;
}
export function ownPlaceProblems(own: readonly OwnPlace[] = [], taken: readonly string[]): string[] {
  const seen = new Set(taken);
  return own.flatMap((p) => {
    const found = build(p),
      again = seen.has(p.id);
    seen.add(p.id);
    return [...(again ? [`Two places are called "${p.id}"`] : []), ...(typeof found === 'string' ? [`The place "${p.id}" ${found}`] : [])];
  });
}
