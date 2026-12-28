import type { z } from 'zod';
import { outlook } from './data/outlook.ts';
import type { Placed, PlacedInput } from './parts/index.ts';
import { hash, random, type Random } from './random.ts';
import { grounds, requestSchema, rooms, styles, type contents, type PlaceRequest } from './request.ts';
import { placeSchema, type Place, type PlaceInput } from './schema.ts';
import { BUDGET, intrudes, measure, stage } from './stage.ts';
export { grounds, rooms, styles } from './request.ts';

// Builds a new place from a short request. The same request always gives the
// same place, so a location in a story stays identical on every visit.

type Item = (typeof contents)[number];

const looks = {
  cozy: { walls: ['#e6d3ad', '#d9b48f', '#b9c4a6'], wainscot: '#f1e8d4', wood: ['#a9713f', '#8a5a35'], accent: ['#b8473f', '#d08a3c', '#43788a'], floor: '#a86f3f', trim: '#f7f1e3', finish: 'plaster' },
  modern: { walls: ['#e9ebe8', '#cdd6d8', '#dcd8cf'], wainscot: undefined, wood: ['#d2b48a', '#c4a173'], accent: ['#2f6f8f', '#e0a03c', '#4d8a76'], floor: '#cfa877', trim: '#ffffff', finish: 'paint' },
  old: { walls: ['#a9b48f', '#c79a78', '#8f9fa3'], wainscot: '#6b4327', wood: ['#5e3821', '#6b4327'], accent: ['#7a2f38', '#2f4f5e', '#8a6a2f'], floor: '#7d4f2e', trim: '#6b4327', finish: 'paper' },
  bright: { walls: ['#f3d27a', '#8fd0c8', '#f2b3a0'], wainscot: '#ffffff', wood: ['#e0b878', '#f1ece0'], accent: ['#e0574f', '#3e8fc0', '#5fae62'], floor: '#d9a865', trim: '#ffffff', finish: 'plaster' },
  dark: { walls: ['#3f4a5c', '#4a3f52', '#3c4f4b'], wainscot: '#2b2f3a', wood: ['#4a2f20', '#3a2a22'], accent: ['#a33b46', '#5b6fb0', '#c08a3c'], floor: '#5e3f2a', trim: '#2b2f3a', finish: 'plaster' },
} as const;
type Look = { wall: string; wainscot?: string; wood: string; accent: string; second: string; floor: string; trim: string; finish: 'plaster' | 'paint' | 'paper' };

const defaults: Record<(typeof rooms)[number], Item[]> = {
  bedroom: ['bed', 'nightstand', 'window', 'wardrobe', 'desk', 'bookshelf', 'poster', 'poster', 'rug', 'plant'],
  living_room: ['sofa', 'picture', 'floor_lamp', 'window', 'bookshelf', 'tv', 'armchair', 'picture', 'rug', 'plant'],
  kitchen: ['kitchen_units', 'fridge', 'window', 'table', 'pendant_lamps', 'clock', 'plant'],
  dining_room: ['cabinet', 'picture', 'window', 'table', 'pendant_lamps', 'picture', 'plant', 'rug'],
  office: ['computer_desk', 'window', 'bookshelf', 'cabinet', 'whiteboard', 'plant', 'clock', 'ceiling_panels', 'picture', 'bin'],
  library: ['bookshelf', 'bookshelf', 'bookshelf', 'bookshelf', 'window', 'table', 'table', 'pendant_lamps', 'clock', 'bookshelf'],
  shop: ['counter', 'sign', 'goods_shelf', 'goods_shelf', 'goods_shelf', 'goods_shelf', 'window', 'pendant_lamps', 'plant'],
  cafe: ['counter', 'menu', 'wall_shelf', 'round_table', 'round_table', 'window', 'pendant_lamps', 'plant', 'picture'],
  classroom: ['chalkboard', 'school_desks', 'window', 'window', 'bookshelf', 'notice_board', 'clock', 'ceiling_panels', 'poster'],
  canteen: ['counter', 'menu', 'table', 'table', 'table', 'window', 'ceiling_panels', 'poster', 'clock', 'bin'],
  hallway: ['lockers', 'clock', 'notice_board', 'poster', 'ceiling_panels', 'bin', 'window'],
  clinic: ['bed', 'cabinet', 'window', 'whiteboard', 'poster', 'desk', 'clock', 'ceiling_panels', 'plant'],
  storeroom: ['goods_shelf', 'goods_shelf', 'goods_shelf', 'cabinet', 'ceiling_panels', 'bin'],
};
const hard = new Set(['cafe', 'canteen', 'clinic', 'classroom', 'hallway', 'kitchen', 'shop', 'storeroom']);

