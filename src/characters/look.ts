import { z } from 'zod';
import { hex, partSchema } from '../library/parts.ts';
export { hex };

// Everything that makes a built character look like themselves. It is plain,
// validated data, so the library, the AI and the user can all describe one.
export const hairStyles = [
  'bald', 'buzz', 'fringe', 'short', 'messy', 'spiky', 'swept', 'curly', 'ringlets', 'bob', 'long', 'ponytail', 'pigtails', 'bun',
] as const;
export const headwearKinds = ['dino', 'cap', 'beanie', 'police', 'headphones', 'bow', 'headband', 'sunhat', 'hardhat'] as const;
export const topStyles = ['tee', 'shirt', 'sweater', 'hoodie', 'blazer', 'jacket', 'vest', 'sundress'] as const;
export const patterns = ['plain', 'plaid', 'stripes', 'dots', 'stars', 'knit', 'denim', 'crinkle'] as const;
export const prints = ['none', 'star', 'heart', 'bolt', 'flower', 'planet', 'smile', 'band', 'text'] as const;
export const bottomStyles = ['trousers', 'shorts', 'skirt', 'overalls'] as const;
export const shoeStyles = ['sneakers', 'boots', 'formal', 'slippers'] as const;
export const accessoryKinds = ['apron', 'backpack', 'badge', 'belt', 'earrings', 'necklace', 'radio', 'scarf', 'watch', 'coat', 'hivis', 'patches', 'shawl', 'stethoscope', 'pendant', 'drops', 'bracelet'] as const;

// Names a scene can use for a face. The first three are what scenes accept today.
export const faceExpressions = [
  'neutral', 'surprised', 'eyes-closed', 'happy', 'sad', 'angry', 'scared', 'smug', 'embarrassed', 'love',
] as const;
export type FaceExpression = (typeof faceExpressions)[number];

export const lookSchema = z.strictObject({
  skin: hex,
  // Overall height; 1 is a teenager. Scenes multiply it into the character's scale.
  height: z.number().min(0.55).max(1.3).default(1),
  // Head size against the body. Children have larger heads.
  head: z.number().min(0.9).max(1.35).default(1),
  body: z.enum(['block', 'waist', 'round']).default('block'),
  face: z
    .strictObject({
      eyes: z.enum(['oval', 'round', 'small']).default('oval'),
      iris: hex.optional(),
      lashes: z.boolean().default(false),
      brows: z.enum(['thin', 'normal', 'thick']).default('normal'),
      browColor: hex.optional(),
      blush: z.boolean().default(false),
      freckles: z.boolean().default(false),
      wrinkles: z.boolean().default(false),
      lips: hex.optional(),
      beard: z.enum(['none', 'stubble', 'mustache', 'full']).default('none'),
      beardColor: hex.optional(),
    })
    .prefault({}),
  glasses: z
    .strictObject({ style: z.enum(['round', 'square', 'cat', 'sun']), color: hex.default('#25222b') })
    .optional(),
  hair: z.strictObject({
    style: z.enum(hairStyles),
    color: hex.default('#1d1a21'),
    // Color at the scalp. Only ringlets show it; without it they darken by themselves.
    roots: hex.optional(),
    // A second color for one front lock.
    streak: hex.optional(),
    length: z.number().min(0.6).max(1.4).default(1),
    volume: z.number().min(0.6).max(1.5).default(1),
    tie: hex.default('#c8324a'),
  }),
  headwear: z
    .strictObject({ kind: z.enum(headwearKinds), color: hex.default('#3b4a66'), trim: hex.default('#f0ead8') })
    .optional(),
  top: z.strictObject({
    style: z.enum(topStyles),
    color: hex,
    trim: hex.optional(), // collar, cuffs and hem
    inner: hex.default('#ece8df'), // shirt under an open top
    sleeves: z.enum(['none', 'short', 'long']).default('short'),
    pattern: z.enum(patterns).default('plain'),
    accent: hex.default('#ece8df'), // second color of the pattern, print and pockets
    print: z.enum(prints).default('none'),
    text: z.string().max(8).default(''),
    neck: z.enum(['none', 'tie', 'bow']).default('none'),
    neckColor: hex.default('#b3263a'),
  }),
  bottoms: z.strictObject({
    style: z.enum(bottomStyles),
    ruffles: z.boolean().optional(),
    color: hex,
    pattern: z.enum(patterns).default('plain'),
    accent: hex.default('#ece8df'),
  }),
  shoes: z
    .strictObject({
      style: z.enum(shoeStyles).default('sneakers'),
      color: hex.default('#26262f'),
      sole: hex.default('#ece6d6'),
      accent: hex.default('#ece6d6'),
      socks: hex.optional(),
    })
    .prefault({}),
  accessories: z
    .array(z.strictObject({ kind: z.enum(accessoryKinds), color: hex.default('#5a4637'), trim: hex.default('#e0b54a') }))
    .max(6)
    .default([]),
  // Anything the lists above lack: a crown, a robot's ears, wings, a tail. Shapes that move
  // with the head or the torso. The head's origin is its middle and the torso's the waist.
  extras: z.array(partSchema.extend({ on: z.enum(['head', 'torso']) })).max(24).optional(),
});
export type Look = z.infer<typeof lookSchema>;
export type LookInput = z.input<typeof lookSchema>;
