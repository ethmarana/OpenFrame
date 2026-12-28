import type { PlaceInput } from '../schema.ts';
import { outlook } from './outlook.ts';

const wood = '#7a4a2b';
export const cafe: PlaceInput = {
  id: 'cafe', name: 'Corner cafe', about: 'A small cafe with a cake counter, a chalk menu, hanging lamps and round tables',
  indoor: true, mood: 'golden',
  parts: [
    {
      part: 'room', at: [0, 0, -1.2], size: [14, 5.6, 14], floor: 'tile', floorColor: '#d9c7a4', color: '#e9cfa3', wainscot: '#3d6a63', wainscotFinish: 'boards', wainscotHeight: 1.9, skirting: '#2f4f4a', cornice: '#f1e6cf', ceiling: 'beams', ceilingColor: '#f3e8d2',
      accents: { north: '#a85a45' },
      west: [-3.8, 0.4, 4.6].map((x) => ({ kind: 'window' as const, x, y: 1.6, w: 3, h: 2.8, bars: 2, frame: '#2f4f4a' })),
      south: [{ kind: 'glass-door', x: 0, w: 2.2, h: 3.8, color: '#2f4f4a' }, { kind: 'window', x: -4.2, y: 1, w: 3.8, h: 3.2, frame: '#2f4f4a' }, { kind: 'window', x: 4.2, y: 1, w: 3.8, h: 3.2, frame: '#2f4f4a' }],
    },
    { part: 'counter', id: 'counter', at: [-0.4, 0, -4.4], width: 6.6, color: wood, panel: '#3d6a63' },
    { part: 'cabinet', on: 'north', at: [0, 0, -7.55], width: 8, height: 1.6, color: wood, doors: true, things: ['jar', 'jar', 'mug', 'mug', 'bottle', 'bottle', 'jar'] },
    { part: 'coffee', on: 'north', at: [2.2, 1.6, -7.5] },
    { part: 'board', style: 'menu', on: 'north', at: [0, 4.05, -8.18], size: [4.6, 1.75], title: 'WARM THINGS', lines: ['cocoa  3    apple tea  2', 'carrot cake  4    toast  2'] },
    { part: 'shelf', on: 'north', at: [-3.9, 3.4, -8.18], width: 2.4, things: ['jar', 'bottle', 'jar', 'box'] },
    { part: 'shelf', on: 'north', at: [-3.9, 4.5, -8.18], width: 2.4, things: ['mug', 'plant', 'mug'] },
    { part: 'shelf', on: 'north', at: [3.9, 3.4, -8.18], width: 2.4, things: ['bottle', 'jar', 'bottle', 'jar'] },
    { part: 'shelf', on: 'north', at: [3.9, 4.5, -8.18], width: 2.4, things: ['plant', 'box', 'jar'] },
    { part: 'lamp', kind: 'pendant', on: 'top', at: [-1.7, 5.6, -3.9], color: '#e0a83c', drop: 0.6, repeat: { count: 3, step: [1.7, 0, 0] }, size: 0.85 },
    ...[[-4.7, -2.4], [-4.7, 1.8], [4.7, -2.2], [4.7, 2]].flatMap(([x, z], i) => [
      { part: 'table' as const, round: true, at: [x, 0, z] as [number, number, number], size: [1.9, 1.9] as [number, number], color: '#a9713f', things: (i % 2 ? ['cake'] : ['mug', 'plate']) as ('cake' | 'mug' | 'plate')[], id: 'table_' + (i + 1), seed: i },
      { part: 'chair' as const, at: [x, 0, z - 1.35] as [number, number, number], color: wood, id: 'seat_' + (i * 2 + 1) },
      { part: 'chair' as const, at: [x, 0, z + 1.35] as [number, number, number], turn: 180, color: wood, id: 'seat_' + (i * 2 + 2) },
    ]),
    { part: 'lamp', kind: 'wall', on: 'east', at: [6.98, 3.6, 0], turn: -90 },
    { part: 'picture', on: 'east', at: [6.98, 3.3, -2.6], turn: -90, theme: 'flower', size: [1.5, 1.9], frame: wood },
    { part: 'picture', on: 'east', at: [6.98, 3.3, 2.6], turn: -90, theme: 'sea', size: [1.9, 1.4], frame: wood },
    { part: 'plant', on: 'north', at: [5.9, 0, -7.3], height: 3 },
    { part: 'plant', on: 'south', at: [6, 0, 5], height: 2.8 },
    { part: 'plant', on: 'south', at: [-6, 0, 5], height: 2.6 },
    ...outlook('west', 7, -1),
  ],
  spots: [
    { name: 'customer_left', at: [-1.2, 0, 0], facing: 20 },
    { name: 'customer_right', at: [1.2, 0, 0], facing: -20 },
    { name: 'behind_counter', at: [0.9, 0, -6.1], facing: 0 },
  ],
};
