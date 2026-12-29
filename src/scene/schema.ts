import { z } from 'zod';
import { paces } from '../animation/gaits.ts';
import { faceExpressions } from '../characters/look.ts';
import { moveId, moveSchema } from '../animation/moves.ts';
import { itemId, itemSchema, scenePart, screenKinds } from '../library/schema.ts';
import { ownPlaceSchema } from '../places/project.ts';
import {
  actions,
  audioSchema,
  cameras,
  colors,
  effects,
  locations,
  MAX_SHOTS,
  moods,
  shotSchema,
  episodeSchema,
} from '../timeline.ts';

// Version 2 project format. Shots keep `frames` and `caption`, so narration
// fitting and length limits work on both formats. Event times are seconds from
// the start of their shot. Every field here is honored by the renderer.
export const SCENE_VERSION = 2;
export const MAX_CAPTION = 240;
const id = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,31}$/)
  .refine((s) => s !== 'camera', 'camera is reserved');
const coord = z.number().min(-50).max(50);
const point = z.tuple([coord, coord, coord]);
const seconds = z.number().min(0.05).max(120);
const scale = z.number().min(0.2).max(6);
const place = z.union([point, id]);
// A built-in location or the id of one of the project's own places. The type
// lists the built-in ones, which are the only ones code should name.
const location = id as unknown as z.ZodType<(typeof locations)[number], string>;

export const anchorSchema = z.union([
  z.number().min(0).max(600),
  // A spoken word of this shot, by position or text. Estimated until narration is timed.
  z.strictObject({
    word: z.union([z.int().min(0).max(119), z.string().min(1).max(44)]),
    offset: z.number().min(-10).max(10).optional(),
  }),
  // Completion of another event in the same shot.
  z.strictObject({ after: id, offset: z.number().min(0).max(60).optional() }),
  z.strictObject({ fromEnd: z.number().min(0).max(600) }),
]);

const when = { id: id.optional(), at: anchorSchema.default(0) };
export const expressions = faceExpressions;
export const eventSchema = z.discriminatedUnion('do', [
  // Gesture. Holds until the next gesture unless `seconds` is given.
  // `target` is who or what it is aimed at: a point, an object or a character. Sitting and
  // lying go to that seat or bed, and a point's height is the height of the seat. Hugs,
  // handshakes and high-fives need a character, who joins in.
  z.strictObject({
    ...when,
    do: z.literal('act'),
    who: id,
    action: z.enum(actions),
    target: place.optional(),
    seconds: seconds.optional(),
  }),
  // Walk to a point, or stop `gap` short of a character or object.
  z.strictObject({
    ...when,
    do: z.literal('move'),
    who: id,
    to: place,
    gap: z.number().min(0).max(10).optional(),
    pace: z.enum(paces).optional(),
    seconds: seconds.optional(),
  }),
  z.strictObject({ ...when, do: z.literal('face'), who: id, to: z.union([place, z.literal('camera')]) }),
  z.strictObject({ ...when, do: z.literal('take'), who: id, object: id }),
  z.strictObject({ ...when, do: z.literal('give'), who: id, object: id, to: id }),
  z.strictObject({ ...when, do: z.literal('put'), who: id, object: id, to: point.optional() }),
  // Put something on: a chain, a hat, glasses. Taking it off is a `take` or a `put`.
  z.strictObject({ ...when, do: z.literal('wear'), who: id, object: id }),
  // Lasting changes to a character or object. Only scale animates.
  z.strictObject({
    ...when,
    do: z.literal('set'),
    target: id,
    scale: scale.optional(),
    expression: z.enum(expressions).optional(),
    visible: z.boolean().optional(),
    seconds: seconds.optional(),
  }),
  // Moves of the project's own list, written for it: a body's, and a thing's. One that
  // holds or loops goes on until another begins, or for `seconds`.
  z.strictObject({ ...when, do: z.literal('perform'), who: id, move: moveId, target: place.optional(), seconds: seconds.optional() }),
  z.strictObject({ ...when, do: z.literal('play'), object: id, move: moveId, seconds: seconds.optional() }),
  z.strictObject({
    ...when,
    do: z.literal('sound'),
    sound: z.enum(effects).exclude(['auto', 'none']),
    gain: z.number().min(0).max(1).optional(),
  }),
  z.strictObject({ ...when, do: z.literal('effect'), effect: z.enum(['flash', 'shake', 'kick', 'snap']), seconds: seconds.optional() }),
]);

export const objectSchema = z
  .strictObject({
    id,
    // Built from primitives. The origin is the center of the base.
    parts: z.array(scenePart).min(1).max(40).optional(),
    // Or a prop from the library, by id. `text` replaces the writing on it.
    prop: itemId.optional(),
    text: z.string().max(120).optional(),
    // What its screen shows, for a prop that has one. The words come from `text`, in
    // parts divided by |. In a class each part is someone's cast id or a name, with
    // "(muted)" after it if their microphone is off.
    screen: z.enum(screenKinds).optional(),
    // Starts in someone's hand, or at a point in a location (default: the first shot's).
    holder: id.optional(),
    wornBy: id.optional(), // or on someone's neck, head or eyes, wherever its model fits
    at: point.optional(),
    location: location.optional(),
    facing: z.number().min(-360).max(360).optional(), // degrees; 0 looks at the camera
  })
  .refine((o) => (o.parts === undefined) !== (o.prop === undefined), 'Give an object either parts or prop')
  .refine((o) => o.text === undefined || o.prop !== undefined, 'Only a prop from the library can take text')
  .refine((o) => o.screen === undefined || o.prop !== undefined, 'Only a prop from the library can show a screen')
  .refine((o) => [o.holder, o.wornBy, o.at].filter((v) => v !== undefined).length === 1, 'Give an object either holder, wornBy or at');

