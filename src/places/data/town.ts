import { random } from '../random.ts';
import type { PlacedInput } from '../parts/index.ts';
import type { PlaceInput, SetInput } from '../schema.ts';

// One connected town around a square park. Main Road runs along x at z = 0 with
// houses and shops to its north. Three more roads close the square, and the
// school stands on its east side. Every outdoor place is a view of this set.
const r = random('town');
const WALK = 7.3; // from the middle of a road to the back of its pavement
const EAST = 34,
  SOUTH = 58;
const looks: Partial<Extract<PlacedInput, { part: 'house' }>>[] = [
  { wall: 'siding', color: '#aebba4', base: 'brick', baseColor: '#b07a5a', roof: '#565560', shutters: '#29493c', door: '#a02c33' },
  { wall: 'siding', color: '#d8cdb2', roof: '#6a4a44', shutters: '#7d3b36', door: '#2d5a6b' },
  { wall: 'brick', color: '#b5684a', roof: '#4c4f5a', door: '#2f6b4f', trim: '#f1ede2' },
  { wall: 'siding', color: '#9db4bd', base: 'stone', baseColor: '#c5bcab', roof: '#4f5563', shutters: '#2c3f58', door: '#d29a35' },
  { wall: 'plaster', color: '#eadfc6', base: 'brick', baseColor: '#a85f48', roof: '#8a4a3a', shutters: '#3c6357', door: '#7a3340' },
  { wall: 'siding', color: '#c9a7a0', roof: '#57525c', shutters: '#5a3a44', door: '#efe6d2' },
  { wall: 'stone', color: '#cfc6b4', roof: '#5a5f66', shutters: '#3d5a75', door: '#9c3b30' },
];
let next = 0;
// A row of houses side by side along x, fronts on z = 0 facing +z.
function row(from: number, to: number, place: (x: number) => { at: [number, number, number]; turn: number }, gap = 2.6) {
  const list: PlacedInput[] = [];
  for (let x = from; ; ) {
    const width = r.pick([8, 9, 9.5, 11]);
    if (x + width > to) break;
    const i = next++,
      { at, turn } = place(x + width / 2);
    list.push({
      part: 'house', at, turn, seed: i, width, depth: 8, floors: r.chance(0.8) ? 2 : 3,
      ...looks[i % looks.length],
      porch: r.pick(['hood', 'portico', 'hood', 'none'] as const), doorAt: r.pick(['left', 'middle', 'right'] as const),
      chimneys: r.int(1, 2), boxes: r.chance(0.4), bay: r.chance(0.35), dormers: r.chance(0.3) ? 2 : 0, roofHeight: r.between(2.8, 3.6),
    } as PlacedInput);
    x += width + gap;
  }
  return list;
}
const north = (z: number) => (x: number) => ({ at: [x, 0, z] as [number, number, number], turn: 0 });
const FRONT = -10; // where the north fronts stand
const shops: PlacedInput[] = [
  { name: 'ROSE & FERN', goods: 'florist', front: '#7c3b5e', awning: '#d5718f', color: '#b06a4e', width: 8.5 },
  { name: 'CORNER BAKERY', goods: 'bakery', front: '#2b5a4a', awning: '#d8973a', color: '#d9c9a8', wall: 'plaster', width: 9 },
  { name: 'PAGE TURNER BOOKS', goods: 'books', front: '#23405f', awning: '#3f7396', color: '#a65a42', width: 9.5 },
  { name: 'TOY BOX', goods: 'boxes', front: '#b5432f', awning: '#e8b43c', color: '#9fb2b8', wall: 'siding', width: 8 },
  { name: 'THREAD & CO', goods: 'clothes', front: '#33313a', awning: '#8a4a8f', color: '#ba7452', width: 9 },
].map(
  (() => {
    let x = 14;
    return (s, i) => {
      const at = x + s.width / 2;
      x += s.width + 0.05;
      return { part: 'shop', at: [at, 0, FRONT - 4], depth: 8, floors: 2 + (i % 2), seed: i, ...s } as PlacedInput;
    };
  })(),
);
const trees = (list: [number, number, number, ('round' | 'tall')?, ('green' | 'fresh' | 'autumn' | 'blossom' | 'dark')?][]): PlacedInput[] =>
  list.map(([x, z, height, kind = 'round', leaves = 'green'], i) => ({ part: 'tree', at: [x, 0, z], height, kind, leaves, seed: i }));
