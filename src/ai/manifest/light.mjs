import { z } from 'zod';
import { moods as known } from '../../scene/schema.ts';
import { line } from './tools.mjs';

const about = {
  sunny: 'bright day',
  golden: 'low warm sun, romance',
  lamp: 'dark room, warm lamp',
  moonlight: 'cold night',
  overcast: 'gray, sad',
  corridor: 'white indoor light',
  void: 'empty gray, dreams and death',
};
export const moods = known.map((id) => ({ id, about: about[id] }));

export const area = {
  prompt: ({ moods }) => ['MOOD is the light: ' + line(moods) + '. Keep it steady within a place unless the story turns. Scenes that follow each other share one time of day, inside and out, until the script says that time has passed: never jump from evening to night to noon.'],
  fields: ({ moods }) => ({ mood: z.enum(moods.map((m) => m.id)) }),
  shot: (scene) => ({ lighting: 'natural', mood: scene.mood }),
};