// Against a wall: how wide and deep it is, whether it also fills the upper wall
// (tall) or hangs only there (high), and how to draw it.
type Fit = { w: number; d: number; tall?: boolean; high?: boolean; make: (look: Look, r: Random, n: number) => Omit<PlacedInput, 'at'> & { lift?: number } };
const against: Partial<Record<Item, Fit>> = {
  bed: { w: 3.1, d: 4.5, make: (l) => ({ part: 'bed', frame: l.wood, cover: l.accent, width: 2.7, throw: l.second }) },
  nightstand: { w: 1.3, d: 1, make: (l) => ({ part: 'nightstand', color: l.wood, things: ['books'] }) },
  wardrobe: { w: 2.8, d: 1.4, tall: true, make: (l) => ({ part: 'wardrobe', color: l.wood }) },
  sofa: { w: 4.2, d: 2, make: (l) => ({ part: 'sofa', color: l.accent, cushions: l.second }) },
  armchair: { w: 2.2, d: 2, make: (l) => ({ part: 'sofa', width: 2, color: l.second, cushions: l.accent }) },
  tv: { w: 3.4, d: 1.2, make: (l) => ({ part: 'tv', width: 2.6, color: l.wood }) },
  bookshelf: { w: 2.8, d: 0.8, tall: true, make: (l, r) => ({ part: 'bookshelf', width: 2.7, height: r.pick([3.8, 4.2]), color: l.wood, things: ['globe', 'trophy', 'plant'] }) },
  goods_shelf: { w: 2.8, d: 0.8, tall: true, make: (l) => ({ part: 'bookshelf', width: 2.7, height: 3.6, color: l.wood, goods: true, fill: 0.88 }) },
  desk: { w: 2.8, d: 1.7, make: (l) => ({ part: 'desk', style: 'office', width: 2.6, color: l.wood, things: ['papers', 'pencils', 'mug'] }) },
  computer_desk: { w: 3.2, d: 1.7, make: (l) => ({ part: 'desk', style: 'office', width: 3, color: l.wood, things: ['monitor', 'papers', 'mug'] }) },
  cabinet: { w: 2.7, d: 1.1, make: (l, r) => ({ part: 'cabinet', width: 2.6, color: l.wood, doors: r.chance(0.5), things: ['flowers', 'books', 'jar'] }) },
  kitchen_units: { w: 6.6, d: 1.3, make: (l) => ({ part: 'kitchen', width: 6.6, color: l.accent, sink: -0.9, cooker: 1.7, gap: 2.5 }) },
  fridge: { w: 1.8, d: 1.4, tall: true, make: () => ({ part: 'fridge' }) },
  lockers: { w: 6.4, d: 1.1, tall: true, make: (l) => ({ part: 'lockers', count: 6, color: l.accent }) },
  counter: { w: 6.2, d: 1.4, make: (l) => ({ part: 'counter', width: 6, color: l.wood, panel: l.accent }) },
  mirror: { w: 1.6, d: 0.3, tall: true, make: (l) => ({ part: 'mirror', color: l.wood }) },
  radiator: { w: 2.4, d: 0.4, make: () => ({ part: 'radiator' }) },
  plant: { w: 1.4, d: 1.4, make: (l, r) => ({ part: 'plant', height: r.between(2, 3) }) },
  floor_lamp: { w: 1.2, d: 1.2, make: () => ({ part: 'lamp', kind: 'floor' }) },
  bin: { w: 1, d: 1, make: () => ({ part: 'bin' }) },
  picture: { w: 1.7, d: 0.1, high: true, make: (l, r) => ({ part: 'picture', theme: r.pick(['mountain', 'sea', 'flower', 'abstract', 'cat'] as const), size: [1.5, 1.3], frame: l.wood }) },
  poster: { w: 1.5, d: 0.1, high: true, make: (l, r, n) => ({ part: 'picture', theme: (['space', 'music', 'sport', 'science', 'map'] as const)[(n + r.int(0, 4)) % 5], size: [1.25, 1.6] }) },
  notice_board: { w: 3, d: 0.1, high: true, make: () => ({ part: 'notice_board', size: [2.8, 1.7] }) },
  chalkboard: { w: 5.6, d: 0.2, high: true, make: () => ({ part: 'board', size: [5.2, 2.2], title: 'GOOD MORNING', lines: ['1. read quietly', '2. draw a map', '3. tidy up'], lift: -0.35 }) },
  whiteboard: { w: 3.8, d: 0.2, high: true, make: () => ({ part: 'board', style: 'white', size: [3.5, 1.8], title: 'PLAN', lines: ['call Sam', 'finish the poster', 'cake at four'] }) },
  menu: { w: 4.2, d: 0.2, high: true, make: (l, r, n) => ({ part: 'board', style: 'menu', size: [4, 1.5], title: 'MENU', lines: ['leek soup  3    flatbread  2', 'pear tart  4    cocoa  2'], seed: n, lift: 0.5 }) },
  clock: { w: 1.1, d: 0.1, high: true, make: (l, r) => ({ part: 'clock', radius: 0.42, hour: r.int(1, 12), minute: r.int(0, 11) * 5, lift: 0.75 }) },
  sign: { w: 4, d: 0.2, high: true, make: (l) => ({ part: 'sign', size: [3.8, 0.9], paper: l.accent, frame: l.wood, text: 'OPEN', lift: 0.8 }) },
  wall_shelf: { w: 2.4, d: 0.5, high: true, make: (l) => ({ part: 'shelf', width: 2.2, color: l.wood, things: ['jar', 'plant', 'mug', 'bottle'] }) },
  string_lights: { w: 0, d: 0, high: true, make: () => ({ part: 'lamp', kind: 'string', size: 1.7, lift: 1.4 }) },
};
type Side = 'north' | 'east' | 'west' | 'south';

