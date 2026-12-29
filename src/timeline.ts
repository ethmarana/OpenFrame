import { z } from 'zod';
import { actionNames } from './animation/library.ts';
import type { SceneProject } from './scene/schema.ts';

// One vocabulary for the director, editor, preview and exporter.
export const FPS = 30;
export const MAX_SECONDS = 120;
export const MAX_FRAMES = MAX_SECONDS * FPS;
export const MAX_SHOTS = 150;
export const MIN_SHOT = 15;
export const MIN_CUT = 6; // shortest shot inside a running sentence
export const actors = ['avi', 'echo', 'luna', 'kit', 'milo', 'chef', 'dino'] as const;
export const locations = ['harbor', 'pines', 'roof', 'square', 'sunset', 'bakery', 'street', 'shops', 'park', 'park_bench', 'school_front', 'town_above', 'school_corridor', 'school_lockers', 'classroom', 'classroom_board', 'kitchen', 'living_room', 'stairs', 'bedroom', 'cafe', 'street_windows', 'gas_station', 'gas_station_shop', 'building_site', 'iron_row', 'laurel_drive', 'manor_dining', 'principal_office', 'school_cafeteria', 'sunspire_market', 'coin_laundry', 'harbor_platform', 'nova_arcade'] as const;
export const moods = ['sunny', 'golden', 'lamp', 'moonlight', 'overcast', 'corridor', 'void'] as const;
export const actions = actionNames; // see src/animation/library.ts
export const cameras = ['wide', 'push', 'close', 'orbit', 'pull'] as const;
export const colors = ['original', 'mango', 'ocean', 'berry', 'fern'] as const;
export const placeNames = {
  square: 'Market · day',
  sunset: 'Market · dusk',
  roof: 'Night skyline',
  harbor: 'Lighthouse pier',
  pines: 'Pine valley',
  bakery: 'Corner bakery',
  street: 'Town street',
  shops: 'Shopping street',
  park: 'Maple Park',
  park_bench: 'Park bench',
  school_front: 'School entrance',
  town_above: 'Town from above',
  school_corridor: 'School corridor',
  school_lockers: 'School lockers',
  classroom: 'Classroom',
  classroom_board: 'Classroom board',
  kitchen: 'Family kitchen',
  living_room: 'Living room',
  stairs: 'House stairs',
  bedroom: 'Bedroom',
  cafe: 'Corner cafe',
  street_windows: 'Street, people at windows',
  gas_station: 'Gas station',
  gas_station_shop: 'Gas station shop',
  building_site: 'Building site',
  iron_row: 'Run-down street',
  laurel_drive: 'Mansion drive',
  manor_dining: 'Mansion dining hall',
  principal_office: 'Principal office',
  school_cafeteria: 'School cafeteria',
  sunspire_market: 'Castle market',
  coin_laundry: 'Laundromat',
  harbor_platform: 'Train platform',
  nova_arcade: 'Arcade',
};

export const effects = ['auto', 'none', 'pop', 'ding', 'boing', 'thump', 'whoosh'] as const;
export const audioSchema = z.strictObject({
  narrator: z.enum(['off', 'af_heart', 'am_michael']).default('off'),
  speed: z.number().min(0.85).max(1.4).default(1.1),
  captions: z.enum(['classic', 'phrase', 'word', 'bubble', 'off']).default('phrase'),
  effects: z.boolean().default(false),
  voiceLevel: z.number().min(0).max(1).default(1),
  fxLevel: z.number().min(0).max(1).default(0.65),
});
export const defaultAudio = audioSchema.parse({});
export const shotSchema = z.strictObject({
  frames: z.int().positive().max(18000),
  action: z.enum(actions),
  camera: z.enum(cameras),
  label: z.string().max(12),
  caption: z.string().max(44),
  effect: z.enum(effects).optional(),
  cueWord: z.int().min(0).max(43).optional(),
  // Old files inherit the project defaults.
  actor: z.enum(actors).optional(),
  scene: z.enum(locations).optional(),
  color: z.enum(colors).optional(),
});
export const episodeSchema = z.strictObject({
  title: z.string().trim().min(1).max(96),
  scene: z.enum(locations),
  actor: z.enum(actors),
  characterStyle: z.enum(['town', 'classic']).optional(),
  audio: audioSchema.optional(),
  voice: z
    .string()
    .regex(/^audio\/[a-zA-Z0-9_-]+\.(wav|mp3|m4a)$/)
    .nullable(),
  shots: z.array(shotSchema).min(1).max(MAX_SHOTS),
});
export type Episode = z.infer<typeof episodeSchema>;
export type Shot = z.infer<typeof shotSchema>;
export const duration = (e: { shots: { frames: number }[] }) => e.shots.reduce((n, s) => n + s.frames, 0);

