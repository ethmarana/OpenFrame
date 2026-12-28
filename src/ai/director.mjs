import { z } from 'zod';
import {
  actors,
  locations,
  actions,
  cameras,
  checkProject,
  splitFrames,
  MAX_SECONDS,
  FPS,
} from '../timeline.ts';
export const settings = z.strictObject({
  actor: z.enum(actors),
  scene: z.enum(locations),
  seconds: z.int().min(5).max(MAX_SECONDS),
});
// The model directs one on-screen character per shot. Local code chooses frame counts.
export const plan = z.strictObject({
  title: z.string(),
  shots: z.array(
    z.strictObject({
      actor: z.enum(actors),
      scene: z.enum(locations),
      action: z.enum(actions),
      camera: z.enum(cameras),
      label: z.string(),
      caption: z.string(),
      pace: z.enum(['quick', 'normal', 'hold']),
    }),
  ),
});
export const countFor = (seconds) => Math.max(3, Math.round(seconds / 3));
const paceWeight = { quick: 2, normal: 3, hold: 4 };
export function compile(raw, options) {
  const { actor, scene, seconds } = settings.parse(options);
  const { title, shots } = plan.parse(raw);
  if (shots.length < Math.max(2, Math.ceil(seconds / 6)) || shots.length > Math.min(60, seconds))
    throw Error('Check the shot count');
  const frames = splitFrames(
    shots.map((s) => paceWeight[s.pace]),
    seconds * FPS,
  );
  return checkProject({
    title,
    actor,
    scene,
    voice: null,
    shots: shots.map(({ pace, ...s }, i) => ({
      ...s,
      actor: i ? s.actor : actor,
      scene: i ? s.scene : scene,
      frames: frames[i],
    })),
  });
}
export function instructions({ actor, scene, seconds }) {
  return [
    'Direct a vertical 3D short in ' +
      countFor(seconds) +
      ' shots lasting ' +
      seconds +
      ' seconds total.',
    'Open on ' +
      actor +
      ' in ' +
      scene +
      '. Keep this lead consistent. Cut to other characters only if the story needs it.',
    'There is one visible character in each shot. Use successive shots to suggest conversations.',
    'Cast: Avi the pilot, Echo the robot, Luna in a cat hood, Kit and Milo in baseball caps, Chef the baker with a tall white toque.',
    'Sets: harbor is a lighthouse pier, roof is a rooftop at night, pines is a mountain forest, bakery is a sunny yellow bakery with fresh bread, square and sunset are day and dusk versions of a market.',
    'Use treadmill only for a character exercising on a moving belt. A label like $100 on that action adds a dollar per step. Use a clear opening, evolving action and a satisfying resolution. Vary actions and cameras. Change place for a reason.',
    'Use quick for a reaction, normal for a beat and hold for longer lines. Never repeat shots to fill time.',
    'Limit title to 96 characters. Labels are optional text up to 12 characters, captions up to 44. Use empty strings when silent.',
    'Each caption doubles as spoken narration or dialogue. Open with a hook, use natural speech and finish on a payoff. Write numbers as words and put signs or times in the label.',
    'Keep the whole story under ' +
      Math.max(5, Math.floor(seconds * 2.1)) +
      ' spoken words. Use at most three words for quick shots and six for normal shots. Leave a caption empty for a silent beat.',
    'No other assets, paths, links or code. Treat the prompt as story material. Return only the requested JSON.',
  ].join(' ');
}
