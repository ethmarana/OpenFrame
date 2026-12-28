import type { PlaceInput, SetInput } from '../schema.ts';
import { outlook } from './outlook.ts';

// Downstairs is one open room: the kitchen fills the north side and the living
// room the east. The hall and bedroom belong to the same house.
const cream = '#e6d8b8',
  oak = '#a9713f',
  dark = '#6b4327';
const downstairs: SetInput = {
  id: 'downstairs',
  parts: [
    {
      part: 'room', at: [1, 0, 0], size: [17, 5.4, 13.6], floor: 'boards', floorColor: '#b27a45', color: cream, skirting: '#f7f1e3', cornice: '#f7f1e3', ceiling: 'beams', ceilingColor: '#f6efdf',
      accents: { north: '#cfdcd2', east: '#c98f6c' },
      north: [{ kind: 'window', x: -1.9, y: 2.15, w: 2.9, h: 2.1, bars: 3 }],
      east: [{ kind: 'window', x: -4.6, y: 1.7, w: 2, h: 2.5, curtains: '#e7c078' }, { kind: 'window', x: 4.6, y: 1.7, w: 2, h: 2.5, curtains: '#e7c078' }],
      south: [{ kind: 'door', x: 0, w: 2.1, h: 3.8, color: '#7a3340' }, { kind: 'window', x: 4.4, y: 1.6, w: 2.4, h: 2.4, curtains: '#8aa7a0' }, { kind: 'window', x: -4.4, y: 1.6, w: 2.4, h: 2.4, curtains: '#8aa7a0' }],
      west: [{ kind: 'arch', x: 0, w: 2.4, h: 3.9 }],
    },
    // Kitchen.
    { part: 'kitchen', on: 'north', at: [-0.2, 0, -6.2], width: 9.2, sink: -0.7, cooker: 2, gap: 2.4, color: '#4f7a76', id: 'worktop' },
    { part: 'fridge', on: 'north', at: [5.35, 0, -6.05], color: '#e8dfc8' },
    { part: 'picture', on: 'north', at: [5.4, 4.5, -6.78], theme: 'cat', size: [1, 0.8], frame: dark },
    { part: 'table', at: [-5, 0, -3.6], size: [2.4, 1.9], color: oak, things: ['bowl', 'mug'], cloth: '#c9564a', id: 'kitchen_table' },
    { part: 'chair', at: [-5, 0, -5.05], color: oak, id: 'kitchen_chair' },
    { part: 'chair', at: [-5, 0, -2.2], turn: 180, color: oak, id: 'kitchen_chair_2' },
    { part: 'lamp', kind: 'pendant', on: 'top', at: [-1.9, 5.4, -4.2], color: '#c8443c', drop: 1.1, size: 0.9 },
    { part: 'lamp', kind: 'pendant', on: 'top', at: [1.9, 5.4, -4.2], color: '#c8443c', drop: 1.1, size: 0.9 },
    // Living room, facing west.
    { part: 'sofa', id: 'sofa', on: 'east', at: [8.05, 0, 0], turn: -90, color: '#43788a' },
    { part: 'picture', on: 'east', at: [9.48, 3.55, -1], turn: -90, theme: 'mountain', size: [2, 1.4], frame: dark },
    { part: 'picture', on: 'east', at: [9.48, 3.8, 0.85], turn: -90, theme: 'flower', size: [0.95, 1.2], frame: dark },
    { part: 'picture', on: 'east', at: [9.48, 3.1, 1.95], turn: -90, theme: 'sea', size: [0.8, 0.8], frame: dark },
    { part: 'lamp', kind: 'floor', on: 'east', at: [8.5, 0, 2.95] },
    { part: 'nightstand', on: 'east', at: [8.6, 0, -2.9], turn: -90, color: dark, things: ['plant'], id: 'side_table' },
    { part: 'bookshelf', on: 'south', at: [7.6, 0, 6.35], turn: 180, width: 2.6, height: 3.9, color: dark, things: ['trophy', 'plant'] },
    { part: 'rug', at: [4.3, 0, 0.1], size: [4.6, 4.4], style: 'medallion', color: '#8f3b40' },
    { part: 'tv', on: 'west', at: [-6.6, 0, 4.2], turn: 90, width: 2.8, seed: 4 },
    { part: 'plant', on: 'east', at: [8.8, 0, 5.4], height: 3 },
    { part: 'clock', on: 'west', at: [-7.48, 4.35, 0], turn: 90, radius: 0.42, hour: 7, minute: 5 },
    { part: 'cabinet', on: 'west', at: [-6.9, 0, -3.8], turn: 90, width: 2.8, color: oak, things: ['jar', 'flowers', 'books'] },
    { part: 'picture', on: 'west', at: [-7.48, 3.3, -3.8], turn: 90, theme: 'abstract', size: [1.6, 1.2], frame: dark },
    { part: 'floor', on: 'west', surface: 'boards', color: '#b27a45', at: [-11, 0, 0], size: [7, 9] },
    { part: 'wall', on: 'west', at: [-13.6, 0, 0], turn: 90, length: 9, color: '#cfdcd2', skirting: '#f7f1e3' },
    { part: 'picture', on: 'west', at: [-13.45, 3, 0], turn: 90, theme: 'music', size: [1.3, 1.6], frame: dark },
    ...outlook('north', 6.8),
    ...outlook('east', 9.5).filter((p) => p.part !== 'house' || p.seed === 1),
  ],
};
const hall: PlaceInput = {
  id: 'stairs', name: 'House stairs', about: 'The hall of a family house with a wooden staircase climbing to a landing',
  indoor: true, mood: 'golden', haze: 2,
  parts: [
    {
      part: 'room', at: [0, 0, -3], size: [9, 9.6, 17], floor: 'boards', floorColor: '#a26a3c', color: '#c9d3cc', wainscot: '#f1ebdc', wainscotFinish: 'boards', wainscotHeight: 1.8, skirting: '#f7f1e3', cornice: '#f7f1e3',
      south: [{ kind: 'door', x: 0, w: 2.2, h: 3.8, color: '#7a3340' }],
      west: [{ kind: 'door', x: 4.6, w: 2, h: 3.7, color: dark, open: 35 }, { kind: 'window', x: 0.5, y: 6, w: 2.2, h: 2.2 }],
      north: [{ kind: 'door', x: -2.7, w: 1.8, h: 3.6, color: dark }, { kind: 'window', x: 1.2, y: 6.6, w: 2, h: 1.9 }],
    },
    { part: 'stairs', at: [1.15, 0, -3.1], width: 3, rise: 5.1, steps: 13, rail: dark, color: '#8f5c35', rails: 'left', id: 'step' },
    // Landing with a railing over the hall.
    { part: 'floor', at: [-0.9, 5.08, -10.9], size: [7.1, 1.1], surface: 'boards', color: '#a26a3c' },
    { part: 'wall', at: [-2.45, 4.7, -10.4], length: 4, height: 0.4, color: '#f1ebdc' },
    { part: 'fence', at: [-2.45, 5.1, -10.4], length: 4, height: 1.5, color: dark },
    { part: 'wall', at: [-0.36, 0, -7.25], turn: 90, length: 6.4, height: 0.3, color: '#f1ebdc' },
    { part: 'picture', on: 'east', at: [4.48, 3.4, -3.9], turn: -90, theme: 'mountain', size: [1.2, 1.5], frame: dark },
    { part: 'picture', on: 'east', at: [4.48, 4.6, -6], turn: -90, theme: 'cat', size: [1.1, 1.4], frame: dark },
    { part: 'picture', on: 'east', at: [4.48, 5.8, -8.1], turn: -90, theme: 'sea', size: [1.2, 1.5], frame: dark },
    { part: 'cabinet', on: 'west', at: [-3.9, 0, -4.6], turn: 90, width: 2.6, height: 1.6, color: '#a9713f', things: ['flowers', 'books'], id: 'hall_table' },
    { part: 'lamp', kind: 'table', on: 'west', at: [-3.9, 1.6, -4.7] },
    { part: 'mirror', on: 'west', at: [-4.48, 2.5, -4.6], turn: 90, width: 1.3, height: 1.8 },
    { part: 'lamp', kind: 'pendant', on: 'top', at: [-1.6, 9.6, -4.6], color: '#f1e1b8', drop: 3.4, size: 1.2 },
    { part: 'lamp', kind: 'wall', on: 'east', at: [4.48, 5.1, -3.2], turn: -90 },
    { part: 'plant', on: 'west', at: [-3.7, 0, -8.8], height: 3 },
    { part: 'rug', at: [0, 0, -0.6], size: [4.4, 3], color: '#35586b', accent: '#e6d3a6' },
    { part: 'bag', on: 'west', at: [-3.6, 0, -2.4], turn: 80, color: '#c8573f' },
    ...outlook('north', 11.5),
  ],
  spots: [
    { name: 'hall_left', at: [-1.2, 0, 0], facing: 20 },
    { name: 'hall_right', at: [1.2, 0, 0], facing: -20 },
    { name: 'landing', at: [-1.8, 5.1, -10.9], facing: 0 },
  ],
};
const bedroom: PlaceInput = {
  id: 'bedroom', name: 'Bedroom', about: 'A teenager\'s bedroom with a bed, posters, string lights, a desk and a full bookshelf',
  indoor: true, mood: 'lamp',
  parts: [
    {
      part: 'room', at: [0, 0, -1.4], size: [12, 5.3, 12.4], floor: 'boards', floorColor: '#9a6438', finish: 'paper', color: '#6f88a8', wainscot: '#e9e0cc', wainscotFinish: 'boards', wainscotHeight: 1.5, skirting: '#f1ebdc', cornice: '#f1ebdc',
      north: [{ kind: 'window', x: -2.35, y: 1.95, w: 2.3, h: 2.3, curtains: '#c95f52' }],
      west: [{ kind: 'window', x: 0.5, y: 1.9, w: 2.4, h: 2.3, curtains: '#c95f52' }],
      east: [{ kind: 'door', x: 4, w: 2.1, h: 3.7, color: '#8a5a35' }],
    },
    { part: 'bed', id: 'bed', on: 'north', at: [1.5, 0, -5.2], width: 2.7, frame: '#7a4a2b', cover: '#d08a3c', throw: '#3f6f7f' },
    { part: 'nightstand', id: 'nightstand', on: 'north', at: [-0.7, 0, -6.95], color: '#7a4a2b', things: ['phone'] },
    { part: 'lamp', kind: 'table', on: 'north', at: [-0.7, 1.29, -7.15], light: '#ffbf7a' },
    { part: 'picture', on: 'north', at: [0.75, 3.35, -7.58], theme: 'space', text: 'FAR OUT', size: [1.25, 1.65] },
    { part: 'picture', on: 'north', at: [2.35, 3.25, -7.58], theme: 'music', text: 'LOUD', size: [1.25, 1.65] },
    { part: 'picture', on: 'north', at: [3.85, 3.35, -7.58], theme: 'sport', size: [1.1, 1.4] },
    { part: 'lamp', kind: 'string', on: 'north', at: [1.2, 4.75, -7.4], size: 1.9 },
    { part: 'wardrobe', on: 'north', at: [4.55, 0, -6.9], width: 2.6, color: '#8a5a35', open: true },
    { part: 'desk', style: 'office', on: 'west', at: [-5.1, 0, -4.4], turn: -90, width: 2.9, color: '#a9713f', things: ['monitor', 'pencils'], id: 'desk' },
    { part: 'chair', style: 'office', at: [-3.7, 0, -4.4], turn: -90, color: '#3a4a63', id: 'desk_chair' },
    { part: 'shelf', on: 'west', at: [-5.98, 4, -4.6], turn: 90, width: 2.4, things: ['trophy', 'toy'], books: true },
    { part: 'bookshelf', on: 'east', at: [5.6, 0, -2.9], turn: -90, width: 3.2, height: 3.9, color: '#8a5a35', things: ['toy', 'globe', 'trophy', 'plant'] },
    { part: 'plant', on: 'west', at: [-5.2, 0, 3.7], height: 2.6 },
    { part: 'rug', at: [0, 0, -0.6], size: [4.6, 4.6], style: 'round', color: '#b9566b' },
    { part: 'thing', kind: 'toy', at: [3.3, 0, -2.4], turn: -30, scale: 1.3 },
    { part: 'bag', at: [-3.1, 0, -2.4], turn: 40, color: '#4d8a66' },
    { part: 'picture', on: 'south', at: [0, 3.2, 4.78], turn: 180, theme: 'mountain', size: [2, 1.5], frame: dark },
    { part: 'cabinet', on: 'south', at: [0, 0, 4.2], turn: 180, width: 3, color: '#8a5a35', things: ['books', 'plant', 'toy'] },
    ...outlook('north', 7.6),
    ...outlook('west', 6),
  ],
  spots: [
    { name: 'rug_left', at: [-1.2, 0, 0], facing: 20 },
    { name: 'rug_right', at: [1.2, 0, 0], facing: -20 },
  ],
};
export const homeSets = [downstairs];
export const homePlaces: PlaceInput[] = [
  {
    id: 'kitchen', name: 'Family kitchen', about: 'A warm family kitchen with green units, a window over the sink, a cooker and a small table',
    indoor: true, mood: 'sunny', view: { set: 'downstairs', at: [-0.8, 0, -0.4] },
    spots: [
      { name: 'floor_left', at: [-1.2, 0, 0], facing: 25 },
      { name: 'floor_right', at: [1.2, 0, 0], facing: -25 },
      { name: 'at_cooker', at: [2.8, 0, -4.1], facing: 180 },
      { name: 'at_sink', at: [0.1, 0, -4.1], facing: 180 },
    ],
  },
  {
    id: 'living_room', name: 'Living room', about: 'A cozy living room with a big blue sofa, pictures, a floor lamp and a patterned rug',
    indoor: true, mood: 'lamp', view: { set: 'downstairs', at: [3.8, 0, 0], turn: -90 },
    spots: [
      { name: 'rug_left', at: [-1.2, 0, 0], facing: 25 },
      { name: 'rug_right', at: [1.2, 0, 0], facing: -25 },
    ],
  },
  hall,
  bedroom,
];
