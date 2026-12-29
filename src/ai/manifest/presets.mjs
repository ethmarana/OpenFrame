import { z } from 'zod';
import { compile, pointAt } from '../../scene/compile.ts';
import { evaluate } from '../../scene/evaluate.ts';
import { anchor, indexOf } from './tools.mjs';
import { clean, hangs, secondsOf } from './shots.mjs';

// Ways of directing. A preset adds a few words to the instructions, a few fields to
// each scene of the plan, and local rules that run on the planned cuts. It never
// changes the wording.
// Without a preset the director works as it always did.
//
// The reels rules and numbers follow the directing guides of roblox-reels-skill; see
// THIRD_PARTY_NOTICES.md.

const OPEN = 1.1, // seconds the first picture stays up
  SINK = 0.7, // seconds a reveal is looked at before anyone reacts to it
  ROOM = 0.6, // seconds a reaction needs
  BEAT = 22, // frames of a reaction that nobody talks over
  LAST = 40; // and of the one the video ends on
// Someone is big enough to read in these.
const readable = ['push', 'close', 'reaction', 'low', 'over-shoulder'];
// Only there because the script or the moment calls for them.
const asked = ['fisheye', 'fly', 'pan', 'black', 'first-person', 'glide'];
// The share of the picture a head takes up, roughly, in the shots at eye level. The
// others differ by their angle.
const sizes = { wide: 0.1, pull: 0.1, push: 0.17, close: 0.24, reaction: 0.34 };
const JUMP = 1.5; // two shots of one person differ at least this much in size
const small = ['nod', 'shake', 'look', 'talk'];
const shocked = ['surprised', 'shocked', 'scared', 'angry'];
const LEAD = 0.07; // seconds
const WALK = 30; // frames of a hand-over that has to be walked to

const seconds = (words, a, b) => secondsOf(words.slice(a, b));
const about = (cut) => cut.focus?.[0] ?? '';
const alike = (a, b) => {
  if (!a || !b || about(a) !== about(b) || !sizes[a.camera] || !sizes[b.camera]) return false;
  const [x, y] = [sizes[a.camera], sizes[b.camera]];
  return Math.max(x, y) / Math.min(x, y) < JUMP;
};

