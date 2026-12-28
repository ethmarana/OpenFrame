import { z } from 'zod';
import { hex, lookSchema } from '../characters/look.ts';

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
const coord = z.number().min(-20).max(20);
export const point = z.tuple([coord, coord, coord]);
const length = z.number().min(0.001).max(20);
const size = z.tuple([length, length, length]);

export const shapes = ['box', 'sphere', 'cylinder', 'cone', 'torus', 'wedge', 'heart', 'star', 'profile'] as const;
export const finishes = ['matte', 'glossy', 'metal', 'glass', 'glow'] as const;
// What a screen can show. The words come from the object's `text`, in parts divided by |.
export const screenKinds = ['chart', 'search', 'lesson', 'class', 'title', 'code', 'messages', 'page', 'meter'] as const;
export type ScreenKind = (typeof screenKinds)[number];
// A profile is any flat outline, given by `points` from 0 to 1 across and up its size,
// cut out and as thick as its depth. Its `taper` narrows the depth toward the top.
// A wedge is a flat triangle pointing up; like the heart and star it faces forward.
// A superset of the parts a scene object uses, with the same meaning: `at` is
// the center of the part's base and `size` is its width, height and depth.
export const scenePart = z.strictObject({
  shape: z.enum(shapes),
  size,
  color: hex,
  at: point.default([0, 0, 0]),
  turn: z.tuple([z.number(), z.number(), z.number()]).optional(), // degrees, around the part's middle
  finish: z.enum(finishes).optional(),
  round: z.number().min(0).max(0.5).optional(), // edges of a box, against its thinnest side
  taper: z.number().min(0).max(4).optional(), // top against bottom, for a cylinder
  text: z.string().max(120).optional(), // written on the front of a box; \n starts a line
  ink: hex.optional(),
  points: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).min(3).max(40).optional(),
  screen: z.enum(screenKinds).optional(), // a moving picture on the front of a box
  grows: z.boolean().optional(), // gets longer, downward, the longer someone knits it
});
// Library entries store every setting. Scene objects keep what they were given,
// because their saved text also decides whether narration is still current.
export const partSchema = scenePart.extend({
  finish: z.enum(finishes).default('matte'),
  round: z.number().min(0).max(0.5).default(0.08),
  taper: z.number().min(0).max(4).default(1),
  ink: hex.default('#2b2730'),
});
export type Part = z.infer<typeof partSchema>;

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
  // Named places on the model. A held object is placed by its `grip`. A worn one
  // is placed by its `neck`, `head` or `eyes`, the point that meets the wearer's own.
  attach: z.partialRecord(z.enum(attachNames), point).default({}),
  actions: z.array(z.enum(['hold', 'sit', 'place-on', 'open', 'wear', 'read', 'drink', 'rock'])).max(8).default([]),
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
      z.strictObject({ type: z.literal('parts'), parts: z.array(partSchema).min(1).max(40) }),
      gltf,
    ]),
  })
  .refine(ownFile, ownFileRule);
export const itemSchema = z.discriminatedUnion('kind', [characterItem, propItem]);
export type LibraryItem = z.infer<typeof itemSchema>;
export type CharacterItem = z.infer<typeof characterItem>;
export type PropItem = z.infer<typeof propItem>;