const road = { part: 'road', width: 8, pavement: 3 } as const;
const lawn = (x: number, z: number, w: number, d: number): PlacedInput => ({ part: 'floor', surface: 'grass', color: '#7fae4f', at: [x, 0, z], size: [w, d] });
// A narrow street with pavements, flat on the lawn.
const lane = (x: number, z: number, length: number, turn = 0): PlacedInput[] => [
  { part: 'floor', surface: 'paving', color: '#c2bcb0', at: [x, 0.012, z], turn, size: [length, 7.8] },
  { part: 'floor', surface: 'asphalt', color: '#7d858d', at: [x, 0.03, z], turn, size: [length, 5.2] },
  ...(turn ? [] : [{ part: 'floor', surface: 'paint', color: '#e8e6de', at: [x - length / 2 + 2, 0.045, z], size: [1.7, 0.2], repeat: { count: Math.min(60, Math.floor(length / 4)), step: [4, 0, 0] } } as PlacedInput]),
];
const car = (x: number, z: number, turn: number, color: string, style: 'small' | 'van' | 'saloon' = 'small'): PlacedInput => ({ part: 'car', at: [x, -0.14, z], turn, color, style });

export const town: SetInput = {
  id: 'town',
  parts: [
    // Ground, in blocks between the roads.
    lawn(0, -WALK - 100, 400, 200),
    lawn(0, (WALK + SOUTH - WALK) / 2, 2 * (EAST - WALK), SOUTH - 2 * WALK),
    lawn(EAST + WALK + 80, (SOUTH - 0) / 2, 160, SOUTH - 2 * WALK),
    lawn(-EAST - WALK - 80, (SOUTH - 0) / 2, 160, SOUTH - 2 * WALK),
    lawn(0, SOUTH + WALK + 80, 400, 160),
    // Roads. Side roads join through gaps in the kerbs.
    { ...road, length: 400, gaps: [[-EAST, 8, 'south'], [EAST, 8, 'south']] },
    { ...road, at: [0, 0, SOUTH], length: 400, gaps: [[-EAST, 8, 'north'], [EAST, 8, 'north']] },
    ...[-EAST, EAST].flatMap((x): PlacedInput[] => [
      { ...road, at: [x, 0, SOUTH / 2], turn: 90, length: SOUTH - 2 * WALK },
      { part: 'floor', surface: 'asphalt', color: '#7d858d', at: [x, -0.142, 5.65], size: [8, 3.4] },
      { part: 'floor', surface: 'asphalt', color: '#7d858d', at: [x, -0.142, SOUTH - 5.65], size: [8, 3.4] },
    ]),
    { part: 'crossing', at: [0, 0, 0] },
    { part: 'crossing', at: [EAST, 0, 29], turn: 90 },
    { part: 'beacon', at: [-3.6, 0, -4.9] },
    { part: 'beacon', at: [3.6, 0, 4.9] },
    { part: 'post_sign', text: 'STOP', at: [3.9, 0, -5.4], turn: 20 },
    { part: 'post_sign', shape: 'name', text: 'MAPLE ROAD', color: '#23514a', at: [-9, 0, -6.6], height: 3.4 },
    // Main Road: houses to the west, shops to the east.
    ...row(-96, 12, north(FRONT - 4)),
    { part: 'floor', surface: 'paving', color: '#c2bcb0', at: [36, 0.004, FRONT / 2 - WALK / 2], size: [44.4, 3] },
    ...shops,
    ...row(60, 110, north(FRONT - 4)),
    { part: 'hedge', at: [-9.6, 0, -7.95], length: 6, height: 0.95, depth: 0.7 },
    { part: 'hedge', at: [-20, 0, -7.95], length: 6.4, height: 0.95, depth: 0.7 },
    { part: 'fence', style: 'picket', at: [-31, 0, -7.7], length: 9, height: 1.2 },
    { part: 'flowers', at: [-4.4, 0, -9.2], size: [2.6, 0.9] },
    { part: 'flowers', at: [8.4, 0, -9.2], size: [2.8, 0.9] },
    { part: 'bush', at: [-12.9, 0, -9.1], size: 1.5, flowers: '#f0759a' },
    { part: 'bush', at: [4.4, 0, -9.2], size: 1.3 },
    { part: 'bush', at: [12.4, 0, -9.2], size: 1.5, flowers: '#f7d154' },
    { part: 'street_lamp', at: [-6.2, 0, -5], repeat: { count: 5, step: [-14, 0, 0] } },
    { part: 'street_lamp', at: [12.4, 0, -4.9], repeat: { count: 4, step: [14, 0, 0] } },
    { part: 'street_lamp', at: [15, 0, 5], repeat: { count: 2, step: [13, 0, 0] } },
    { part: 'street_lamp', at: [-21, 0, 5], repeat: { count: 2, step: [-13, 0, 0] } },
    { part: 'post_box', at: [13.5, 0, -5.4] },
    { part: 'bin', at: [28.6, 0, -4.9] },
    { part: 'easel', at: [28.2, 0, -7.2], title: 'JUST BAKED', lines: ['warm buns', 'hot cocoa', 'apple pie'], turn: 14 },
    { part: 'flowers', at: [16.8, 0, -9], size: [2.6, 0.7], box: '#7a4a2b' },
    { part: 'flowers', at: [37, 0, -9.1], size: [2.4, 0.6], box: '#7a4a2b' },
    { part: 'bench', at: [44, 0, -8.6], width: 3.4 },
    { part: 'bollard', at: [35, 0, -4.7], repeat: { count: 5, step: [2.9, 0, 0] } },
    { part: 'market_stall', at: [53, 0, -7.4], goods: 'fruit' },
    { part: 'bunting', at: [26.4, 5.25, -4.9], length: 28, sag: 1.1 },
    car(-17, -2.4, 0, '#c8443c'),
    car(10, -2.7, 0, '#d8a02f'),
    car(-27, 2.4, 180, '#e6b13c', 'saloon'),
    car(19.5, 2.4, 180, '#3f7396'),
    car(33, 2.4, 180, '#e9e4d6', 'van'),
    car(47, -2.4, 0, '#4d8a66', 'saloon'),
    car(EAST + 2.4, 14, 90, '#7a4a8f'),
    car(-EAST + 2.4, 32, 90, '#d8d5cc', 'saloon'),
    car(-EAST - 2.4, 16, -90, '#b5432f'),
    // Side and south rows look onto the park.
    ...row(8.5, 50, (z) => ({ at: [-EAST - 14, 0, z], turn: 90 })),
    ...row(-60, 60, (x) => ({ at: [x, 0, SOUTH + 14], turn: 180 })),
    { part: 'school', name: 'MAPLE ROAD SCHOOL', at: [EAST + 27, 0, 29], turn: -90, width: 36 },
    { part: 'path', at: [EAST + WALK + 5.6, 0, 29], turn: 90, width: 9, length: 11.4 },
    { part: 'fence', style: 'brick-iron', at: [EAST + 8.1, 0, 16], turn: 90, length: 16 },
    { part: 'fence', style: 'brick-iron', at: [EAST + 8.1, 0, 42], turn: 90, length: 16 },
    { part: 'flowers', at: [EAST + 17.6, 0, 20], size: [1.2, 8] },
    { part: 'flowers', at: [EAST + 17.6, 0, 38], size: [1.2, 8] },
    { part: 'bench', at: [EAST + 13, 0, 20.5], turn: 0 },
    // The park.
    { part: 'fence', style: 'brick-iron', at: [-14.4, 0, 8.3], length: 23.4 },
    { part: 'fence', style: 'brick-iron', at: [14.4, 0, 8.3], length: 23.4 },
    { part: 'gate', at: [0, 0, 8.3], text: 'MAPLE PARK' },
    { part: 'fence', at: [-26, 0, 29], turn: 90, length: 41 },
    { part: 'fence', at: [26, 0, 18], turn: 90, length: 19 },
    { part: 'fence', at: [26, 0, 40.5], turn: 90, length: 18 },
    { part: 'fence', at: [0, 0, 49.8], length: 52 },
    { part: 'path', at: [0, 0, 28.6], length: 41, width: 3 },
    { part: 'path', at: [0, 0.004, 29], turn: 90, length: 52, width: 3, edge: false },
    { part: 'tree', kind: 'wide', leaves: 'blossom', at: [-12, 0, 12.6], height: 10.5, seed: 4 },
    { part: 'scatter', kind: 'grass', at: [-12, 0, 18.4], size: [17, 16], density: 30, clear: [[12, 0, 4, 40]] },
    { part: 'scatter', kind: 'petals', at: [-12, 0, 18], size: [17, 14], density: 1.7 },
    { part: 'scatter', kind: 'grass', at: [13, 0, 18], size: [19, 14], density: 28, clear: [[0, -2.4, 40, 2.6]] },
    { part: 'scatter', kind: 'leaves', at: [13.5, 0, 16], size: [14, 11], density: 0.5, colors: ['#e0902f', '#c9543a', '#efc14a'] },
    { part: 'bench', at: [13, 0, 12.4], id: 'bench' },
    { part: 'path', at: [13, 0, 15.6], turn: 90, length: 23, width: 2.4 },
    { part: 'street_lamp', at: [16.8, 0, 12.6] },
    { part: 'bin', at: [9.8, 0, 12.4] },
    { part: 'street_lamp', at: [-2.4, 0, 20] },
    { part: 'street_lamp', at: [2.4, 0, 36] },
    { part: 'bench', at: [-3.6, 0, 32], turn: 90 },
    { part: 'bench', at: [-17.5, 0, 24.5], turn: 150 },
    { part: 'pond', at: [13, 0, 38], radius: 5 },
    ...trees([
      [20.5, 10.8, 9, 'round', 'autumn'], [7, 11, 7.5, 'tall', 'fresh'], [22, 22, 8.5], [5.5, 34, 8, 'round', 'blossom'], [-21, 12, 8.5, 'round', 'fresh'],
      [-22.5, 24, 9], [-20, 41, 8, 'round', 'autumn'], [-7, 42, 9.5], [21, 45, 9, 'tall', 'fresh'], [-17.5, 33.5, 8, 'tall'], [9, 46, 8],
    ]),
    { part: 'bush', at: [-3, 0, 10], size: 1.6, flowers: '#ffffff' },
    { part: 'bush', at: [3.4, 0, 10.2], size: 1.5 },
    { part: 'bush', at: [-7.4, 0, 9.9], size: 1.7 },
    { part: 'bush', at: [-17.4, 0, 10], size: 1.8, flowers: '#f0759a' },
    { part: 'flowers', at: [-2.7, 0, 25.6], size: [1.4, 3] },
    { part: 'flowers', at: [2.7, 0, 25.6], size: [1.4, 3] },
    // Street and garden trees.
    ...trees([
      [-14.6, -9, 7, 'tall', 'fresh'], [12.6, -8.6, 6.6, 'tall', 'fresh'], [-26, -9, 7.5, 'tall', 'green'], [-38, -9, 8, 'tall', 'fresh'], [58.6, -9, 7.5, 'tall', 'fresh'],
      [-40.5, 12, 7, 'tall', 'green'], [-40.5, 36, 7.5, 'tall', 'fresh'], [46, 15, 8, 'round', 'fresh'], [46, 43, 8, 'round', 'green'], [-20, 66, 7.5, 'tall'], [10, 66, 8, 'tall', 'fresh'], [36, 66, 7.5, 'tall'],
    ]),
    // Behind the first rows: more roofs, woods and hills.
    { part: 'tower', at: [-22, 0, -39] },
    // Quiet streets between the rows, laid on the lawn, with trees along them.
    ...lane(0, -23, 190), ...lane(0, -45.4, 170), ...lane(0, SOUTH + 25, 160), ...lane(-EAST - 24, 32, 74, 90),
    ...[-23, -45.4, SOUTH + 25].flatMap((z, i): PlacedInput[] => [
      { part: 'tree', at: [-66 + i * 5, 0.1, z - 3.4], height: 5.2, kind: 'tall', leaves: i % 2 ? 'fresh' : 'green', repeat: { count: 5, step: [31, 0, 0] }, seed: 30 + i },
      { ...car(-30 + i * 23, z + 1.2, 180, ['#d8a02f', '#3f7396', '#b5432f'][i]), at: [-30 + i * 23, 0.01, z + 1.2] },
    ]),
    ...row(-74, 78, north(-32), 5),
    ...row(-60, 66, north(-54), 8),
    ...row(-52, 60, (x) => ({ at: [x, 0, SOUTH + 36], turn: 180 }), 6),
    ...row(8, 56, (z) => ({ at: [-EAST - 34, 0, z], turn: 90 }), 5),
    ...row(-10, 60, (z) => ({ at: [EAST + 52, 0, z], turn: -90 }), 6),
    ...Array.from({ length: 46 }, (_, i): PlacedInput => {
      const a = (i / 46) * Math.PI * 2,
        d = r.between(68, 104);
      return { part: 'tree', at: [Math.sin(a) * d * 1.05, 0, 26 - Math.cos(a) * d], height: r.between(7, 12), kind: r.pick(['round', 'pine', 'round', 'tall'] as const), leaves: r.pick(['green', 'dark', 'fresh'] as const), seed: i + 60 };
    }),
    ...[0, 90, 180, 270].map((turn): PlacedInput => {
      const a = (turn * Math.PI) / 180;
      return { part: 'hills', at: [-Math.sin(a) * 150, -2, 26 - Math.cos(a) * 150], turn, width: 330, height: 26, depth: 34, count: 6, seed: turn };
    }),
  ],
};

