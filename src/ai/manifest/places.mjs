import { z } from 'zod';
import { locations } from '../../timeline.ts';
import { clamp, line } from './tools.mjs';

// spots: { id, about, at: [x, y, z], facing } are named points inside a place
// where someone can stand or sit, for example a bench or a doorway.
export const places = [
  { id: 'square', about: 'town market street by day', spots: [] },
  { id: 'sunset', about: 'the same street at dusk', spots: [] },
  { id: 'roof', about: 'city rooftop at night', spots: [] },
  { id: 'harbor', about: 'lighthouse pier by the sea', spots: [] },
  { id: 'pines', about: 'mountain forest', spots: [] },
  { id: 'bakery', about: 'bakery shop front', spots: [] },
].filter((p) => locations.includes(p.id));

const STAY = 'stay';
export const spotIn = (offer, place, id) => offer.places.find((p) => p.id === place)?.spots?.find((s) => s.id === id);

export const area = {
  prompt: ({ places }) => {
    const named = places.filter((p) => p.spots?.length);
    return [
      'PLACES: ' + line(places) + '. Pick the closest. Add any place, character or effect with no good match to `missing`.',
      'Stage: x runs left to right from -3 to 3, z from -3 (far) to 1 (near). `cast` lists only the visible characters. `at` is [x, z, facing]; facing 0 looks to the front, 90 right, -90 left. People who talk stand 1.8 to 2.4 apart and face each other. `spot` "stay" keeps someone where they last were in this place, with `at` empty' +
        (named.length
          ? '. Or name a spot instead of `at`: ' + named.map((p) => p.id + ': ' + line(p.spots)).join('; ')
          : '; otherwise ""') +
        '.',
    ];
  },
  fields: ({ places }) => ({
    place: z.enum(places.map((p) => p.id)),
    cast: z.array(z.strictObject({ id: z.string(), spot: z.string(), at: z.array(z.number()) })),
  }),
  // The characters on stage, with a position unless they stay where they were.
  cast(scene, { offer, person, speaker }) {
    const stage = new Map();
    for (const c of scene.cast) {
      const id = person(c.id);
      if (!id || stage.has(id) || stage.size === 12) continue;
      const spot = spotIn(offer, scene.place, c.spot);
      if (spot) stage.set(id, { id, at: spot.at, facing: spot.facing ?? 0 });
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
