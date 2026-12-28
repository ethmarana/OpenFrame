import { z } from 'zod';
import { moods } from '../scene/schema.ts';
import { placedSchema, point } from './parts/index.ts';

// A place is data: parts with positions, named spots and a mood. Units match the
// characters, who are about 2.9 tall. They act around the origin and face +z.
const id = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);
const facing = z.number().min(-360).max(360).default(0);
export const setSchema = z.strictObject({ id, parts: z.array(placedSchema).max(600) });
export const placeSchema = z.strictObject({
  id,
  name: z.string().min(1).max(60),
  about: z.string().min(1).max(200), // one sentence for the AI
  indoor: z.boolean(),
  mood: z.enum(moods),
  // How much further away the mood's fog lies here. Streets and long corridors
  // need more than a small set.
  haze: z.number().min(0.5).max(8).default(1),
  // Several places can be views of one shared set, such as the town. `at` is the
  // point of the set where the characters stand, and `turn` the way they face.
  view: z
    .strictObject({
      set: id,
      at: point.default([0, 0, 0]),
      turn: facing,
      pitch: z.number().min(-60).max(60).default(0), // tips the far side up, for views from above
      scale: z.number().min(0.01).max(4).default(1),
      detail: z.number().min(0).max(400).default(21), // full detail within this distance
      reach: z.number().min(5).max(600).default(120), // nothing is built beyond it
    })
    .optional(),
  parts: z.array(placedSchema).max(300).default([]),
  // Where people stand, sit or lie. Heights are included in `at`.
  spots: z.array(z.strictObject({ name: id, at: point, facing, pose: z.enum(['stand', 'sit', 'lie']).default('stand') })).max(60).default([]),
  // Where objects rest: the height of the surface is in `at`.
  rests: z.array(z.strictObject({ name: id, at: point, size: z.tuple([z.number().positive(), z.number().positive()]).default([1, 1]) })).max(60).default([]),
});
export type Place = z.infer<typeof placeSchema>;
export type PlaceInput = z.input<typeof placeSchema>;
export type PlaceSet = z.infer<typeof setSchema>;
export type SetInput = z.input<typeof setSchema>;
