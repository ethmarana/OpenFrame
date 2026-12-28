import { z } from 'zod';
import { surroundings } from '../builder.ts';
import { buildings } from './buildings.ts';
import type { Part } from './define.ts';
import { furniture } from './furniture.ts';
import { nature } from './nature.ts';
import { shell } from './shell.ts';
import { signs } from './signs.ts';
import { street } from './street.ts';

// Every part a place can use, by name.
export const parts = { ...shell, ...furniture, ...signs, ...nature, ...street, ...buildings };
export type PartName = keyof typeof parts;
export const partNames = Object.keys(parts) as [PartName, ...PartName[]];

const coord = z.number().min(-400).max(400);
export const point = z.tuple([coord, coord, coord]);
const common = {
  // Names the part's own seats and surfaces, such as `sofa_1`.
  id: z.string().regex(/^[a-z][a-z0-9_]{0,31}$/).optional(),
  at: point.default([0, 0, 0]),
  turn: z.number().min(-360).max(360).default(0), // degrees; 0 faces +z
  seed: z.int().min(0).max(9999).default(0),
  scale: z.number().min(0.05).max(10).default(1),
  // Hangs on, or stands against, a wall of the room, so it hides with that wall.
  on: z.enum(surroundings).default('main'),
  repeat: z.strictObject({ count: z.int().min(2).max(60), step: point }).optional(),
};
const placement = z.object(common);
type Schema<N extends PartName> = (typeof parts)[N]['schema'];
export type Placed = { [N in PartName]: { part: N } & z.infer<typeof placement> & z.infer<Schema<N>> }[PartName];
export type PlacedInput = { [N in PartName]: { part: N } & z.input<typeof placement> & z.input<Schema<N>> }[PartName];
const records = partNames.map((name) => z.strictObject({ part: z.literal(name), ...common, ...parts[name].schema.shape }));
export const placedSchema = z.discriminatedUnion('part', records as never) as unknown as z.ZodType<Placed, PlacedInput>;
export const partOf = (name: PartName) => parts[name] as Part;
