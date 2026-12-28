import { z } from 'zod';
import { builtIn, listItems } from '../../library/registry.ts';
import { colors } from '../../timeline.ts';
import { surfaceIn } from './places.mjs';
import { clamp, hex, line } from './tools.mjs';

// What can be cast and handled, as { id, about } lists. A prop also has `parts`, to
// measure it. `item` is set on saved entries, which travel inside the project.
export function fromLibrary(library = builtIn) {
  const own = (i) => (builtIn.includes(i) ? {} : { item: i });
  const entry = (i) => ({ id: i.id, about: i.description.replace(/\.$/, ''), ...own(i) });
  return {
    models: [...listItems(library, 'character').map(entry), ...originals],
    props: listItems(library, 'prop').map((i) => ({
      ...entry(i),
      // A model file is measured as one block.
      parts: i.model.type === 'parts' ? i.model.parts : [{ size: i.size, at: [0, 0, 0] }],
    })),
  };
}
// Characters from before the library.
const originals = [
  { id: 'echo', about: 'robot' },
  { id: 'avi', about: 'pilot, red scarf' },
  { id: 'chef', about: 'baker, mustache, tall white hat' },
  { id: 'luna', about: 'girl, purple cat hood' },
  { id: 'kit', about: 'boy, teal cap' },
  { id: 'milo', about: 'boy, orange cap' },
];
export const { models, props } = fromLibrary();

const number = z.number();
const CUSTOM = 'custom';
export const area = {
  prompt: ({ models, props, places }) => [
    'MODELS: ' +
      line(models) +
      '. Use a model the script names. Cast dino as the lead, and as a narrator who says "I", unless the script clearly describes someone else. Cast sophie as the female lead or romantic interest unless the script specifies someone else. Prefer the first ones listed. Otherwise take the closest and add the character to `missing`. One id per character throughout.',
    (props.length
      ? 'PROPS: ' + line(props) + '. Prefer these: set `prop` and leave `parts` empty. `text` is what a note, sign or screen says, else "". For anything else set `prop` to "custom" and build it'
      : 'Build `objects`') +
      ' from 1 to 8 colored parts (hex colors). `where` is a character id to start in their hand, an object id' +
      (places.some((p) => p.surfaces?.length) ? ' or a surface of the place' : '') +
      ' to stand on top of it, or "" to stand on the ground at `at` [x, z] in `place`. Part `at` is [x, y, z] of the center of its base; `size` is [width, height, depth].',
    'Real sizes: a character is 3 tall with a hand 0.45 wide and a head 0.7 wide. Cup 0.3, phone 0.3 by 0.6, note 0.45 by 0.4, apple 0.3, book 0.5 by 0.65, table 1.1 high, door 3.6. Anything held must fit a hand.',
  ],
  // Fields at the top of the plan.
  fields: ({ models, props }) => ({
    characters: z.array(
      z.strictObject({ id: z.string(), model: z.enum(models.map((m) => m.id)), color: z.enum(colors) }),
    ),
    objects: z.array(
      z.strictObject({
        id: z.string(),
        ...(props.length ? { prop: z.enum([CUSTOM, ...props.map((p) => p.id)]), text: z.string() } : {}),
        where: z.string(),
        place: z.string(),
        at: z.array(number),
        parts: z.array(
          z.strictObject({
            shape: z.enum(['box', 'sphere', 'cylinder']),
            color: z.string(),
            size: z.array(number),
            at: z.array(number),
          }),
        ),
      }),
    ),
  }),

  // Saved entries the project needs to carry.
  carries(raw, offer) {
    const used = new Set([...raw.characters.map((c) => c.model), ...raw.objects.map((o) => o.prop)]);
    return [...offer.models, ...offer.props].flatMap((x) => (x.item && used.has(x.id) ? [x.item] : []));
  },

  cast(raw, names) {
    return raw
      .filter((c, i) => raw.findIndex((x) => x.id === c.id) === i)
      .slice(0, 24)
      .map((c) => ({ id: names.add(c.id), model: c.model, color: c.color }));
  },

  // `carried` holds the plan ids of everything that is ever in a hand.
  objects(raw, { offer, names, people, places, carried }) {
    const known = new Map(offer.props.map((p) => [p.id, p]));
    const list = raw
      .filter((o, i) => !names.has(o.id) && raw.findIndex((x) => x.id === o.id) === i)
      .filter((o) => o.parts.length || known.has(o.prop))
      .slice(0, 64)
      .map((o) => {
        const prop = known.get(o.prop);
        const id = names.add(o.id);
        // `parts` is kept for measuring; `drawn` goes into the project.
        if (prop) return { id, raw: o, parts: prop.parts, drawn: written(prop, o.text) };
        const made = o.parts.slice(0, 16).map(part);
        const parts = carried.has(o.id) || people.has(names.get(o.where)) ? handSized(made) : made;
        return { id, raw: o, parts, drawn: { parts } };
      });
    const placed = new Map();
    function place(o) {
      if (placed.has(o.id)) return placed.get(o.id);
      const { where, at } = o.raw;
      const [x = 0, z = 0] = at;
      const location = places.has(o.raw.place) ? o.raw.place : [...places][0];
      const ground = [clamp(x, -8, 8), 0, clamp(z, -12, 3)];
      placed.set(o.id, { location, at: ground }); // stops two objects standing on each other
      const rest = surfaceIn(offer, location, where);
      if (rest) placed.set(o.id, { location, at: rest.at });
      const target = names.get(where);
      const under = list.find((b) => b.id === target && b !== o);
      if (people.has(target)) placed.set(o.id, { location, holder: target });
      else if (under) {
        const base = place(under);
        if (base.at) placed.set(o.id, { location: base.location, at: onTop(under.parts, base.at, at.length > 1 && ground) });
      }
      return placed.get(o.id);
    }
    return list.map((o) => ({ id: o.id, ...place(o), parts: o.parts, drawn: o.drawn }));
  },
};