function room(q: z.infer<typeof requestSchema>, r: Random): Partial<PlaceInput> {
  const kind = q.kind as (typeof rooms)[number],
    base = looks[q.style];
  const accent = r.pick(base.accent);
  const look: Look = { wall: r.pick(base.walls), wainscot: base.wainscot, wood: r.pick(base.wood), accent, second: r.pick(base.accent.filter((c) => c !== accent)), floor: base.floor, trim: base.trim, finish: base.finish };
  const step = { small: 0, medium: 1, large: 2 }[q.size],
    wants = [...defaults[kind], ...q.contents].filter((c) => !q.without.includes(c));
  const W = 11.5 + step * 2,
    back = 6 + step * 1.3 + (wants.includes('bed') ? 1.2 : 0) + (wants.includes('counter') ? 1.4 : 0) + (kind === 'classroom' ? 4 : 0),
    front = 5,
    H = 5.3 + step * 0.25,
    D = back + front,
    mid = (front - back) / 2;
  const parts: PlacedInput[] = [],
    openings: Record<Side, object[]> = { north: [], south: [], east: [], west: [] };
  const wide = { north: W, south: W, east: D, west: D };
  // Taken stretches of each wall, low and high.
  const taken: Record<Side, [number, number, 'low' | 'high'][]> = { north: [], south: [], east: [], west: [] };
  const claim = (side: Side, w: number, bands: ('low' | 'high')[], want: number, room = wide[side]) => {
    for (let k = 0; k < 60; k++) {
      const x = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.25;
      if (Math.abs(x) + w / 2 > room / 2 - 0.25) continue;
      if (taken[side].some(([a, b, band]) => bands.includes(band) && x + w / 2 > a && x - w / 2 < b)) continue;
      for (const band of bands) taken[side].push([x - w / 2, x + w / 2, band]);
      return x;
    }
    return null;
  };
  // From a position along a wall to a point in the room; `out` is how far from it.
  const spot = (side: Side, x: number, y: number, out: number): [number, number, number] =>
    side === 'north' ? [x, y, -back + out] : side === 'south' ? [-x, y, front - out] : side === 'east' ? [W / 2 - out, y, mid + x] : [-W / 2 + out, y, mid - x];
  const turns = { north: 0, south: 180, east: -90, west: 90 };
  const doorSide: Side = kind === 'hallway' ? 'north' : r.pick(['east', 'west'] as const);
  const door = claim(doorSide, 2.7, ['low', 'high'], kind === 'hallway' ? 4.6 : r.pick([-1, 1]) * D * 0.3);
  if (door !== null) openings[doorSide].push({ kind: 'door', x: door, w: 2.1, h: 3.7, color: look.wood, frame: look.trim });
  // Counters stand clear of the wall so someone can work behind them.
  const free = (side: Side, d: number) => (side === 'north' ? back - d > 2.7 : side === 'south' ? front - d > 3 : W / 2 - d > 2.75);
  const counts = new Map<string, number>();
  let upper = 0;
  // Boards and signs get the middle of the back wall, then furniture, then the rest.
  const turnOf = (c: Item) => (['chalkboard', 'menu', 'sign', 'whiteboard'].includes(c) ? 0 : against[c]?.high || c === 'window' ? 2 : 1);
  for (const item of [...wants].sort((a, b) => turnOf(a) - turnOf(b))) {
    const n = counts.get(item) ?? 0;
    counts.set(item, n + 1);
    const id = item + (n ? '_' + (n + 1) : '');
    if (item === 'window') {
      const order: Side[] = n ? ['west', 'east', 'south'] : ['north', 'west', 'east'];
      for (const side of order) {
        const x = claim(side, 2.7, ['high'], side === 'north' ? r.pick([-1.6, 1.6]) : 0);
        if (x === null) continue;
        openings[side].push({ kind: 'window', x, y: 1.95, w: 2.4, h: 2.3, frame: look.trim, bars: 2, ...(!hard.has(kind) && { curtains: look.second }) });
        if (side !== 'south') parts.push(...outlook(side, side === 'north' ? back : W / 2, side === 'north' ? x : mid));
        break;
      }
      continue;
    }
    const fit = against[item];
    if (fit) {
      // The first things go where the camera looks, later ones around the room.
      const order: Side[] = fit.high ? ['north', 'north', 'west', 'east'] : item === 'plant' || item === 'bin' ? ['north', 'east', 'west'] : n % 2 ? ['west', 'east', 'north', 'south'] : ['north', 'east', 'west', 'south'];
      for (const side of order) {
        const gap = item === 'counter' ? 2 : 0;
        if (!free(side, fit.d + gap) || (item === 'counter' && side !== 'north')) continue;
        const bands: ('low' | 'high')[] = fit.high ? ['high'] : fit.tall ? ['low', 'high'] : ['low'];
        const want = side === 'north' ? (item === 'plant' || item === 'bin' ? W / 2 - 1 : fit.high ? (upper % 2 ? 1 : -1) * Math.ceil(upper / 2) * 2 : item === 'bed' ? 1.2 : item === 'nightstand' ? -1 : counts.size === 1 || item === 'counter' ? 0 : r.pick([-2.4, 2.4])) : r.between(-2, 1);
        const x = fit.w ? claim(side, fit.w, bands, want) : 0;
        if (x === null) continue;
        if (fit.high && side === 'north') upper++;
        const { lift = 0, ...record } = fit.make(look, r, n);
        parts.push({ ...record, id, on: item === 'counter' ? 'main' : side, turn: turns[side], at: spot(side, x, fit.high ? 3.45 + lift : 0, fit.high ? 0.02 : fit.d / 2 + 0.1 + gap), seed: r.int(0, 999) } as PlacedInput);
        if (item === 'sign' && q.name) (parts.at(-1) as { text: string }).text = q.name;
        if ((item === 'desk' || item === 'computer_desk') && free(side, 3.2)) {
          // The sitter looks at the wall, so the desk turns its drawers inward.
          (parts.at(-1) as { turn: number }).turn = turns[side] + 180;
          parts.push({ part: 'chair', style: 'office', color: look.accent, id: id + '_chair', on: side, turn: turns[side] + 180, at: spot(side, x, 0, 2.35) });
        }
        break;
      }
    } else if (item === 'table' || item === 'round_table') {
      const spots: [number, number][] = [[-W / 2 + 2.1, -back / 2 + 0.4], [W / 2 - 2.1, 0.9], [W / 2 - 2.1, -back / 2 - 0.6], [-W / 2 + 2.1, 2.3]];
      const [x, at] = spots[n % 4];
      if (n >= 4 || Math.abs(x) < 3.6) continue;
      const round = item === 'round_table';
      parts.push({ part: 'table', id, round, size: round ? [1.8, 1.8] : [1.7, 2.6], color: look.wood, at: [x, 0, at], things: round ? ['mug', 'cake'] : [kind === 'library' ? 'books' : 'bowl'], seed: r.int(0, 999) });
      for (const s of [-1, 1]) if (round || Math.abs(x - 1.5) > 0) parts.push({ part: 'chair', id: id + (s < 0 ? '_seat_1' : '_seat_2'), color: look.wood, turn: s < 0 ? 0 : 180, at: [x, 0, at + s * (round ? 1.35 : 1.75)] });
    } else if (item === 'school_desks' && !n)
      for (const [j, at] of [-4.7, -6.9].entries())
        for (const [i, x] of [-W / 2 + 1.5, -W / 2 + 3.7, W / 2 - 3.7, W / 2 - 1.5].entries()) {
          parts.push({ part: 'desk', color: look.wood, at: [x, 0, at], turn: 180, things: r.chance(0.6) ? ['books'] : ['papers'], seed: r.int(0, 999) });
          parts.push({ part: 'chair', style: 'school', color: i % 2 ? look.accent : look.second, id: 'seat_' + (j * 4 + i + 1), at: [x, 0, at + 1.05], turn: 180 });
        }
    else if (item === 'rug') parts.push({ part: 'rug', size: [4.6, 3.6], color: look.accent, accent: '#ecdcb8', style: r.pick(['border', 'medallion', 'stripes'] as const), at: [0, 0, -0.6] });
    else if (item === 'pendant_lamps') for (const x of [-1.8, 1.8]) parts.push({ part: 'lamp', kind: 'pendant', on: 'top', color: look.second, drop: 1.2, at: [x, H, -back / 2 - 0.6] });
    else if (item === 'ceiling_panels') parts.push(...[-1, 1].map((s): PlacedInput => ({ part: 'lamp', kind: 'panel', on: 'top', light: '#fbfaf2', at: [s * W * 0.24, H, front - 2.5], repeat: { count: Math.max(2, Math.round(D / 4.2)), step: [0, 0, -4] } })));
    // Outdoor things are ignored in a room.
  }
  parts.unshift({
    part: 'room', at: [0, 0, mid], size: [W, H, D],
    floor: hard.has(kind) ? r.pick(['tile', 'terrazzo'] as const) : 'boards', floorColor: hard.has(kind) ? '#efe6d4' : look.floor,
    finish: look.finish, color: look.wall, wainscot: look.wainscot, wainscotHeight: 1.6, skirting: look.trim, cornice: look.trim,
    ceiling: wants.includes('ceiling_panels') ? 'panels' : q.style === 'old' || q.style === 'cozy' ? 'beams' : 'plain',
    ...openings,
  } as PlacedInput);
  return { indoor: true, haze: wants.includes('ceiling_panels') ? 3 : 1, mood: q.mood ?? (kind === 'bedroom' || kind === 'living_room' || q.style === 'dark' ? 'lamp' : wants.includes('ceiling_panels') ? 'corridor' : 'sunny'), parts };
}

