import type { PlacedInput } from '../parts/index.ts';
import type { PlaceInput } from '../schema.ts';

// A gas station by the main road, its shop, and a building site.
const red = '#d8362f';
const trees = (list: [number, number, number][]): PlacedInput[] => list.map(([x, z, height], i) => ({ part: 'tree', at: [x, 0, z], height, kind: i % 3 ? 'round' : 'tall', leaves: i % 2 ? 'green' : 'fresh', seed: i + 3 }));
const beyond = (z: number): PlacedInput[] => [
  { part: 'house', at: [-19, 0, z], width: 9.5, wall: 'siding', color: '#aebba4', shutters: '#29493c', seed: 1 },
  { part: 'house', at: [18, 0, z - 1], width: 10, wall: 'brick', color: '#b5684a', roof: '#4c4f5a', door: '#2f6b4f', seed: 2 },
  { part: 'house', at: [30, 0, z], width: 9, wall: 'plaster', color: '#eadfc6', roof: '#8a4a3a', seed: 5 },
  { part: 'house', at: [-31, 0, z - 1], width: 10, wall: 'siding', color: '#9db4bd', seed: 6 },
  { part: 'hills', at: [0, -2, z - 75], width: 260, height: 22, depth: 30, count: 5, seed: 3 },
];
export const roadside: PlaceInput[] = [
  {
    id: 'gas_station', name: 'Gas station', about: 'The forecourt of a gas station: numbered pumps under a bright canopy, a car filling up, price sign and shop behind',
    indoor: false, mood: 'sunny', haze: 2,
    parts: [
      { part: 'floor', surface: 'grass', color: '#7fae4f', at: [0, -0.02, -40], size: [240, 160] },
      { part: 'floor', surface: 'concrete', color: '#b9b7af', at: [0, 0, -4], size: [34, 22] },
      { part: 'road', at: [0, 0, 13.4], length: 200, width: 8, pavement: 2 },
      { part: 'fuel_canopy', at: [0, 0, -4.6], width: 14, depth: 7.6, height: 5.3, color: red, name: 'FUEL STOP' },
      { part: 'fuel_pump', at: [0.1, 0, -4.4], color: red, number: 4 },
      { part: 'fuel_pump', at: [5.6, 0, -4.4], color: red, number: 5 },
      { part: 'car', at: [-4.6, 0, -4.7], turn: 4, color: '#3f7396', style: 'saloon' },
      { part: 'car', at: [9.6, 0, -4.7], turn: 184, color: '#e6b13c' },
      { part: 'shop', at: [0, 0, -14.5], name: 'FUEL STOP MART', width: 13, depth: 8, floors: 1, wall: 'plaster', color: '#f1ece0', front: red, ink: '#ffffff', goods: 'boxes' },
      { part: 'price_sign', at: [-10.6, 0, 1.2], turn: 24, color: red },
      { part: 'bin', at: [5.2, 0, -8.8] },
      { part: 'bush', at: [-9.6, 0, -9.6], size: 1.8 },
      { part: 'bush', at: [10.4, 0, -9.8], size: 1.6, flowers: '#f7d154' },
      { part: 'street_lamp', at: [12.4, 0, 3] },
      ...trees([[-15, -9, 8], [14.4, -10, 7.5], [-24, 2, 8], [23, 1, 8.5], [-9.5, -21, 9], [10, -21, 8.5]]),
      ...beyond(-24),
      { part: 'house', at: [-9, 0, 28], turn: 180, width: 10, wall: 'brick', color: '#b5684a', seed: 8 },
      { part: 'house', at: [5, 0, 28], turn: 180, width: 9.5, wall: 'siding', color: '#d8cdb2', seed: 9 },
    ],
    spots: [
      { name: 'forecourt_left', at: [-1.2, 0, 0], facing: 30 },
      { name: 'forecourt_right', at: [1.2, 0, 0], facing: -30 },
      { name: 'at_pump', at: [0.1, 0, -2.6], facing: 180 },
    ],
  },
  {
    id: 'gas_station_shop', name: 'Gas station shop', about: 'Inside the shop of a gas station: a counter with a till, shelves of snacks, and the pumps seen through the windows',
    indoor: true, mood: 'corridor',
    parts: [
      {
        part: 'room', at: [0, 0, -1.2], size: [13, 5.2, 13], floor: 'tile', floorColor: '#d8dadb', color: '#f0ede4', skirting: red, cornice: '#ffffff', ceiling: 'panels', ceilingColor: '#f6f7f5',
        accents: { east: '#e9e3d4' },
        north: [{ kind: 'window', x: -3.9, y: 1.7, w: 4.2, h: 2.7, bars: 1, frame: '#4b505c' }, { kind: 'window', x: 1.2, y: 1.7, w: 4.6, h: 2.7, bars: 1, frame: '#4b505c' }],
        west: [{ kind: 'glass-door', x: -3, w: 2.2, h: 3.6, color: red }],
        south: [{ kind: 'window', x: 0, y: 1, w: 6, h: 3, frame: '#4b505c' }],
      },
      { part: 'counter', id: 'counter', at: [0.4, 0, -4.3], width: 6, color: '#8d939b', panel: red, top: '#f4f2ec', display: false },
      { part: 'thing', kind: 'jar', at: [-1.7, 1.55, -4.2] },
      { part: 'thing', kind: 'box', at: [-1.1, 1.55, -4.3] },
      { part: 'thing', kind: 'box', at: [-0.6, 1.55, -4.4], seed: 4 },
      { part: 'bookshelf', on: 'east', at: [6.05, 0, -4.6], turn: -90, width: 3, height: 3.7, color: '#e9ebee', goods: true, fill: 0.92, seed: 1 },
      { part: 'bookshelf', on: 'east', at: [6.05, 0, -1.4], turn: -90, width: 3, height: 3.7, color: '#e9ebee', goods: true, fill: 0.92, seed: 2 },
      { part: 'bookshelf', on: 'east', at: [6.05, 0, 1.8], turn: -90, width: 3, height: 3.7, color: '#e9ebee', goods: true, fill: 0.92, seed: 3 },
      { part: 'bookshelf', on: 'west', at: [-6.05, 0, 1.6], turn: 90, width: 3, height: 3.7, color: '#e9ebee', goods: true, fill: 0.92, seed: 4 },
      { part: 'fridge', on: 'north', at: [5.2, 0, -7], color: '#cfe0e6' },
      { part: 'sign', on: 'north', at: [-1.35, 4.75, -7.62], text: 'SNACKS   DRINKS   FUEL', size: [4.4, 0.55], paper: red, ink: '#ffffff' },
      { part: 'clock', on: 'north', at: [4.4, 4.2, -7.62], hour: 11, minute: 10 },
      { part: 'lamp', kind: 'panel', on: 'top', at: [-2.6, 5.2, -2.4], repeat: { count: 2, step: [5.2, 0, 0] } },
      // The forecourt outside.
      { part: 'floor', surface: 'concrete', color: '#b9b7af', at: [0, -0.04, -19], size: [60, 22.4] },
      { part: 'fuel_canopy', at: [-0.6, 0, -13.6], width: 13, depth: 6, height: 5.2, color: red },
      { part: 'fuel_pump', at: [-3.3, 0, -12.6], color: red, number: 4 },
      { part: 'fuel_pump', at: [1.7, 0, -12.6], color: red, number: 5 },
      { part: 'car', at: [-1, 0, -15.4], turn: 180, color: '#3f7396', style: 'saloon' },
      ...trees([[-11, -24, 8], [2, -26, 8.5], [11, -25, 7.5]]),
      ...beyond(-34),
    ],
    spots: [
      { name: 'customer_left', at: [-1.2, 0, 0], facing: 20 },
      { name: 'customer_right', at: [1.2, 0, 0], facing: -20 },
      { name: 'behind_counter', at: [0.4, 0, -5.9], facing: 0 },
      { name: 'at_counter', at: [0.4, 0, -2.7], facing: 180 },
    ],
  },
  {
    id: 'building_site', name: 'Building site', about: 'A construction site: scaffolding on a half-built brick wall, stacks of bricks, a wheelbarrow and traffic cones',
    indoor: false, mood: 'sunny', haze: 2,
    parts: [
      { part: 'floor', surface: 'grass', color: '#8aa653', at: [0, -0.02, -40], size: [240, 170] },
      { part: 'floor', surface: 'concrete', color: '#b59b74', at: [0, 0, -2], size: [30, 24] },
      { part: 'scaffold', at: [0.6, 0, -5.6], length: 12, floors: 2 },
      { part: 'scaffold', at: [-7.6, 0, -2.4], turn: 90, length: 7, floors: 1, color: '#c08a64' },
      { part: 'site_stuff', kind: 'bricks', at: [-3.7, 0, -2.6], turn: 12 },
      { part: 'site_stuff', kind: 'bricks', at: [-4.4, 0, -4.2], turn: -6, seed: 2 },
      { part: 'site_stuff', kind: 'bags', at: [4.4, 0, -3.4], turn: -14 },
      { part: 'site_stuff', kind: 'barrow', at: [3.7, 0, -1.1], turn: 200 },
      { part: 'site_stuff', kind: 'cones', at: [-3.6, 0, 1.8], turn: 24 },
      { part: 'site_stuff', kind: 'cones', at: [6, 0, 2.6], turn: -60 },
      { part: 'post_sign', text: 'HARD HATS', shape: 'name', color: '#e0a020', at: [5.4, 0, -1.9], turn: -14, height: 2.6 },
      { part: 'fence', style: 'picket', at: [8.8, 0, -7.4], length: 7, height: 1.6 },
      ...trees([[-13, -11, 8], [13, -10, 8.5], [-4, -20, 9], [7, -21, 8]]),
      ...beyond(-24),
    ],
    spots: [
      { name: 'yard_left', at: [-1.2, 0, 0], facing: 25 },
      { name: 'yard_right', at: [1.2, 0, 0], facing: -25 },
    ],
  },
];
