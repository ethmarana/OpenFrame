import { z } from 'zod';
import { generate } from '../../places/generate.ts';
import { placeList, restsOf, spotsOf } from '../../places/registry.ts';
import { contents, grounds, rooms, styles } from '../../places/request.ts';
import { clamp } from './tools.mjs';

// The named points of one place. Someone put on a seat sits there by themselves.
const pointsFrom = (place) => ({
  spots: spotsOf(place)
    // Benches seen from high above are too small to use.
    .filter((s) => s.pose === 'stand' || s.at[1] > 0.3)
    .map(({ name, pose }) => ({ id: name, pose })),
  surfaces: restsOf(place)
    .filter((s) => s.at[1] > 0.3)
    .map(({ name, at }) => ({ id: name, at })),
});
// { id, about, mood, spots: [{ id, pose }], surfaces: [{ id, at }] }
export const places = [
  ...placeList().map(({ id, about, mood }) => ({ id, about: about.replace(/\.$/, ''), mood, ...pointsFrom(id) })),
  { id: 'roof', about: 'city rooftop at night', mood: 'moonlight' },
  { id: 'harbor', about: 'lighthouse pier by the sea', mood: 'sunny' },
  { id: 'pines', about: 'mountain forest', mood: 'sunny' },
  { id: 'square', about: 'old market street', mood: 'sunny' },
];
// What a new place may be asked for, and what it will have.
export const newPlaces = {
  kinds: [...rooms, ...grounds],
  sizes: ['small', 'medium', 'large'],
  styles: [...styles],
  contents: [...contents],
  points: (request) => pointsFrom(generate(request)),
};

// What belongs to a place but is too detailed to be made of place parts: buildings,
// machines, a train. It stands there in every scene.
// `show` puts one in the first wide shot there, which would otherwise follow the faces.
const row = (id, prop, spots) => spots.map(([x, y, z, facing = 0], i) => ({ id: id + '-' + (i + 1), prop, at: [x, y, z], facing }));
const landmarks = {
  sunspire_market: [{ id: 'castle', prop: 'sunspire_keep', at: [0, 0, -26.9] }],
  laurel_drive: [{ id: 'mansion', prop: 'laurel_estate', at: [0, 0, -14.28], show: true }],
  coin_laundry: [
    ...row('washer', 'spin_washer', [-4.956, -2.984, 2.984, 4.956].flatMap((x) => [[x, 0, -3.86], [x, 2.051, -3.86]])),
    { id: 'laundry-basket', prop: 'wash_basket', at: [5.98, 1.26, 0.36], facing: -83 },
    { id: 'towels', prop: 'folded_towels', at: [1.04, 1.26, -3.57], facing: -12 },
  ],
  harbor_platform: [...row('train', 'harbor_train', [[-16.44, 0, -5.08], [0, 0, -5.08], [16.44, 0, -5.08]]), { id: 'ticket-machine', prop: 'ticket_kiosk', at: [4.07, 0, -1.552], facing: -14 }],
  nova_arcade: [
    { id: 'claw-machine', prop: 'prize_crane', at: [0, 0, -3.66] },
    ...row('space-game', 'star_hop', [[-2.514, 0, -3.733, 6], [4.829, 0, -3.323, -13]]),
    ...row('racing-game', 'dusk_racer', [[-4.829, 0, -3.323, 13], [2.514, 0, -3.733, -6]]),
    ...row('prize', 'peach_kitten', [[5.827, 1.27, 0.06, -65], [5.827, 1.27, 0.974, -65], [5.827, 1.27, 1.888, -65]]),
  ],
};
// Things to pick up: a second one may lie anywhere.
const small = new Set(['wash_basket', 'folded_towels', 'peach_kitten']);
export function withLandmarks(project) {
  const used = new Set(project.shots.map((s) => s.location));
  const taken = new Set([...project.objects, ...project.cast].map((o) => o.id));
  // A plan may bring its own claw machine to the arcade: that is the one standing there.
  const objects = [...project.objects];
  const found = Object.entries(landmarks).flatMap(([location, list]) =>
    (used.has(location) ? list : []).flatMap((o) => {
      const same = objects.findIndex((x) => x.location === location && x.prop === o.prop && x.at);
      if (same < 0 || small.has(o.prop) || objects[same] !== project.objects[same]) return [{ ...o, location }];
      objects[same] = { ...objects[same], at: o.at, facing: o.facing ?? 0 };
      return [];
    }),
  );
  if (!found.length && objects.every((o, i) => o === project.objects[i])) return project;
  const shots = [...project.shots];
  const added = found.map(({ show, ...o }) => {
    const id = taken.has(o.id) ? o.id + '-landmark' : o.id;
    const first = shots.findIndex((s) => s.location === o.location && s.camera.type === 'wide');
    if (show && first >= 0) shots[first] = { ...shots[first], camera: { type: 'wide', target: [id] } };
    return { ...o, id };
  });
  return { ...project, shots, objects: [...objects, ...added] };
}

const STAY = 'stay';
// A spot or surface of a place, by name.
export const spotIn = (offer, place, id) => offer.places.find((p) => p.id === place)?.spots?.find((s) => s.id === id);
export const surfaceIn = (offer, place, id) => offer.places.find((p) => p.id === place)?.surfaces?.find((s) => s.id === id);

