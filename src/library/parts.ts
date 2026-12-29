import { z } from 'zod';

// The colored shapes that library props, scene objects and costumes are made of.
export const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a color like #43a83c');
const coord = z.number().min(-20).max(20);
export const point = z.tuple([coord, coord, coord]);
const length = z.number().min(0.001).max(20);
export const size = z.tuple([length, length, length]);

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
  group: z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/).optional(), // parts that move together, such as a lid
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
