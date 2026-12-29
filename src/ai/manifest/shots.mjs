import { z } from 'zod';
import { FPS, MIN_CUT } from '../../timeline.ts';
import { sceneCameras } from '../../scene/schema.ts';
import { secondsOf } from '../script.mjs';
import { indexOf, line, plain } from './tools.mjs';
export { secondsOf };

const about = {
  wide: 'whole bodies and the place',
  push: 'waist up, moving in',
  close: 'head and shoulders',
  orbit: 'circling',
  pull: 'moving back to reveal',
  insert: 'tight on an object, or on the hands of a character',
  'over-shoulder': 'from behind the first in focus to the second',
  'first-person': 'through the eyes of the first, at the second',
  low: 'from the ground, for power or a giant',
  high: 'from above, small or lonely',
  reaction: 'tightest, on one face',
  fly: 'flies along a street past the houses; no focus; for "camera flies through"',
  pan: 'holds on the first in focus while they speak, then turns slowly to the second, a character or object; for "slowly pans"',
  fisheye: 'a curved fisheye lens: with focus it rushes up to a face or object, funny or intense; with no focus it looks down on the whole town or room, bent like a globe',
  black: 'pure black, no captions; for "cut to black"',
};
// Some are offered only by a preset.
export const cameras = sceneCameras.filter((id) => about[id]).map((id) => ({ id, about: about[id] }));

export const area = {
  prompt: ({ cameras }) => [
    'SHOTS: cut about once a second. Give each scene a shot for every three to five spoken words. `on` is the spoken word the cut lands on, copied from the script; it is "" for the first shot of a scene. Cut to what the words name: an insert the moment an object is mentioned or changes hands, a reaction on a surprise, the listener as well as the speaker. Never use the same camera and focus twice in a row, and come back to a wide shot whenever the place changes. Show nods, head shakes and glances close up, and someone lying down from high. fly, pan and black last a whole shot: give them no cuts inside. Follow every camera direction in the script. A "cut to black" is a last scene with empty `say` and one black shot. Use fisheye whenever the script asks for it, and otherwise at most twice in a video, for its funniest or most intense moment. Cameras find the front of a face by themselves.',
    'CAMERAS: ' + line(cameras) + '. `focus` lists ids of characters or objects, main one first; [] frames everyone.',
  ],
  fields: ({ cameras }) => ({
    shots: z.array(z.strictObject({ on: z.string(), camera: z.enum(cameras.map((c) => c.id)), focus: z.array(z.string()) })),
  }),
};

// ---- Rhythm: where the cuts of one scene fall ----