// "desk_1 desk_2 desk_3" reads as "desk_1..3".
function short(names) {
  const out = [];
  for (const name of names) {
    const [, stem, n, star] = /^(.*_)(\d+)(\*?)$/.exec(name) ?? [];
    const last = out.at(-1);
    if (stem && last?.stem === stem && last.to === n - 1) last.to = +n;
    else out.push({ name, stem, from: +n, to: +n, star });
  }
  return out.map((x) => (x.to > x.from ? x.stem + x.from + '..' + x.to + x.star : x.name)).join(' ');
}
const describe = (p) => {
  const facts = [
    p.about,
    p.mood && 'mood ' + p.mood,
    p.spots?.length && 'spots ' + short(p.spots.map((s) => s.id + (s.pose === 'sit' || s.pose === 'lie' ? '*' : ''))),
    p.surfaces?.length && 'surfaces ' + short(p.surfaces.map((s) => s.id)),
  ];
  return p.id + ' (' + facts.filter(Boolean).join('; ') + ')';
};
export const area = {
  prompt: ({ places, newPlaces }) => {
    const spots = places.some((p) => p.spots?.length);
    return [
      'PLACES: ' +
        places.map(describe).join(', ') +
        (newPlaces
          ? '. Prefer these. For a place the script needs and nothing here resembles, add one to `newPlaces` with your own id and use that id as `place`: kind ' +
            newPlaces.kinds.join(', ') +
            '; size ' +
            newPlaces.sizes.join(', ') +
            '; style ' +
            newPlaces.styles.join(', ') +
            '; `contents` adds things the script mentions. Add characters and effects'
          : '. Pick the closest. Add any place, character or effect') +
        ' with no good match to `missing`.',
      'Stage: x runs left to right from -3 to 3, z from -3 (far) to 1 (near). `cast` lists only the visible characters. `at` is [x, z, facing]; facing 0 looks to the front, 90 right, -90 left. People who talk stand 1.8 to 2.4 apart and face each other. `spot` "stay" keeps someone where they last were in this place, with `at` empty' +
        (spots ? '. `spot` may also name a spot of the place instead of `at`; * marks seats and beds, where they sit or lie down by themselves' : '') +
        '; otherwise "".',
    ];
  },
  fields: ({ places, newPlaces }) => ({
    place: newPlaces ? z.string() : z.enum(places.map((p) => p.id)),
    cast: z.array(z.strictObject({ id: z.string(), spot: z.string(), at: z.array(z.number()) })),
  }),
  // Requests for new places sit at the top of the plan.
  planFields: ({ newPlaces }) =>
    newPlaces
      ? {
          newPlaces: z.array(
            z.strictObject({
              id: z.string(),
              kind: z.enum(newPlaces.kinds),
              size: z.enum(newPlaces.sizes),
              style: z.enum(newPlaces.styles),
              contents: z.array(z.enum(newPlaces.contents)),
            }),
          ),
        }
      : {},
  // Turns requests into project places, and every `place` into one that exists.
  // Returns the offer with the new places added.
  settle(plan, offer) {
    const known = new Set(offer.places.map((p) => p.id));
    const ids = new Map(offer.places.map((p) => [p.id, p.id]));
    const made = [];
    for (const { id: raw, ...request } of (plan.newPlaces ?? []).slice(0, 12)) {
      if (ids.has(raw) || !plan.scenes.some((s) => s.place === raw)) continue;
      const base = (raw.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '') || 'place').slice(0, 28);
      let id = base;
      for (let n = 2; known.has(id); n++) id = base + '_' + n;
      known.add(id);
      ids.set(raw, id);
      made.push({ id, request: { ...request, contents: [...new Set(request.contents)].slice(0, 16) } });
    }
    const lost = new Set();
    const placeOf = (raw) => {
      if (!ids.has(raw)) lost.add(raw);
      return ids.get(raw) ?? offer.places[0].id;
    };
    const scenes = plan.scenes.map((s) => ({ ...s, place: placeOf(s.place) }));
    const added = made.map(({ id, request }) => ({ id, ...offer.newPlaces.points?.(request) }));
    return {
      scenes,
      objects: plan.objects.map((o) => ({ ...o, place: ids.get(o.place) ?? o.place })),
      made,
      lost: [...lost],
      offer: { ...offer, places: [...offer.places, ...added] },
    };
  },
  // The characters on stage, with a position unless they stay where they were.
  cast(scene, { offer, person, speaker }) {
    const stage = new Map();
    for (const c of scene.cast) {
      const id = person(c.id);
      if (!id || stage.has(id) || stage.size === 12) continue;
      const spot = spotIn(offer, scene.place, c.spot);
      // The project keeps the name; the engine finds the point and the pose.
      if (spot) stage.set(id, { id, at: spot.id });
      else if (c.spot === STAY || !c.at.length) stage.set(id, { id });
      else {
        const [x, z = 0, facing = 0] = c.at;
        stage.set(id, { id, at: [clamp(x, -6, 6), 0, clamp(z, -10, 2)], facing: clamp(facing, -360, 360) });
      }
    }
    if (speaker && !stage.has(speaker)) stage.set(speaker, { id: speaker });
    return [...stage.values()];
  },
};