// The player and Node share these invalidation rules. Camera, wardrobe, title and
// caption appearance can change without resynthesizing audio.
export function audioKey(ep: Episode | SceneProject) {
  const a = ep.audio ?? defaultAudio;
  if ('version' in ep)
    return JSON.stringify([
      { ...a, captions: null },
      ep.cast.map((c) => [c.id, c.model]), // height sets the pace of footsteps
      ep.library,
      ep.objects,
      ep.shots.map(({ camera, lighting, mood, keywords, graphics, captionStyle, ...s }) => s),
    ]);
  return JSON.stringify([
    a.narrator,
    a.speed,
    a.effects,
    a.voiceLevel,
    a.fxLevel,
    ep.shots.map((s) => [
      s.frames,
      s.caption,
      s.action,
      s.action === 'treadmill' ? s.label : undefined,
      s.scene ?? ep.scene,
      s.effect ?? 'auto',
      s.cueWord,
    ]),
  ]);
}

// A saved desktop project contains only the renderable data.
export function checkProject(data: unknown): Episode {
  const ep = episodeSchema.parse(data);
  if (ep.voice !== null || ep.shots.some((s) => s.frames < MIN_SHOT) || duration(ep) > MAX_FRAMES)
    throw Error(
      'Use local narration or no voice, with shots of at least half a second and at most 2 minutes total.',
    );
  return ep;
}

// Guarantee a minimum for each shot. Redistribute the remaining frames in
// proportion to the requested weights, breaking rounding ties by shot order.
export function splitFrames(weights: number[], total: number): number[] {
  if (
    !Number.isInteger(total) ||
    total > MAX_FRAMES ||
    !weights.length ||
    weights.length > MAX_SHOTS ||
    total < weights.length * MIN_SHOT ||
    weights.some((w) => !Number.isFinite(w) || w <= 0 || w > 18000)
  )
    throw Error('Invalid timing');
  const a = weights.map(() => 0);
  let ids = weights.map((_, i) => i),
    left = total;
  while (ids.length) {
    const sum = ids.reduce((v, i) => v + weights[i], 0);
    const short = ids.filter((i) => left * weights[i] < MIN_SHOT * sum);
    if (short.length) {
      for (const i of short) {
        a[i] = MIN_SHOT;
        left -= MIN_SHOT;
      }
      ids = ids.filter((i) => !short.includes(i));
      continue;
    }
    const parts = ids
      .map((i) => {
        const exact = (left * weights[i]) / sum;
        a[i] = Math.floor(exact);
        return { i, rem: exact - a[i] };
      })
      .sort((x, y) => y.rem - x.rem || x.i - y.i);
    const extra = total - a.reduce((x, y) => x + y, 0);
    for (let j = 0; j < extra; j++) a[parts[j].i]++;
    break;
  }
  return a;
}
export function retime(ep: Episode, total: number): Episode {
  const frames = splitFrames(
    ep.shots.map((s) => s.frames),
    total,
  );
  return { ...ep, shots: ep.shots.map((s, i) => ({ ...s, frames: frames[i] })) };
}
export function locate<S extends { frames: number }>(shots: S[], frame: number) {
  if (!Number.isInteger(frame) || frame < 0) throw new RangeError('Bad frame');
  let start = 0;
  for (const [index, shot] of shots.entries()) {
    const end = start + shot.frames;
    if (frame < end) {
      const local = frame - start;
      const u = local / Math.max(1, shot.frames - 1);
      return { shot, index, start, local, u };
    }
    start = end;
  }
  throw new RangeError('Frame past end of episode');
}
export type Beat = ReturnType<typeof locate<Shot>>;
export const smooth = (u: number) => u * u * (3 - 2 * u);