const reels = {
  id: 'reels',
  about: 'fast story reel: opens on a face, reveals on the word, reactions that land',
  // Offered on top of what every video may use.
  offers: {
    cameras: [{ id: 'glide', about: 'travels from the first in focus to the second in one move; both close together in one place' }],
    graphics: [{ id: 'sticker', about: 'a comic mark of 1 to 4 letters such as !!!, ???, +1 or ZZZ beside the head of the character named in `detail`' }],
  },
  prompt: () => [
    [
      'REELS STYLE. These rules win over the ones above.',
      'Opening: the first shot is a push or close on the main character, already doing something that shows what the first line says. The place comes in the second shot.',
      'Every shot has a reason: wide for a new place, a crowd or whole-body comedy; push for ordinary telling and two people together; over-shoulder for talk; insert when a thing is named and must be read; low for power; close and reaction only for a feeling that turns; glide when the telling moves from someone to the person or thing beside them: one for every ten seconds or so, focus [first, second], with at least five words said before the next shot.',
      'Stay in a place and revisit it from new sides rather than jumping about. For a list, give every item its own shot. For a phrase that keeps coming back, use the same low shot and the same gesture each time.',
      'Stickers: about one for every ten seconds, on the word that earns it: !!! on a shock, ??? on a doubt, ZZZ on a sleeper, a number that is gained or lost. Never in the shot of a reveal that must be read.',
      'Reveal: in `reveal` copy the one spoken word on which the surprise or the joke of the scene lands, and in `reacts` name who it hits; both "" in ordinary scenes. Show the surprising thing in an insert whose `on` is that word or the one or two words before it, and never in an insert before that. Writing that is part of the reveal needs a library prop with that `text`; parts cannot be written on. The reaction shot after it is added for you, so do not plan one.',
      'Acting: everybody in view has something to do. Whoever speaks moves while speaking, the listener answers with a face or a small gesture, and guests do what the place is for. Whoever `reacts` gets a look_ face on the reveal word, unlike the face before it. Keep faces calm until then.',
    ].join(' '),
  ],
  fields: () => ({ reveal: z.string(), reacts: z.string() }),

  // The first picture of the video: the main character, large, long enough to be read.
  open(cuts, { words, people }) {
    const [first, ...rest] = cuts;
    if (!people.length || !words.length || asked.includes(first.camera)) return cuts;
    const seen = first.focus.find((id) => people.includes(id));
    const hero = seen ?? cuts.flatMap((c) => c.focus ?? []).find((id) => people.includes(id)) ?? people[0];
    const opening = seen && readable.includes(first.camera) ? first : { ...first, camera: 'push', focus: [hero] };
    // A cut that comes too soon waits for the next phrase.
    let to = 1;
    while (to < words.length && (seconds(words, 0, to) < OPEN || !clean(words, to))) to++;
    const early = rest.filter((c) => !asked.includes(c.camera) && c.from < to);
    const room = seconds(words, to, words.length) >= ROOM;
    const later = rest.filter((c) => asked.includes(c.camera) || c.from === to || (c.from > to && !(early.length && seconds(words, to, c.from) < ROOM)));
    if (early.length && room && !later.some((c) => c.from === to)) later.unshift({ ...early.at(-1), from: to });
    // The place comes second, whatever the plan had there.
    if (later.length && !later.some((c) => c.camera === 'wide') && !asked.includes(later[0].camera))
      later[0] = { ...later[0], camera: 'wide', focus: [] };
    // It stays wide, even if somebody makes a small gesture in it.
    const place = later.find((c) => c.camera === 'wide');
    return [opening, ...later.map((c) => (c === place ? { ...c, place: true } : c))];
  },

  // Someone is seen to react to a reveal: while the words go on if there is time, in
  // a short beat of its own if they end there.
  land(cuts, { words, reveal, reacts, last }) {
    const at = indexOf(words, reveal);
    if (at < 0) return cuts;
    const showing = cuts.findLastIndex((c) => c.from <= at);
    const thing = cuts[showing].camera === 'insert' ? about(cuts[showing]) : undefined;
    // What is about to be revealed is not shown up close before.
    let out = cuts.map((c, i) =>
      thing && i < showing && c.camera === 'insert' && about(c) === thing ? { ...c, camera: 'push', focus: reacts ? [reacts] : [] } : c,
    );
    if (!reacts) return out;
    let to = at + 1;
    while (to < words.length && (seconds(words, at, to) < SINK || hangs(words[to - 1]))) to++;
    const shot = { camera: 'reaction', focus: [reacts], landing: true };
    if (to < words.length && seconds(words, to, words.length) >= ROOM) {
      // Nothing cuts in while the reveal sinks in, or right after the reaction.
      out = out.filter((c) => c.from <= at || c.from > to);
      const next = out.findIndex((c) => c.from > to);
      if (next >= 0 && seconds(words, to, out[next].from) < ROOM) out.splice(next, 1);
      const spot = out.findIndex((c) => c.from > to);
      out.splice(spot < 0 ? out.length : spot, 0, { ...shot, from: to });
      return out;
    }
    out = out.filter((c) => c.from <= at);
    return [...out, { ...shot, from: words.length, beat: last ? LAST : BEAT }];
  },

  // Two shots in a row of one person read as a jump unless the size really changes.
  contrast(cuts, { people, previous }) {
    const out = [];
    cuts.forEach((cut, i) => {
      const before = out[i - 1] ?? previous;
      const id = about(cut);
      if (!people.includes(id) || cut.landing || !alike(before, cut)) return void out.push(cut);
      const other = people.find((p) => p !== id && cuts.some((c) => c.focus.includes(p)));
      const options = [
        { camera: 'reaction', focus: [id] },
        ...(other ? [{ camera: 'over-shoulder', focus: [other, id] }] : []),
        { camera: 'push', focus: [id] },
        { camera: 'wide', focus: [] },
      ];
      const next = cuts[i + 1];
      const same = (a, b) => a && b && a.camera === b.camera && about(a) === about(b);
      const fits = (o) => !alike(before, o) && !alike(o, next) && !same(o, before) && !same(o, next);
      // Not so tight that the reaction after it has nowhere left to go.
      const pick = options.find((o) => fits(o) && !(o.camera === 'reaction' && next?.landing)) ?? options.find(fits);
      out.push(pick ? { ...cut, ...pick } : cut);
    });
    return out;
  },

  // The face someone makes at a reveal changes while the camera is on them.
  react(shots, cuts, { words, reveal, reacts, names }) {
    const k = cuts.findIndex((c) => c.landing);
    if (k < 0) return shots;
    const starts = cuts.map((c) => c.from);
    const at = indexOf(words, reveal);
    const from = starts.findLastIndex((s) => s <= at);
    const theirs = (e) => (e.do === 'set' ? e.target === reacts && e.expression : e.do === 'act' && e.who === reacts && !e.target);
    const waited = new Set(shots.flat().flatMap((e) => (e.at?.after ? [e.at.after] : [])));
    // Those tied to the reveal or to the words said while it sinks in.
    const spoken = (e, shot) => {
      if (e.at?.word === undefined) return -1;
      const { word } = e.at;
      return typeof word === 'number' ? starts[shot] + word : indexOf(words, word, starts[shot]);
    };
    const moved = [];
    const out = shots.map((events, i) =>
      i < from || i > k
        ? events
        : events.filter((e) => {
            const go = theirs(e) && spoken(e, i) >= at && !waited.has(e.id);
            if (go) moved.push(e);
            return !go;
          }),
    );
    const faces = moved.filter((e) => e.do === 'set');
    const face = faces.at(-1) ?? { id: names(), do: 'set', target: reacts, expression: 'surprised' };
    const deed = moved.find((e) => e.do === 'act');
    // A jolt with the shock, and none with a smile.
    const hit = shocked.includes(face.expression) ? [{ do: 'effect', effect: 'kick', at: 0 }] : [];
    // The thing itself jumps closer on the word.
    if (cuts[from].camera === 'insert') out[from] = [...out[from], { do: 'effect', effect: 'snap', at: { word: anchor(words, starts, from, at) } }];
    out[k] = [...hit, { ...face, at: 0.1 }, ...(deed ? [{ ...deed, at: cuts[k].beat ? { fromEnd: (cuts[k].beat - 3) / 30 } : 0.1 }] : []), ...out[k]];
    return out;
  },

  wait: 24, // frames an action may run on after the words
  look: seeFaces,
  stand: standClose,

  // The words set the pace. A nod on the last word plays during the word, and nobody
  // waits for a guest to finish a drink. Anchored to the end, an action asks for no time.
  tighten(shots, cuts) {
    const seen = new Set(cuts.flatMap((c) => c.focus));
    const waited = new Set(shots.flat().map((e) => e.at?.after));
    const free = (e, i) => {
      // A face changes just ahead of its word, or it looks late.
      if (e.do === 'set' && e.expression && e.at?.word !== undefined) return { ...e, at: { ...e.at, offset: -LEAD } };
      if (e.do !== 'act' || waited.has(e.id) || typeof e.target === 'string' && !small.includes(e.action)) return e;
      if (e.at === 0 && (!seen.has(e.who) || small.includes(e.action))) return { ...e, at: { fromEnd: 600 } };
      return i === shots.length - 1 && small.includes(e.action) && e.at?.word !== undefined ? { ...e, at: { fromEnd: 0.6 } } : e;
    };
    return shots.map((events, i) => events.map((e) => free(e, i)));
  },
};

