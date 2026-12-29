import { z } from 'zod';
import { builtIn, listItems } from '../../library/registry.ts';
import { screenKinds } from '../../library/schema.ts';
import { colors } from '../../timeline.ts';
import { surfaceIn } from './places.mjs';
import { clamp, hex, line } from './tools.mjs';

// Not offered: what comes with its place, a person who only crawls, and a laptop made
// for one story.
const apart = new Set(['sunspire_keep', 'laurel_estate', 'crawl_scout', 'trading_terminal', 'harbor_train']);
// What can be cast and handled, as { id, about } lists. A prop also has `parts`, to
// measure it. `item` is set on saved entries, which travel inside the project.
export function fromLibrary(library = builtIn) {
  const own = (i) => (builtIn.includes(i) ? {} : { item: i });
  const entry = (i) => ({ id: i.id, about: i.description.replace(/\.$/, ''), ...own(i) });
  return {
    models: [...listItems(library, 'character').map(entry), ...originals],
    props: listItems(library, 'prop').filter((i) => !apart.has(i.id)).map((i) => ({
      ...entry(i),
      // A model file is measured as one block.
      parts: i.model.type === 'parts' ? i.model.parts : [{ size: i.size, at: [0, 0, 0] }],
      ...(i.model.type === 'parts' && i.model.parts.some((p) => p.screen) ? { screen: true } : {}),
      ...(i.actions.includes('wear') ? { wear: true } : {}),
      ...(i.actions.includes('ride') ? { ride: true } : {}),
      ...(i.actions.includes('sit') && !i.actions.includes('rock') && i.size[0] < 2 ? { chair: true } : {}),
      ...(i.actions.includes('place-on') ? { desk: true } : {}),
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
const CUSTOM = 'custom',
  NONE = 'none';
// What a screen can show, and what its text holds. Parts are divided by |.
const shows = {
  chart: 'trading candlesticks, `text` the ticker',
  search: 'a web search: query | first result | more results',
  lesson: 'a video lesson, `text` its title',
  class: 'an online class or video call: who is in it, as character ids or names divided by |, "(muted)" after a name turns off that microphone',
  title: 'big words such as an advert: title | price',
  code: 'program code',
  messages: 'a chat, messages divided by |',
  page: 'a web page: heading | lines',
  meter: 'a fuel pump counter',
};
export const area = {
  prompt: ({ models, props, places, fresh }) => [
    'MODELS: ' +
      line(models) +
      '. Use a model the script names. Cast dino as the lead, and as a narrator who says "I", unless the script clearly describes someone else. Cast sophie as the female lead or romantic interest unless the script specifies someone else. Prefer the first ones listed. Otherwise take the closest and add the character to `missing`. One id per character throughout.',
    ...(fresh?.length ? ['MADE FOR THIS SCRIPT: ' + fresh.join(', ') + '. Each stands for something the script needs, so cast or place every one of them in the scenes that call for it.'] : []),
    (props.length
      ? 'PROPS: ' + line(props) + '. Never build something listed here: set `prop` and leave `parts` empty. `text` is what a note, sign or screen says, or the number on a pump, else "". `worn` true puts it on the neck, head or face of the character in `where`, from their first frame; use it for anything the script says someone is wearing, else false. When they only have it from some scene on, leave `where` and `at` empty and use the wear action there.' +
        (props.some((p) => p.ride) ? ' To ride: ' + props.filter((p) => p.ride).map((p) => p.id).join(', ') + '. Its rider is on it from the start when `where` names them, or gets on with wear, and then travels with walk_to or run_to and gets off with put.' : '') +
        ' Things on a tray in a hand have the tray as `where` and are given away from it. For anything else set `prop` to "custom" and build it; its `text` is then written across the front of its largest box, so a sign, poster or banner always has its words there'
      : 'Build `objects`') +
      ' from 1 to 8 colored parts (hex colors). `where` is a character id to start in their hand, an object id' +
      (places.some((p) => p.surfaces?.length) ? ' or a surface of the place' : '') +
      ' to stand on top of it, or "" to stand on the ground at `at` [x, z] in `place`. Part `at` is [x, y, z] of the center of its base; `size` is [width, height, depth].',
    ...(props.some((p) => p.screen)
      ? [
          'SCREENS: ' +
            line(screenKinds.map((id) => ({ id, about: shows[id] }))) +
            '. Set `screen` for ' +
            props.filter((p) => p.screen).map((p) => p.id).join(', ') +
            '; else "none". Whatever the script puts on a screen (after "ON SCREEN", a search, a video title, a video call) goes word for word into the `text` of such a prop, and gets an insert of it. Use a separate prop for each thing shown. People in an online class are parts of its `text`, not standing in the room; one of them may still be the `speaker`.',
        ]
      : []),
    'Furniture belongs in rooms: never stand a table or a computer in a road. Give each group in a montage its own place, work and things.',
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
        ...(props.some((p) => p.screen) ? { screen: z.enum([NONE, ...screenKinds]) } : {}),
        where: z.string(),
        worn: z.boolean(),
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
  objects(given, { offer, names, people, places, carried }) {
    const known = new Map(offer.props.map((p) => [p.id, p]));
    // Something built although the library has it: "gold-chain-2" is a gold chain.
    const raw = given.map((o) => {
      if (known.has(o.prop)) return o;
      const id = o.id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-?\d*$/, '');
      const same = offer.props.find((p) => p.id === id || ((p.id.includes('-') || p.screen) && id.endsWith('-' + p.id)));
      return same ? { ...o, prop: same.id, parts: [] } : o;
    });
    const list = raw
      .filter((o, i) => !names.has(o.id) && raw.findIndex((x) => x.id === o.id) === i)
      .filter((o) => o.parts.length || known.has(o.prop))
      .slice(0, 64)
      .map((o) => {
        const prop = known.get(o.prop);
        const id = names.add(o.id);
        // `parts` is kept for measuring; `drawn` goes into the project.
        if (prop) return { id, raw: o, parts: prop.parts, drawn: written(prop, o) };
        const made = o.parts.slice(0, 16).map(part);
        const parts = carried.has(o.id) || people.has(names.get(o.where)) ? handSized(made) : made;
        return { id, raw: o, parts, drawn: { parts: lettered(parts, o.text) } };
      });
    // Jewelry on someone is worn, unless it changes hands later.
    const wears = (o) => o.raw.worn || known.get(o.raw.prop)?.ride || (known.get(o.raw.prop)?.wear && !carried.has(o.raw.id));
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
      if (people.has(target)) placed.set(o.id, { location, [wears(o) ? 'wornBy' : 'holder']: target });
      else if (under) {
        const base = place(under);
        // On a tray in someone's hand it is carried along.
        if (base.holder) placed.set(o.id, { location: base.location, holder: base.holder });
        if (base.at) placed.set(o.id, { location: base.location, at: onTop(under.parts, base.at, at.length > 1 && ground) });
      }
      return placed.get(o.id);
    }
    // A chair by a table faces it.
    const turned = (o) => {
      const { at, location } = place(o);
      if (!known.get(o.raw.prop)?.chair || !at) return {};
      const desks = list.filter((d) => known.get(d.raw.prop)?.desk && place(d).at && place(d).location === location).map((d) => place(d).at);
      const far = (d) => Math.hypot(d[0] - at[0], d[2] - at[2]);
      const [near] = desks.filter((d) => far(d) > 0.3 && far(d) < 2.2).sort((a, b) => far(a) - far(b));
      return near ? { facing: Math.round((Math.atan2(near[0] - at[0], near[2] - at[2]) * 180) / Math.PI) } : {};
    };
    // Something worn later is nowhere to be seen until then.
    const later = (o) => wears(o) && !o.raw.where && !o.raw.at.length;
    // The plan never said where it is.
    const loose = (o) => !wears(o) && !o.raw.where && !o.raw.at.length;
    return list.map((o) => ({ id: o.id, ...place(o), ...turned(o), parts: o.parts, drawn: o.drawn, ...(later(o) ? { later: true } : {}), ...(loose(o) ? { loose: true } : {}) }));
  },
};

// Words go on the box with the largest front, in ink that stands out from it.
function lettered(parts, text = '') {
  const words = text.trim().slice(0, 120);
  const front = (p) => (p.shape === 'box' ? p.size[0] * p.size[1] : 0);
  const board = parts.reduce((a, b) => (front(b) > front(a) ? b : a));
  if (!words || !front(board)) return parts;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(board.color.slice(i, i + 2), 16));
  const ink = 0.3 * r + 0.59 * g + 0.11 * b > 130 ? '#1d2029' : '#ffffff';
  return parts.map((p) => (p === board ? { ...p, text: words, ink } : p));
}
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
const written = ({ id, screen: has }, { text = '', screen = NONE }) => ({
  prop: id,
  ...(text.trim() ? { text: text.trim().slice(0, 120) } : {}),
  ...(has && screen !== NONE ? { screen } : {}),
});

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