// Half the width and depth of the wider outdoor things, foliage included.
const halves: Partial<Record<Item, [number, number]>> = { bench: [2.2, 1], blossom_tree: [6, 6], tree: [3.9, 3.9], autumn_tree: [4, 4], flowers: [1.4, 0.6], bush: [1.2, 1.1], market_stall: [2, 1.3], pond: [2.9, 2.9], table: [1.6, 0.9] };
function ground(q: z.infer<typeof requestSchema>, r: Random): Partial<PlaceInput> {
  const paints = { cozy: ['#d8cdb2', '#aebba4', '#c9a07e'], modern: ['#e4e6e2', '#b9c6cc', '#d0cbc0'], old: ['#a9987c', '#8f9a8a', '#b08a6a'], bright: ['#f0c96a', '#8fcfc4', '#f0a795'], dark: ['#7d8791', '#8a7a82', '#73827c'] }[q.style];
  const roofs = q.style === 'bright' ? ['#c25a42', '#3f7f86'] : ['#565560', '#6a4a44', '#4f5a66'];
  const reach = { small: 28, medium: 40, large: 54 }[q.size];
  const wants = q.contents.filter((c) => !q.without.includes(c)),
    has = (c: Item) => wants.includes(c);
  const parts: PlacedInput[] = [],
    lawn = (at: [number, number, number], size: [number, number]): PlacedInput => ({ part: 'floor', surface: 'grass', color: '#7fae4f', at, size });
  const goods = ['bakery', 'books', 'florist', 'clothes', 'boxes'] as const,
    names = ['BAKERY', 'BOOKS', 'FLOWERS', 'CLOTHES', 'CORNER STORE'];
  const house = (x: number, z: number, turn: number, i: number): PlacedInput => ({
    part: 'house', at: [x, 0, z], turn, seed: i, width: 9, floors: r.chance(0.75) ? 2 : 3, wall: q.style === 'old' ? r.pick(['brick', 'stone'] as const) : r.pick(['siding', 'plaster', 'brick'] as const),
    color: r.pick(paints), roof: r.pick(roofs), door: r.pick(['#a02c33', '#2d5a6b', '#2f6b4f', '#d29a35']), porch: r.pick(['hood', 'portico', 'none'] as const), boxes: r.chance(0.4), bay: r.chance(0.3), ...(r.chance(0.6) && { shutters: r.pick(['#29493c', '#7d3b36', '#2c3f58']) }),
  });
  const row = (z: number, turn: number, gap: number) => {
    for (let x = -reach; x <= reach; x += 9 + gap) parts.push(house(x + (turn ? 3 : 0), z, turn, Math.round(x + z * 7 + 500)));
  };
  const paved = q.kind === 'street' || q.kind === 'shopping_street';
  if (paved) {
    // People stand on the pavement with the row behind them and the road in front.
    parts.push(lawn([0, 0, -51.2], [260, 100]), lawn([0, 0, 66], [260, 100]), { part: 'road', at: [0, 0, 7.4], length: 260, width: 8, pavement: 4.4 });
    if (q.kind === 'shopping_street') {
      parts.push({ part: 'floor', surface: 'paving', color: '#c2bcb0', at: [0, 0.004, -3.4], size: [reach * 2 + 9, 6] });
      along(reach, 8.55, (x, i) => {
        const k = (((i + r.int(0, 1)) % 5) + 5) % 5;
        parts.push({ part: 'shop', at: [x, 0, -8.7], width: 8.5, floors: r.int(2, 3), goods: goods[k], name: q.name && Math.abs(x) < 4 ? q.name : names[k], color: r.pick(paints), wall: r.pick(['brick', 'plaster'] as const), front: r.pick(['#7c3b5e', '#2b5a4a', '#23405f', '#8a3a30', '#33313a']), awning: r.pick(['#d5718f', '#d8973a', '#3f7396', '#c8443c']), seed: i + 90 });
      });
    } else row(-11.5, 0, 2.4);
    row(24, 180, 2.4);
    row(-32, 0, 5);
    parts.push({ part: 'street_lamp', at: [4.6, 0, 2.2] }, { part: 'street_lamp', at: [-9.4, 0, 2.2] }, { part: 'street_lamp', at: [18.6, 0, 2.2] });
    parts.push({ part: 'car', at: [-9, -0.14, 5], color: r.pick(['#c8443c', '#3f7396', '#e6b13c']) }, { part: 'car', at: [9, -0.14, 9.8], turn: 180, color: '#e9e4d6', style: 'van' });
    if (q.kind === 'street') for (const x of [-6, 5.6, 17, -17]) parts.push({ part: 'bush', at: [x, 0, -5.6], size: 1.5, ...(r.chance(0.5) && { flowers: '#f0759a' }), seed: Math.round(x + 40) });
    if (has('crossing')) parts.push({ part: 'crossing', at: [0, 0, 7.4] });
  } else {
    const garden = q.kind === 'garden',
      back = garden ? -13 : -20;
    parts.push(lawn([0, 0, 0], [320, 320]));
    parts.push({ part: 'scatter', kind: 'grass', at: [0, 0, 0], size: [16, 15], density: 30, clear: garden ? [] : [[0, 2.6, 16, 2.4]] });
    if (!garden) parts.push({ part: 'path', at: [0, 0, 2.6], turn: 90, length: 80, width: 2.4 });
    parts.push({ part: 'fence', at: [0, 0, back + 6.5], length: 50, style: garden ? 'picket' : 'brick-iron', height: garden ? 1.5 : 2.4 });
    row(back - 4, 0, garden ? 9 : 2.8);
    row(38, 180, 3);
    for (const [i, [x, z]] of [[-6.5, -5.4], [7, -4.6], [-10, 5], [10.5, 6], [16, -3], [-16, -4], [3, 18], [-6, 21]].entries()) parts.push({ part: 'tree', at: [x, 0, z], height: r.between(6.5, 9), kind: r.pick(['round', 'tall'] as const), leaves: r.pick(['green', 'fresh'] as const), seed: i });
    for (const x of [-3.4, 3.6]) parts.push({ part: 'flowers', at: [x, 0, back + 7.6], size: [3, 1], seed: Math.round(x + 9) });
  }
  // Things asked for, from the middle of the view outward.
  const places: [number, number][] = paved ? [...((q.kind === 'street' ? [[-1.5, -4.1], [2.9, -4.3]] : []) as [number, number][]), [-4.9, -2.8], [4.9, -2.8], [-7, 0.6], [7, 0.4], [-11, -2.6], [11, -2.6], [-13, 0.6], [14, 0.6]] : [[0.4, -4.6], [-3.9, -3.4], [4.3, -3.2], [-6, 0.5], [6.4, 0.4], [-8.4, -3], [9, -3], [-9, 4]];
  let at = 0;
  for (const item of wants) {
    const make: Partial<Record<Item, PlacedInput>> = {
      bench: { part: 'bench', id: 'bench' + (at ? '_' + at : '') }, tree: { part: 'tree', height: 8 }, blossom_tree: { part: 'tree', kind: 'wide', leaves: 'blossom', height: 9.5 }, autumn_tree: { part: 'tree', leaves: 'autumn', height: 8.5 },
      flowers: { part: 'flowers', size: [2.6, 0.9], box: '#7a4a2b' }, bush: { part: 'bush', size: 1.7, flowers: '#f0759a' }, street_lamp: { part: 'street_lamp' }, market_stall: { part: 'market_stall', color: '#3f8a63' }, post_box: { part: 'post_box' }, bin: { part: 'bin' }, pond: { part: 'pond', radius: 2.4 }, stop_sign: { part: 'post_sign' },
      table: { part: 'table', things: ['bowl', 'mug'] }, plant: { part: 'plant' },
    };
    if (item === 'car') parts.push({ part: 'car', at: paved ? [3 + at * 6, -0.14, 5] : [9 + at * 6, 0, -8], color: r.pick(['#c8443c', '#4d8a66', '#7a4a8f']), seed: at });
    const record = make[item];
    if (!record || at >= places.length) continue;
    if (item === 'pond' && paved) continue;
    let [x, z] = places[at++];
    // Keep it out of the acting area: sideways on a pavement, back on grass.
    const [w, d] = halves[item] ?? [0.8, 0.8];
    if (z + d > -2.7 && Math.abs(x) - w < 2.7) {
      if (paved) x = (x < 0 ? -1 : 1) * (2.8 + w);
      else z = -2.8 - d;
    }
    parts.push({ ...record, at: [x, 0, z], seed: at } as PlacedInput);
  }
  for (const turn of [0, 90, 180, 270]) {
    const a = (turn * Math.PI) / 180;
    parts.push({ part: 'hills', at: [-Math.sin(a) * 110, -2, -Math.cos(a) * 110], turn, width: 260, height: 20, depth: 28, seed: turn });
  }
  return { indoor: false, haze: 2.4, mood: q.mood ?? (q.style === 'dark' ? 'overcast' : 'sunny'), parts };
}
function along(reach: number, step: number, use: (x: number, i: number) => void) {
  const n = Math.floor(reach / step);
  for (let i = -n; i <= n; i++) use(i * step, i);
}