// Contract fields for the packages in DEVELOPMENT.md. The renderer accepts all of
// them; the AI is offered one only once its manifest file lists it.
export { moods };
export const tones = ['quote', 'romance', 'danger', 'time', 'object'] as const;
export const sceneCameras = [
  ...cameras,
  'insert', // close on an object, or on the hands holding it
  'over-shoulder', // from behind the first target toward the second
  'first-person', // through the first target's eyes
  'low',
  'high',
  'reaction', // tighter than close, on the face
  'fly', // travels down the street or through the place
  'pan', // rests on the first target until the words end, then turns slowly to the last
  'fisheye', // through a curved lens: pushes in on the targets, or looks down on the whole place
  'black', // nothing at all: a hard cut to black
  'glide', // travels from the first target to the last in one move, in place of a cut
] as const;
export const graphicSchema = z.strictObject({
  kind: z.enum(['counter', 'comment', 'sound-word', 'rewind', 'end-card', 'sticker']),
  on: id.optional(), // the character a sticker sits beside
  text: z.string().max(60),
  detail: z.string().max(80).default(''),
  at: anchorSchema.default(0),
});
export const lightings = ['natural', 'warm', 'cool', 'dim'] as const;
export const sceneShotSchema = z.strictObject({
  location,
  frames: shotSchema.shape.frames,
  // The length follows the narration and actions instead of being fixed.
  auto: z.boolean().optional(),
  caption: z.string().max(MAX_CAPTION).default(''),
  // The voice runs on from the previous shot without a pause, as one sentence
  // cut across several shots. Every shot inside a sentence needs at least one word:
  // an empty caption ends it.
  continues: z.boolean().optional(),
  speaker: id.optional(), // whose mouth moves; omit for an off-screen narrator
  captionStyle: audioSchema.shape.captions.unwrap().optional(),
  label: shotSchema.shape.label.default(''),
  labelStyle: z.enum(['plain', 'reveal', 'counter']).default('plain'),
  labelAt: anchorSchema.optional(),
  // Who is on stage. Omitted placement carries over from the last visit to this location.
  characters: z
    .array(
      z.strictObject({
        id,
        at: place.optional(), // a point, or a named spot of the location such as bench_left
        facing: z.number().min(-360).max(360).optional(), // degrees; 0 looks at the camera
        color: z.enum(colors).optional(),
      }),
    )
    .max(12)
    .default([]),
  camera: z
    .strictObject({ type: z.enum(sceneCameras), target: z.union([id, z.array(id).min(1).max(12)]).optional() })
    .default({ type: 'wide' }),
  enter: z.literal('whip').optional(), // the picture swings in from the shot before
  lighting: z.enum(lightings).default('natural'),
  mood: z.enum(moods).optional(), // full light setup; replaces `lighting` when set
  keywords: z.array(z.strictObject({ word: z.string().min(1).max(44), tone: z.enum(tones) })).max(12).optional(),
  graphics: z.array(graphicSchema).max(6).optional(),
  events: z.array(eventSchema).max(64).default([]),
});

export const sceneSchema = z.strictObject({
  version: z.literal(SCENE_VERSION),
  title: episodeSchema.shape.title,
  characterStyle: episodeSchema.shape.characterStyle,
  audio: episodeSchema.shape.audio,
  voice: episodeSchema.shape.voice.default(null),
  cast: z
    .array(z.strictObject({ id, model: itemId, color: z.enum(colors).optional() }))
    .max(24),
  // Library entries the project carries with it. They win over built-in ones.
  library: z.array(itemSchema).max(60).optional(),
  // Animation written for it, in the language of src/animation/code.ts.
  moves: z.array(moveSchema).max(60).optional(),
  // Places made for this project, named by `location` like the built-in ones.
  places: z.array(ownPlaceSchema).max(12).optional(),
  objects: z.array(objectSchema).max(64).default([]),
  shots: z.array(sceneShotSchema).min(1).max(MAX_SHOTS),
});
export type SceneProject = z.infer<typeof sceneSchema>;
export type SceneShot = z.infer<typeof sceneShotSchema>;
export type SceneEvent = z.infer<typeof eventSchema>;
export type SceneObject = z.infer<typeof objectSchema>;
export type Anchor = z.infer<typeof anchorSchema>;
export type Mood = (typeof moods)[number];
export type Tone = (typeof tones)[number];
export type SceneCamera = (typeof sceneCameras)[number];
export type Expression = (typeof expressions)[number];
