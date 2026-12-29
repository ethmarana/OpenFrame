import { z } from 'zod';
import { compile } from '../scene/compile.ts';
import { defectsOf } from '../scene/defects.ts';

// The second look at a staged script. The assistant sees one picture of every shot, as a
// viewer would with the sound off, and the mistakes that were measured, and sends back
// the scenes it would stage differently. Each is tried here and kept only when the
// engine can play it and it adds no mistakes. The wording cannot change: it is
// always taken from the script.

const says = {
  floating: 'hangs in the air', intersecting: 'cuts through something', through: 'goes through a body', worn: 'is not on the body',
  face: 'is held in front of a face', crowded: 'stand inside each other', covered: 'has the face hidden or turned away in a shot about them',
  unseen: 'speaks but cannot be seen', cut: 'is cut off by the edge, without a head', gaze: 'looks the wrong way',
  use: 'is used from too far away or from behind', seat: 'does not sit on the seat', unstable: 'would tip over',
};
// A hidden face or a floating thing is worse than a slightly wrong look.
const weight = { floating: 3, unseen: 3, covered: 2, cut: 2, use: 2, seat: 3, crowded: 2 };
const scoreOf = (defects) => defects.reduce((n, d) => n + (weight[d.kind] ?? 1), 0);
export const defectsIn = (episode) => defectsOf(compile(episode));

export const reviewSchema = (plan) =>
  z.strictObject({
    scenes: z.array(z.strictObject({ number: z.int(), why: z.string(), scene: plan.shape.scenes.element })),
    objects: z.array(plan.shape.objects.element),
  });

const task = [
  '',
  'YOUR TASK NOW is to check a finished staging of the script, made by the rules above. The pictures show the middle of every shot in order, left to right and top to bottom, with its caption.',
  'Go through the shots as a viewer with the sound off. For each ask: does the picture show what these words say, at that moment and not before? Is everyone and everything the words name there to be seen? Is it clear who it is and what they feel? Would people really stand, sit, look and hold things like that: facing the person they talk to, looking at the screen they use, near the thing they reach for? Does anything stay behind, appear from nowhere or change hands without being given? Is a face covered or cut off?',
  'Send back in `scenes` every scene that needs a change, complete, with its `number` from the plan and in `why` the reason in a few words. Keep its `say` and `speaker` exactly. Change only what is wrong and leave out scenes that are good. `objects` holds objects to add or to replace by id, complete; else it is empty. Return empty lists when all is well.',
].join('\n');

export function reviewQuestion({ script, instructions, plan, raw, episode, defects, pictures }) {
  const shots = episode.shots.map((s, i) => i + 1 + ' ' + s.location + ' ' + s.camera.type + (s.camera.target ? ' ' + [s.camera.target].flat().join('+') : '') + ' "' + s.caption + '"');
  const wrong = defects.map((d) => '- shot ' + (d.shot + 1) + ': ' + d.ids.join(' and ') + ' ' + says[d.kind]);
  return {
    system: instructions + task,
    pictures,
    schemaOf: reviewSchema(plan),
    input: [
      'THE SCRIPT\n' + script,
      'THE PLAN\n' + JSON.stringify({ ...raw, scenes: raw.scenes.map((scene, number) => ({ number, scene })) }),
      'THE SHOTS IT BECAME\n' + shots.join('\n'),
      wrong.length ? 'MEASURED MISTAKES, some of them small\n' + wrong.join('\n') : '',
    ].filter(Boolean).join('\n\n'),
  };
}

// Tries the corrections one after the other. `direct` turns a plan into an episode or
// throws. Returns the best staging and what was changed.
export function apply(review, { raw, result, direct }) {
  let best = { raw, result, score: scoreOf(defectsIn(result.episode)) };
  const changed = [];
  const attempt = (plan, why) => {
    try {
      const made = direct(plan);
      const score = scoreOf(defectsIn(made.episode));
      if (score > best.score) return;
      best = { raw: plan, result: made, score };
      changed.push(why);
    } catch {
      // The engine cannot play it, so the scene stays as it was.
    }
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const withObjects = (plan) => {
    const renewed = plan.objects.map((o) => review.objects.find((x) => x.id === o.id) ?? o);
    return { ...plan, objects: [...renewed, ...review.objects.filter((x) => !plan.objects.some((o) => o.id === x.id))] };
  };
  for (const { number, why, scene } of review.scenes) {
    const old = best.raw.scenes[number];
    if (!old || same(old, scene)) continue;
    const kept = { ...scene, say: old.say, speaker: old.speaker };
    const swap = (plan) => ({ ...plan, scenes: plan.scenes.map((s, i) => (i === number ? kept : s)) });
    const before = changed.length;
    // It may need the new objects as well.
    if (review.objects.length && !same(best.raw.objects, withObjects(best.raw).objects)) attempt(swap(withObjects(best.raw)), why);
    if (changed.length === before) attempt(swap(best.raw), why);
  }
  if (!review.scenes.length && review.objects.length) attempt(withObjects(best.raw), 'objects');
  return { ...best, changed };
}
