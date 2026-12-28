import { z } from 'zod';
import { locations } from '../../timeline.ts';
import { clamp, line } from './tools.mjs';

// { id, about, mood, spots, surfaces }. Spots are named points where someone stands
// or sits: { id, at: [x, y, z], facing, pose }. Surfaces are named points where an
// object can rest: { id, at }.
export const places = [
  { id: 'square', about: 'town market street by day' },
  { id: 'sunset', about: 'the same street at dusk' },
  { id: 'roof', about: 'city rooftop at night' },
  { id: 'harbor', about: 'lighthouse pier by the sea' },
  { id: 'pines', about: 'mountain forest' },
  { id: 'bakery', about: 'bakery shop front' },
].filter((p) => locations.includes(p.id));
// The named points of one place, from the places package's `spotsOf` and `restsOf`.
export const pointsFrom = (spots, rests) => ({
  spots: spots.map(({ name, at, facing, pose }) => ({ id: name, at, facing, pose })),
  surfaces: rests.map(({ name, at }) => ({ id: name, at })),
});
// The package's whole list, `placeList()`.
export const fromPlaces = (list, spotsOf, restsOf) =>
  list.map(({ id, about, mood }) => ({ id, about: about.replace(/\.$/, ''), mood, ...pointsFrom(spotsOf(id), restsOf(id)) }));
// What a new place may be asked for: { kinds, sizes, styles, contents }, plus
// `points(request)`, which returns the spots and surfaces it will have. Null while
// nothing can build one.
export const newPlaces = null;

const STAY = 'stay';
// A spot or surface of a place, by name.
export const spotIn = (offer, place, id) => offer.places.find((p) => p.id === place)?.spots?.find((s) => s.id === id);
export const surfaceIn = (offer, place, id) => offer.places.find((p) => p.id === place)?.surfaces?.find((s) => s.id === id);

const seat = (spot, { gestures }) => gestures.some((g) => g.id === spot?.pose && g.target);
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
        (spots ? '. `spot` may also name a spot of the place instead of `at`; * marks seats and beds' : '') +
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
      const [x, y, z] = spot?.at ?? [];
      // A seat's height is where they sit, not where their feet are.
      if (spot) stage.set(id, { id, at: [x, seat(spot, offer) ? 0 : y, z], facing: spot.facing ?? 0 });
      else if (c.spot === STAY || !c.at.length) stage.set(id, { id });
      else {
        const [x, z = 0, facing = 0] = c.at;
        stage.set(id, { id, at: [clamp(x, -6, 6), 0, clamp(z, -10, 2)], facing: clamp(facing, -360, 360) });
      }
    }
    if (speaker && !stage.has(speaker)) stage.set(speaker, { id: speaker });
    return [...stage.values()];
  },
  // Someone put on a seat or bed sits or lies there, once the engine can do it.
  rest(scene, { offer, person }) {
    const busy = new Set(scene.actions.filter((a) => ['sit', 'lie', 'sleep'].includes(a.do)).map((a) => a.who));
    return scene.cast.flatMap((c) => {
      const spot = spotIn(offer, scene.place, c.spot);
      return seat(spot, offer) && person(c.id) && !busy.has(c.id) ? [{ do: spot.pose, who: c.id, to: c.spot, with: '', at: [], on: '' }] : [];
    });
  },
};
