import { z } from 'zod';
import { library } from '../../animation/library.ts';
import { effects } from '../../timeline.ts';
import { expressions as faces } from '../../scene/schema.ts';
import { compile, pointAt } from '../../scene/compile.ts';
import { anchor, clamp, indexOf, line } from './tools.mjs';
import { onTop } from './models.mjs';
import { spotIn, surfaceIn } from './places.mjs';

// Every action of the acting library is offered, so a new one needs no change here.
// `target` is 'optional' for one that can be aimed with `to`, and 'partner' for one
// that needs another character. Ways of walking are verbs of their own.
export const fromActing = (library, skip = ['walk', 'run', 'sneak']) =>
  Object.entries(library).flatMap(([id, { about, target, seat, needs }]) =>
    skip.includes(id) ? [] : [{ id, about, target: target ?? (seat ? 'optional' : undefined), needs }],
  );
export const gestures = fromActing(library);
export const paces = ['run', 'sneak'];
export const expressions = faces.map((id) => ({ id }));
export const sounds = effects.filter((e) => e !== 'auto' && e !== 'none').map((id) => ({ id }));

// Too small to read from far away.
const subtle = ['nod', 'shake', 'look'];
const far = ['wide', 'pull', 'high', 'low', 'orbit'];
// Gestures that need something in the hand, and what to give someone who has nothing.
export const tools = { drink: 'cup', phone: 'phone', read: 'open-book', throw: 'ball', eat: 'apple', carry: 'gift', knit: 'knitting' };
const apple = {
  parts: [
    { shape: 'sphere', size: [0.3, 0.28, 0.3], color: '#d63a35', at: [0, 0, 0] },
    { shape: 'cylinder', size: [0.03, 0.09, 0.03], color: '#5b3a22', at: [0, 0.26, 0] },
  ],
};

const point = ([x = 0, z = 0]) => [clamp(x, -8, 8), 0, clamp(z, -12, 2)];
// Each verb turns one plan action into one scene event, or nothing if it makes no
// sense. `about` explains the fields it reads.
const verbs = {
  walk_to: {
    about: 'to a character, object or spot, or to `at` [x, z]',
    make: ({ who, to, spot, at }) => who && { do: 'move', who, to: to ?? spot?.id ?? point(at) },
  },
  face: { about: 'to a character, object or "camera"', make: ({ who, to }) => who && { do: 'face', who, to: to ?? 'camera' } },
  take: { about: '`with` an object', make: ({ who, item }) => who && item && { do: 'take', who, object: item } },
  give: {
    about: '`with` an object, to someone next to them',
    make: ({ who, to, item }) => who && item && to && { do: 'give', who, object: item, to },
  },
  put: {
    about: 'down `with` an object, to another object or a surface to stand it there',
    make: ({ who, item, top }) => who && item && { do: 'put', who, object: item, ...(top ? { to: top } : {}) },
  },
  wear: {
    about: 'puts on `with` an object, or gets on a vehicle, from here on; for something worn from the start use `worn`',
    make: ({ who, item }) => who && item && { do: 'wear', who, object: item },
  },
  grow: {
    about: '`who` or `with` to `at` [size]; 1 is normal; lasts',
    make: ({ target, at }) => target && { do: 'set', target, scale: clamp(at[0] || 1, 0.2, 6), seconds: 0.8 },
  },
  show: { about: '`with` an object', make: ({ item }) => item && { do: 'set', target: item, visible: true } },
  hide: { about: '`with` an object', make: ({ item }) => item && { do: 'set', target: item, visible: false } },
  screen_flash: { make: () => ({ do: 'effect', effect: 'flash', seconds: 0.2 }) },
  screen_shake: { make: () => ({ do: 'effect', effect: 'shake', seconds: 0.4 }) },
};
// A name can be both a gesture and an expression, so faces carry a prefix.
const LOOK = 'look_',
  THEN = '+',
  marks = { optional: '*', partner: '**' };