function part(p) {
  const [w = 0.3, h = 0.3, d = 0.3] = p.size;
  const [x = 0, y = 0, z = 0] = p.at;
  return {
    shape: p.shape,
    color: hex(p.color),
    size: [w, h, d].map((v) => clamp(v, 0.02, 12)),
    at: [clamp(x, -8, 8), clamp(y, -1, 12), clamp(z, -8, 8)],
  };
}
const written = ({ id }, text) => ({ prop: id, ...(text.trim() ? { text: text.trim().slice(0, 120) } : {}) });

function bounds(parts) {
  const low = [0, 1, 2].map((i) => Math.min(...parts.map((p) => p.at[i] - (i === 1 ? 0 : p.size[i] / 2))));
  const high = [0, 1, 2].map((i) => Math.max(...parts.map((p) => p.at[i] + (i === 1 ? p.size[i] : p.size[i] / 2))));
  return { low, high };
}
const round = (v) => Math.round(v * 1000) / 1000;
// Models like to draw a cup the size of a head. Shrink anything carried until it
// fits a hand; long thin things such as an umbrella may stay long.
export function handSized(parts) {
  const { low, high } = bounds(parts);
  const [least, middle, most] = high.map((v, i) => v - low[i]).sort((a, b) => a - b);
  const k = Math.min(1, 1.1 / most, 0.5 / middle, 0.4 / least);
  if (k === 1) return parts;
  return parts.map((p) => ({ ...p, size: p.size.map((v) => Math.max(0.01, round(v * k))), at: p.at.map((v) => round(v * k)) }));
}
// A point on top of an object, inside its edges. Without `wanted`, the middle.
export function onTop(parts, [x, y, z], wanted) {
  const { low, high } = bounds(parts);
  const inside = (i, base) => (wanted ? clamp(wanted[i] - base, low[i] * 0.8, high[i] * 0.8) : (low[i] + high[i]) / 2);
  const [px, pz] = [inside(0, x), inside(2, z)];
  // The surface under that point, so nothing floats level with a chair's back.
  const below = parts.filter(
    (p) => Math.abs(px - p.at[0]) <= p.size[0] / 2 && Math.abs(pz - p.at[2]) <= p.size[2] / 2,
  );
  const top = Math.max(...(below.length ? below : parts).map((p) => p.at[1] + p.size[1]));
  return [x + px, y + top, z + pz].map(round);
}