const list = (s) => new Set(s.split(' '));
// A shot must not end on one of these: the caption would hang.
const small = list(
  'a an the to of my your his her its our their this that these those and or but so if as at by in on into onto from for with i',
);
// Better not, when there is a choice.
const weak = list(
  'was were is are be been am he she it we they you who what when then than not no very just has had have did do does will would could can said because while one',
);
const PAUSE = /[.,!?;:…—]["”')\]]*$/;
const STOP = /[.!?…]["”')\]]*$/;
export const hangs = (word) => small.has(plain(word)) && !PAUSE.test(word);
const limp = (word) => weak.has(plain(word)) && !PAUSE.test(word);
const SHORT = 0.58, // the least that reads as a shot
  LONG = 1.45, // more than this gets another cut
  READ = 1.9, // time to read a graphic
  MOST = 40; // planned shots considered in one scene
// Neither may one word of the next sentence hang on: "Careful. It" / "makes".
export const clean = (words, at) =>
  at > 0 &&
  at < words.length &&
  !hangs(words[at - 1]) &&
  !(at > 1 && STOP.test(words[at - 2]) && !PAUSE.test(words[at - 1]));
const length = (words, a, b) => secondsOf(words.slice(a, b));

// Put each planned shot on its word. Cuts that would hang or flash by move a word
// or two, or go, whichever changes the plan least. Weighs every combination, so
// one awkward cut does not push all the later ones off their words.
const asked = ['fisheye', 'fly', 'pan', 'black', 'first-person'];
export function placeCuts(words, given) {
  const n = words.length;
  // No scene needs more shots than words, whatever the plan says.
  const planned = given.slice(0, Math.min(MOST, Math.max(1, n)));
  const spoken = [0];
  for (const w of words) spoken.push(spoken.at(-1) + secondsOf([w]));
  const flash = (a, b) => 14 * Math.max(0, SHORT - (spoken[b] - spoken[a]));
  // Where each shot may start, and how far that is from what was asked.
  const wanted = planned.map((shot) => {
    const all = [];
    for (let at = indexOf(words, shot.on); at >= 0; at = indexOf(words, shot.on, at + 1)) all.push(at);
    const places = [];
    for (let to = 1; to < n; to++) {
      if (!clean(words, to)) continue;
      // A shot whose word is not spoken may land anywhere.
      const off = all.length ? Math.min(...all.map((w) => (to <= w ? 0.35 : 2.2) * Math.abs(w - to))) : 0.5;
      if (off <= 2.5) places.push({ to, off: off + (limp(words[to - 1]) ? 0.4 : 0) });
    }
    return places;
  });
  // The price of leaving out some shots. An insert shows what the words name, and the
  // rare cameras are only there because the script or the moment calls for them.
  const worth = (s) => (s.camera === 'insert' ? 3.2 : asked.includes(s.camera) ? 12 : 1.8);
  const skip = (a, b) => planned.slice(a, b).reduce((n, s) => n + worth(s), 0);
  // plans[i] holds, per position, the cheapest way to have shot i start there.
  const plans = planned.map(() => new Map());
  plans[0].set(0, { cost: 0 });
  let best = { cost: Infinity };
  for (let i = 0; i < planned.length; i++) {
    for (const [at, here] of plans[i]) {
      const total = here.cost + flash(at, n) + skip(i + 1);
      if (total < best.cost) best = { cost: total, i, at };
      // Leaving out more than a few in a row is never worth it.
      for (let j = i + 1; j < Math.min(planned.length, i + 9); j++) {
        const left = here.cost + skip(i + 1, j);
        for (const { to, off } of wanted[j]) {
          if (to <= at) continue;
          const cost = left + flash(at, to) + off;
          if (cost < (plans[j].get(to)?.cost ?? Infinity)) plans[j].set(to, { cost, from: { i, at } });
        }
      }
    }
  }
  const cuts = [];
  for (let step = best; step; step = plans[step.i].get(step.at).from) cuts.unshift({ ...planned[step.i], from: step.at });
  return cuts;
}

// Split what is still too long, at the most natural word near the middle.
// `held` lists words that start something the viewer has to read. An object named
// in `things` is worth a cut of its own.
// These say what they have to say in one go.
export const whole = ['fly', 'pan', 'black', 'glide'];
export function fillCuts(words, cuts, held = [], things = []) {
  const said = words.map(plain);
  const marks = said.map((w) => Boolean(named(things, [w])));
  const out = [];
  cuts.forEach((cut, i) => {
    const end = cuts[i + 1]?.from ?? words.length;
    out.push(cut);
    const split = (a, b) => {
      const total = length(words, a, b);
      const worth = marks.slice(a + 2, b).some(Boolean);
      if (total <= LONG * (worth ? 0.75 : 1)) return;
      let best = -1,
        least = Infinity;
      for (let at = a + 1; at < b; at++) {
        const before = length(words, a, at),
          after = total - before;
        if (held.some((h) => at > h && length(words, h, at) < READ)) continue;
        if (!clean(words, at) || before < SHORT || after < SHORT) continue;
        const cost = Math.abs(before - after) / total - (PAUSE.test(words[at - 1]) ? 0.45 : 0) - (small.has(plain(words[at])) ? 0.12 : 0) + (limp(words[at - 1]) ? 0.25 : 0) - (marks.slice(at, at + 2).some(Boolean) ? 0.4 : 0);
        if (cost < least) [best, least] = [at, cost];
      }
      if (best < 0) return;
      split(a, best);
      out.push({ from: best, parent: cut });
      split(best, b);
    };
    // So does a view of the whole town from above.
    if (!whole.includes(cut.camera) && !(cut.camera === 'fisheye' && !cut.focus?.length)) split(cut.from, end);
  });
  return out;
}

// ---- Variety: what a shot added here looks like ----

const keyOf = (s) => s && s.camera + ' ' + (s.focus[0] ?? '') + (s.camera === 'over-shoulder' ? ' ' + s.focus[1] : '');
// An object is named by any word of its id, so "phone-glow" answers to "phone".
const named = (ids, said) => ids.find((id) => id.split(/[-_]/).some((w) => w.length > 2 && said.some((s) => s === w || s === w + 's')));

// Gives every added shot a camera and focus, and changes a planned shot that
// repeats the one before it. `previous` is the last shot of the scene before.
export function vary(shots, { words, people, things, speaker, previous }) {
  const out = [];
  shots.forEach((shot, i) => {
    const before = out[i - 1] ?? previous;
    const planned = shot.camera !== undefined;
    if (planned && (whole.includes(shot.camera) || keyOf(shot) !== keyOf(before))) return void out.push(shot);
    const next = shots.slice(i + 1).find((s) => s.camera !== undefined);
    const said = words.slice(shot.from, shots[i + 1]?.from ?? words.length).map(plain);
    const { camera, focus } = planned ? shot : shot.parent;
    const thing = named(things, said);
    const main = named(people, said) ?? speaker ?? focus.find((id) => people.includes(id)) ?? people[0];
    const other = people.find((id) => id !== main);
    const on = (camera, ...focus) => (focus.every(Boolean) ? { camera, focus } : null);
    const near = [on('reaction', main), on('over-shoulder', other, main), on('close', other), on('push', main)];
    const options = [
      // A planned shot keeps its subject and only changes its size.
      ...(planned && focus.length === 1 && people.includes(focus[0])
        ? ['reaction', 'close', 'push', 'low'].map((c) => on(c, focus[0]))
        : []),
      thing && on('insert', thing),
      ...(!main
        ? things.map((id) => on('insert', id)).concat({ camera: 'push', focus: [] }, { camera: 'wide', focus: [] }, { camera: 'high', focus: [] })
        : speaker
          ? [on('close', speaker), on('reaction', other), on('over-shoulder', other, speaker), on('push', speaker), on('reaction', speaker)]
          : ['wide', 'pull', 'high', 'orbit', 'low'].includes(camera)
            ? [on('push', main), on('close', main), on('over-shoulder', main, other), ...near]
            : camera === 'insert'
              ? [on('close', main), ...near]
              : [on('over-shoulder', main, other), on('close', other), { camera: 'wide', focus: [] }, on('low', main), ...near]),
      on('close', main),
      on('push', main),
      { camera: 'wide', focus: [] },
    ].filter(Boolean);
    const recent = out.slice(-3).map(keyOf);
    const fresh = (o) => keyOf(o) !== keyOf(before) && (!next || keyOf(o) !== keyOf(next));
    const pick = options.find((o) => fresh(o) && !recent.includes(keyOf(o))) ?? options.find(fresh) ?? options[0];
    out.push({ ...shot, ...pick });
  });
  return out;
}

// Stand-in timing for a whole project, so actions tied to words can be measured.
export function estimate({ shots }) {
  let start = 0;
  return shots.flatMap(({ caption, frames }, line) => {
    const words = caption.split(/\s+/).filter(Boolean);
    const timed = words.map((w, i) => ({ line, w, s: start + secondsOf(words.slice(0, i)), e: start + secondsOf(words.slice(0, i + 1)) }));
    start += frames / FPS;
    return timed;
  });
}
// Frames until the narrator has been timed.
export const framesOf = (words, last) =>
  words.length ? Math.max(last ? 15 : MIN_CUT * 2, Math.round(secondsOf(words) * FPS) + (last ? 6 : 0)) : 60;