// Move anything out of the acting area, or leave it out if it still does not fit,
// and leave out the last things asked for if the place is too detailed.
function tidy(place: Place): Place {
  for (let round = 0; round < 12; round++) {
    const { solids, buckets } = stage(place),
      heavy = measure({ buckets }).triangles > BUDGET;
    const bad = new Set(solids.filter(intrudes).map((s) => s.item));
    if (!bad.size && !heavy) break;
    const extra = heavy ? place.parts.findLastIndex((p) => ['tree', 'market_stall', 'bench', 'bookshelf', 'house'].includes(p.part)) : -1;
    place = {
      ...place,
      parts: place.parts.flatMap((p, i) => {
        if (i === extra || (bad.has(i) && (place.indoor || round > 3))) return [];
        return bad.has(i) ? [{ ...p, at: [p.at[0] + (p.at[0] < 0 ? -1.2 : 1.2), p.at[1], p.at[2]] as Placed['at'] }] : [p];
      }),
    };
  }
  return place;
}
export function generate(request: PlaceRequest): Place {
  const asked = requestSchema.parse(request),
    // The order of a list means nothing, so it must not change the place.
    q = { ...asked, contents: asked.contents.toSorted(), without: asked.without.toSorted() },
    key = hash(JSON.stringify(q)),
    r = random(key);
  const indoors = (rooms as readonly string[]).includes(q.kind);
  const label = q.kind.replace('_', ' ');
  return tidy(placeSchema.parse({
    id: 'new_' + q.kind + '_' + key.toString(36),
    name: q.name || label[0].toUpperCase() + label.slice(1),
    about: ('A ' + q.size + ', ' + q.style + ' ' + label + (q.contents.length ? ' with ' + q.contents.join(', ').replaceAll('_', ' ') : '')).slice(0, 200),
    spots: [
      { name: 'left', at: [-1.2, 0, 0], facing: 25 },
      { name: 'right', at: [1.2, 0, 0], facing: -25 },
      { name: 'back', at: [0, 0, -2.2], facing: 0 },
    ],
    ...(indoors ? room(q, r) : ground(q, r)),
  }));
}