// The same streets with somebody at most windows, for flying past them.
export const busyTown: SetInput = {
  id: 'busy_town',
  parts: town.parts.flatMap((p): PlacedInput[] => (p.part === 'house' ? [{ ...p, people: 0.78, lit: 0.95 }] : (p.part === 'post_sign' && p.text === 'MAPLE ROAD') || (p.part === 'tree' && p.at![1] === 0 && Math.abs(p.at![2] + 8.8) < 0.5) ? [] : [p])),
};

export const outdoors: PlaceInput[] = [
  {
    id: 'street_windows', name: 'Street, people at windows', about: 'The town street at dusk with people in the windows of the houses, lit by price charts on their screens. Made for the fly camera',
    indoor: false, mood: 'lamp', haze: 3,
    view: { set: 'busy_town', at: [-13, 0, -4.4], turn: -20, detail: 21, reach: 85 },
    spots: [
      { name: 'pavement_left', at: [-1.2, 0, 0], facing: 25 },
      { name: 'pavement_right', at: [1.2, 0, 0], facing: -25 },
    ],
  },
  {
    id: 'street', name: 'Town street', about: 'A sunny town road with a striped crossing, houses with gardens and parked cars',
    indoor: false, mood: 'sunny', haze: 2.4,
    view: { set: 'town', at: [0, -0.14, -1.7], turn: -65, detail: 19 },
    spots: [
      { name: 'crossing_left', at: [-1.2, 0, 0], facing: 30 },
      { name: 'crossing_right', at: [1.2, 0, 0], facing: -30 },
      { name: 'far_kerb', at: [-1, 0, -2.4], facing: 0 },
    ],
  },
  {
    id: 'shops', name: 'Shopping street', about: 'A row of small shops with awnings and lit windows: florist, bakery, bookshop, toys, clothes',
    indoor: false, mood: 'sunny', haze: 2.4,
    view: { set: 'town', at: [22, 0, -4.8], turn: -52 },
    spots: [
      { name: 'pavement_left', at: [-1.1, 0, 0], facing: 25 },
      { name: 'pavement_right', at: [1.1, 0, 0], facing: -25 },
    ],
  },
  {
    id: 'park', name: 'Maple Park', about: 'A park lawn under a huge pink blossom tree, with railings and the town houses behind',
    indoor: false, mood: 'sunny', haze: 2.4,
    view: { set: 'town', at: [-12, 0, 18.8], turn: 0 },
    spots: [
      { name: 'under_tree_left', at: [-1.3, 0, 0], facing: 40 },
      { name: 'under_tree_right', at: [1.3, 0, 0], facing: -40 },
      { name: 'by_trunk', at: [1.5, 0, -2.6], facing: 0 },
    ],
  },
  {
    id: 'park_bench', name: 'Park bench', about: 'A bench beside a path in the park, autumn leaves on the grass, railings and houses behind',
    indoor: false, mood: 'sunny', haze: 2.4,
    view: { set: 'town', at: [13, 0, 15.9], turn: 0 },
    spots: [
      { name: 'path_left', at: [-1.2, 0, 0], facing: 30 },
      { name: 'path_right', at: [1.2, 0, 0], facing: -30 },
    ],
  },
  {
    id: 'school_front', name: 'School entrance', about: 'The front steps of a brick school with a clock and its name over the doors',
    indoor: false, mood: 'sunny', haze: 2.4,
    view: { set: 'town', at: [43.8, 0.01, 29], turn: -90 },
    spots: [
      { name: 'steps_left', at: [-1.2, 0, 0], facing: 30 },
      { name: 'steps_right', at: [1.2, 0, 0], facing: -30 },
    ],
  },
  {
    id: 'town_above', name: 'Town from above', about: 'The whole town from high up, for establishing shots. Anyone standing here is a giant',
    indoor: false, mood: 'sunny', haze: 2.4,
    view: { set: 'town', at: [2, 0, 6], turn: -18, pitch: 24, scale: 0.09, detail: 0, reach: 260 },
    spots: [{ name: 'giant', at: [0, 0, 0], facing: 0 }],
  },
];