export const verbNames = [...Object.keys(verbs), ...paces.map((p) => p + '_to'), ...gestures.map((g) => g.id), ...sounds.map((s) => s.id), 'walk', 'run', 'sneak', 'custom'];
const table = ({ gestures, expressions, sounds, paces, moves = [] }) =>
  new Map([
    ...moves.map((m) => [m.id, ({ who, to, item }) => (m.who === 'object' ? item && { do: 'play', object: item, move: m.id } : who && { do: 'perform', who, move: m.id, ...(to && to !== who ? { target: to } : {}) })]),
    ...paces.map((pace) => [
      pace + '_to',
      (x) => {
        const move = verbs.walk_to.make(x);
        return move && { ...move, pace };
      },
    ]),
    ...Object.entries(verbs).map(([id, v]) => [id, v.make]),
    ...gestures.map(({ id, target }) => [
      id,
      ({ who, to, spot }) => {
        const aim = target && to !== who ? (to ?? (target === 'partner' ? undefined : spot?.id)) : undefined;
        return who && { do: 'act', who, action: id, ...(aim ? { target: aim } : {}) };
      },
    ]),
    ...expressions.map(({ id }) => [LOOK + id, ({ who }) => who && { do: 'set', target: who, expression: id }]),
    ...sounds.map(({ id }) => [id, () => ({ do: 'sound', sound: id })]),
  ]);