// Two people who hand something over stand where they do so from the start, instead of
// crossing the room while the story waits for them.
export function standClose(project) {
  const { shots } = compile(project);
  const moved = project.shots.map((s) => s.characters);
  shots.forEach(({ timed, actors }, line) => {
    for (const { event, start, end } of timed) {
      if (event.do !== 'give' || end - start < WALK || start < 0) continue;
      for (const id of [event.who, event.to]) {
        const track = actors.get(id);
        if (!track) continue;
        const [there, here] = [pointAt(track.position, end), pointAt(track.position, start)];
        if (Math.hypot(there[0] - here[0], there[2] - here[2]) < 0.4) continue;
        // Back to where they were put down, unless they get about in between.
        for (let k = line; k >= 0 && project.shots[k].location === project.shots[line].location; k--) {
          const { events, characters } = project.shots[k];
          const goes = events.some((e) => e !== event && e.who === id && (e.do === 'move' || e.do === 'take' || (e.do === 'act' && e.target && e.at !== undefined && ['sit', 'lie', 'rock', 'sleep'].includes(e.action))));
          if (goes || !characters.some((c) => c.id === id)) break;
          if (!characters.find((c) => c.id === id).at) continue;
          moved[k] = moved[k].map((c) => (c.id === id ? { ...c, at: there.map((v) => Math.round(v * 1000) / 1000) } : c));
          break;
        }
      }
    }
  });
  return { ...project, shots: project.shots.map((s, line) => ({ ...s, characters: moved[line] })) };
}

