import { z } from 'zod';
import { lookSchema } from '../characters/look.ts';
import { partSchema, point, size } from './parts.ts';
export { finishes, partSchema, point, scenePart, screenKinds, shapes, type Part, type ScreenKind } from './parts.ts';

// One saved model: a character or a prop, reused by name in any video. Entries
// are data. A GLB or GLTF file is referred to by its bare name and kept beside
// the entry, so nothing here can point outside the library's own folder.
// Names and descriptions reach the AI's prompt, so each stays on one line.
const line = (max: number) =>
  z
    .string()
    .overwrite((s) => s.replace(/[\s\p{Cc}]+/gu, ' ').trim())
    .min(1)
    .max(max);
export const LIBRARY_VERSION = 1;
export const itemId = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,31}$/, 'Use lowercase letters, digits, - or _, starting with a letter')
  .refine((s) => s !== 'camera', 'camera is reserved');
export const attachNames = ['head', 'eyes', 'left-hand', 'right-hand', 'seat', 'grip', 'top', 'neck'] as const;
const file = z.string().regex(/^[a-z][a-z0-9_-]{0,31}\.(glb|gltf)$/, 'Use a bare file name such as robot.glb');
const about = {
  version: z.literal(LIBRARY_VERSION).default(LIBRARY_VERSION),
  id: itemId,
  name: line(40),
  description: line(200), // what the AI reads when choosing
  source: z.strictObject({
    origin: z.enum(['built-in', 'ai', 'user']),
    license: line(120), // who may use it, for example "CC0" or "my own work"
    author: line(80).optional(),
    link: z.url({ protocol: /^https?$/ }).max(300).optional(),
  }),
  // Width, height and depth in scene units; a teenager is about 2.4 tall.
  size,
  // `ride` is a vehicle or a mount. Whoever wears it is on it: seated at its `seat`, or
  // standing on its `grip`. It faces the way they go.
  // Named places on the model. A held object is placed by its `grip`. A worn one
  // is placed by its `neck`, `head` or `eyes`, the point that meets the wearer's own.
  attach: z.partialRecord(z.enum(attachNames), point).default({}),
  actions: z.array(z.enum(['hold', 'sit', 'place-on', 'open', 'wear', 'read', 'drink', 'rock', 'ride'])).max(8).default([]),
};
const gltf = z.strictObject({ type: z.literal('gltf'), file });
// An entry may only name its own file, or removing one could delete another's.
const ownFile = ({ id, model }: { id: string; model: { type: string; file?: string } }) =>
  model.type !== 'gltf' || model.file === id + '.glb' || model.file === id + '.gltf';
const ownFileRule = { path: ['model', 'file'], error: 'The file must be named after the entry, such as robot.glb for robot' };
export const characterItem = z
  .strictObject({
    ...about,
    kind: z.literal('character'),
    model: z.discriminatedUnion('type', [z.strictObject({ type: z.literal('look'), look: lookSchema }), gltf]),
  })
  .refine(ownFile, ownFileRule);
export const propItem = z
  .strictObject({
    ...about,
    kind: z.literal('prop'),
    model: z.discriminatedUnion('type', [
      // `joints` are the points groups of parts turn around, such as the hinge of a lid.
      z.strictObject({ type: z.literal('parts'), parts: z.array(partSchema).min(1).max(40), joints: z.record(z.string().max(32), point).optional() }),
      gltf,
    ]),
  })
  .refine(ownFile, ownFileRule);
export const itemSchema = z.discriminatedUnion('kind', [characterItem, propItem]);
export type LibraryItem = z.infer<typeof itemSchema>;
export type CharacterItem = z.infer<typeof characterItem>;
export type PropItem = z.infer<typeof propItem>;