const told = (m) => m.id + ' (' + (m.prop ? 'only ' + m.prop + '; ' : '') + m.about + '; ' + { once: m.seconds + ' s', hold: m.seconds + ' s, stays', loop: 'loop' }[m.mode] + ')';
export const area = {
  prompt: ({ gestures, expressions, sounds, paces, moves = [] }) => [
    [
      'ACTIONS by `who`: ' + line(gestures.map((g) => ({ id: g.id + (marks[g.target] ?? ''), about: g.about }))),
      ...(gestures.some((g) => g.target) ? ['* can be aimed with `to`, ** needs a character in `to`; write names without the stars'] : []),
      'faces, which last until changed: ' + expressions.map((e) => LOOK + e.id).join(', '),
      line([...Object.entries(verbs).map(([id, v]) => ({ id, about: v.about })), ...paces.map((p) => ({ id: p + '_to' }))]),
      'sounds: ' + line(sounds) + '. Footsteps, gestures and hand-overs already make a sound.',
    ].join('; '),
    ...(moves.length ? ['MOVES made for videos like this, stronger than a general action, so use one wherever it fits what the words say, on the very word. By `who`, may be aimed with `to`: ' + (moves.filter((m) => m.who === 'character').map(told).join(', ') || 'none') + '. By a thing, named in `with`: ' + (moves.filter((m) => m.who === 'object').map(told).join(', ') || 'none') + '. A loop or one that stays goes on until another move or `stand`.'] : []),
    'An action starts with the scene, or on the spoken word in `on`, or when the action before it ends if `on` is "+". It carries on across cuts. Unused fields are "" or []. Act out what the words say: one to three actions per sentence, faces included: "went red" is look_embarrassed. type needs a laptop on a table, or a trading-desk, in front of them. Someone in a rocking chair sits on it with `to`, and can knit at the same time. Characters keep what they hold.',
  ],
  fields: (offer) => ({
    actions: z.array(
      z.strictObject({
        do: z.enum([...table(offer).keys()]),
        who: z.string(),
        to: z.string(),
        with: z.string(),
        at: z.array(z.number()),
        on: z.string(),
      }),
    ),
  }),
  // The camera for a shot in which someone makes a small gesture.
  closeUp(camera, events, people) {
    const deed = events.find((e) => e.do === 'act' && subtle.includes(e.action));
    return deed && people.length > 1 && far.includes(camera.type) ? { type: 'close', target: [deed.who] } : camera;
  },
  // Hands over what a gesture needs when the plan forgot it. Until then it is out of
  // sight, right where they will stand, so taking it turns nobody around.
  supply(project, { props }, needs = tools) {
    const { shots: compiled } = compile(project);
    const spare = [];
    const opened = new Set(); // closed books that somebody reads
    const extra = project.shots.map(() => new Map()); // events to add before others
    project.shots.forEach((s, line) => {
      for (const e of s.events) {
        const want = e.do === 'act' && needs[e.action];
        // It may only happen after a later cut of the same sentence.
        const at = compiled.findIndex((c, i) => i >= line && c.timed.some((t) => t.event === e));
        if (!want || at < 0) continue;
        const { actors, objects, timed } = compiled[at];
        const { start } = timed.find((t) => t.event === e);
        const held = [...objects].filter(([, o]) => o.holds.some((h, i) => h.holder === e.who && !h.worn && h.start <= start + 18 && (o.holds[i + 1]?.start ?? Infinity) > start));
        const holding = held.length > 0;
        if (e.action === 'read') for (const [id] of held) opened.add(id);
        const thing = props.some((p) => p.id === want) ? { prop: want } : want === 'apple' ? apple : null;
        if (holding || !thing || spare.some((o) => o.who === e.who && project.shots.slice(o.line, line + 1).every((x) => x.location === s.location))) continue;
        const [x, y, z] = pointAt(actors.get(e.who).position, start);
        const id = 'spare-' + want + '-' + (spare.length + 1);
        spare.push({ who: e.who, line, id, location: s.location, object: { id, ...thing, location: s.location, at: [x, y + 1.1, z] } });
        extra[line].set(e, [
          { do: 'set', target: id, visible: true, at: e.at },
          { do: 'take', who: e.who, object: id, at: e.at },
        ]);
      }
    });
    if (opened.size && props.some((p) => p.id === 'open-book')) project = { ...project, objects: project.objects.map((o) => (o.prop === 'book' && opened.has(o.id) ? { ...o, prop: 'open-book' } : o)) };
    if (!spare.length) return project;
    const hide = spare.map((o) => ({ line: project.shots.findIndex((s) => s.location === o.location), event: { do: 'set', target: o.id, visible: false, at: 0 } }));
    const shots = project.shots.map((s, line) => ({
      ...s,
      events: [...hide.filter((h) => h.line === line).map((h) => h.event), ...s.events.flatMap((e) => [...(extra[line].get(e) ?? []), e])],
    }));
    return { ...project, objects: [...project.objects, ...spare.map((o) => o.object)], shots };
  },
  // Plan ids of everything that is ever in someone's hand.
  carried: (scenes) =>
    new Set(scenes.flatMap((s) => s.actions.filter((a) => ['take', 'give', 'put'].includes(a.do)).map((a) => a.with))),

  // Events for each shot of a scene. `starts` is the first word of each shot.
  events(scene, { offer, names, person, words, starts, objects }) {
    const make = table(offer);
    const shots = starts.map(() => []);
    let lost = 0,
      count = 0,
      last = null;
    for (const a of scene.actions.slice(0, 40)) {
      const who = person(a.who),
        item = names.get(a.with),
        to = names.get(a.to);
      const base = objects.find((o) => o.id === to);
      const event = make.get(a.do)({
        who,
        item,
        to,
        target: who ?? item,
        at: a.at,
        spot: spotIn(offer, scene.place, a.to),
        top: base?.at ? onTop(base.parts, base.at) : surfaceIn(offer, scene.place, a.to)?.at,
      });
      if (!event) {
        lost++;
        continue;
      }
      const waits = a.on.trim() === THEN && last;
      const word = waits ? -1 : indexOf(words, a.on);
      const shot = waits ? last.shot : word < 0 ? 0 : starts.findLastIndex((s) => s <= word);
      const id = 'e' + ++count;
      const at = waits ? { after: last.id } : word < 0 ? 0 : { word: anchor(words, starts, shot, word) };
      shots[shot].push({ id, ...event, at });
      last = { id, shot };
    }
    return { shots, lost };
  },
};