// Looks at every finished shot of people and frames it again when the face it is about
// cannot be seen. Compiled once per try, so it costs time and no AI.
const BACK = 100; // degrees from the lens at which a face is gone
function facesHidden(project) {
  const scene = compile(project);
  let start = 0;
  return project.shots.flatMap((s, line) => {
    const middle = start + (s.frames >> 1);
    start += s.frames;
    if (!checked.includes(s.camera.type)) return [];
    const targets = [s.camera.target ?? []].flat();
    const { camera, subjects } = evaluate(scene, middle);
    const people = targets.flatMap((id) => subjects.find((x) => x.id === id && !x.object) ?? []);
    // The near shoulder of a shot over it is meant to be seen from behind.
    const away = (s.camera.type === 'over-shoulder' ? people.slice(1) : people).some((x) => {
      const turn = Math.atan2(camera.position[0] - x.at[0], camera.position[2] - x.at[2]) - (x.face ?? x.facing);
      return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * (180 / Math.PI) > BACK;
    });
    return away ? [{ line, ids: targets.filter((id) => project.cast.some((c) => c.id === id)) }] : [];
  });
}
const checked = ['push', 'close', 'low', 'reaction', 'wide', 'pull', 'over-shoulder'];
const others = [
  ([a, b]) => b && { type: 'over-shoulder', target: [a, b] },
  ([a, b]) => b && { type: 'over-shoulder', target: [b, a] },
  (ids) => ({ type: 'push', target: [ids.at(-1)] }),
  ([a]) => ({ type: 'close', target: [a] }),
];
const same = (a, b) => a && a.type === b.type && [a.target ?? []].flat().join() === [b.target ?? []].flat().join();
export function seeFaces(project) {
  let open = facesHidden(project);
  for (const pick of others) {
    if (!open.length) break;
    const shots = project.shots.map((s, line) => {
      const camera = pick(open.find((o) => o.line === line)?.ids ?? []);
      const fits = camera && open.some((o) => o.line === line) && ![-1, 1].some((k) => same(project.shots[line + k]?.camera, camera));
      return fits ? { ...s, camera } : s;
    });
    const still = facesHidden({ ...project, shots });
    const bad = (line) => still.some((o) => o.line === line);
    // Keep what helped, and leave the rest for the next try.
    project = { ...project, shots: project.shots.map((s, line) => (bad(line) ? s : shots[line])) };
    open = open.filter((o) => project.shots[o.line] !== shots[o.line] || bad(o.line));
  }
  return project;
}

export const presets = { reels };
