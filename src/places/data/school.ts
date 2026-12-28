import type { PlacedInput } from '../parts/index.ts';
import type { PlaceInput, SetInput } from '../schema.ts';
import { outlook } from './outlook.ts';

const teal = '#1d6272';
const W = 4.1; // half the corridor's width
const lockers = (side: 'east' | 'west', z: number, count: number, seed: number): PlacedInput => ({
  part: 'lockers', on: side, at: [(side === 'east' ? 1 : -1) * (W - 0.5), 0, z], turn: side === 'east' ? -90 : 90, count, color: teal, seed,
});
const door = { kind: 'glass-door', w: 2.1, h: 3.7, color: '#2a4d58', frame: '#eef0ea' } as const;
const corridor: SetInput = {
  id: 'corridor',
  parts: [
    {
      part: 'room', at: [0, 0, -7], size: [W * 2, 5.3, 48], floor: 'terrazzo', floorColor: '#f4efe4', color: '#eceadf', wainscot: '#8fb3b0', wainscotHeight: 1.7, skirting: '#35505a', cornice: '#f7f6f0',
      ceiling: 'panels', ceilingColor: '#f6f7f3',
      north: [{ ...door, x: -1.08 }, { ...door, x: 1.08 }, { kind: 'window', x: 0, y: 4.05, w: 4, h: 0.8, bars: 4, frame: '#eef0ea' }],
      south: [{ ...door, x: -1.08 }, { ...door, x: 1.08 }],
      east: [{ ...door, x: -13.6 }, { ...door, x: 3 }, { ...door, x: 15 }],
      west: [{ ...door, x: 13.6 }, { ...door, x: -8 }],
    },
    // Lockers leave gaps for the classroom doors.
    lockers('west', 0, 13, 1), lockers('west', -12.6, 8, 2), lockers('west', -27.3, 5, 3), lockers('west', 13, 4, 4),
    lockers('east', -2.4, 9, 5), lockers('east', -14.5, 9, 6), lockers('east', -26, 7, 7), lockers('east', 11.5, 7, 8),
    { part: 'lamp', kind: 'panel', on: 'top', at: [0, 5.3, 12], light: '#f7fbff', size: 1.1, repeat: { count: 8, step: [0, 0, -5.6] } },
    { part: 'notice_board', on: 'west', at: [-W + 0.02, 2.9, -19.2], turn: 90, size: [3, 1.8], seed: 2 },
    { part: 'notice_board', on: 'east', at: [W - 0.02, 2.9, -7.9], turn: -90, size: [1.7, 1.6], seed: 3 },
    { part: 'clock', on: 'north', at: [0, 4.45, -30.8], radius: 0.42, hour: 8, minute: 40 },
    { part: 'clock', on: 'west', at: [-W + 0.02, 4.68, 2.6], turn: 90, radius: 0.36, hour: 8, minute: 40 },
    { part: 'picture', on: 'west', at: [-W + 0.02, 4.68, -1.6], turn: 90, theme: 'science', text: 'ASK WHY', size: [1.4, 0.9] },
    { part: 'picture', on: 'west', at: [-W + 0.02, 4.68, 0.4], turn: 90, theme: 'letters', size: [1.3, 0.9] },
    { part: 'picture', on: 'east', at: [W - 0.02, 4.68, -2], turn: -90, theme: 'sport', text: 'PLAY OUTSIDE', size: [1.4, 0.9] },
    { part: 'banner', on: 'top', at: [0, 5.2, -10.5], text: 'KITE DAY IS COMING', size: [5, 0.85], paper: '#a5333f' },
    { part: 'bin', on: 'west', at: [-W + 0.55, 0, -17] },
    { part: 'plant', on: 'east', at: [W - 0.7, 0, -30], height: 2.6 },
    { part: 'plant', on: 'west', at: [-W + 0.7, 0, -30.2], height: 2.4 },
    { part: 'bag', on: 'west', at: [-W + 1.35, 0, 4.4], turn: 70 },
    { part: 'floor', surface: 'grass', color: '#7fae4f', at: [0, -0.2, -52], size: [80, 42] },
    { part: 'house', at: [-5, 0, -56], width: 11, seed: 3 },
    { part: 'tree', at: [4, 0, -46], height: 8 },
  ],
};

// Rows face +z. The board wall is behind the usual camera and the back wall
// behind the class, so both ends of the room are complete.
const columns = [-5.8, -3.4, 3.4, 5.8];
const extras = [['books'], ['papers', 'pencils'], ['laptop'], ['books', 'mug'], ['papers'], ['pencils', 'books']] as const;
const desks = [-4.6, -6.9, -9.2].flatMap((z, j) =>
  columns.flatMap((x, i): PlacedInput[] => [
    { part: 'desk', at: [x, 0, z], things: [...extras[(i * 2 + j) % extras.length]], seed: i + j * 4 },
    { part: 'chair', style: 'school', at: [x, 0, z - 1.05], color: ['#c8573f', '#3f7396', '#e0a83c'][(i + j) % 3], id: 'desk_' + (j * 4 + i + 1) },
  ]),
);
const classroom: SetInput = {
  id: 'classroom',
  parts: [
    {
      part: 'room', at: [0, 0, -3], size: [15, 5.5, 18], floor: 'boards', floorColor: '#c08a52', color: '#e9e2c8', wainscot: '#7fa08f', wainscotHeight: 1.45, skirting: '#4a3a2e', cornice: '#f7f3e8', ceiling: 'panels',
      west: [-6, -1.6, 2.8, 6.6].map((x) => ({ kind: 'window' as const, x, y: 1.75, w: 3, h: 2.7, bars: 2, blind: '#f3ead2' })),
      east: [{ kind: 'glass-door', x: 6.3, w: 2.1, h: 3.7, color: '#8a5a35', open: 70 }, { kind: 'window', x: 1.8, y: 2.2, w: 3, h: 1.7, bars: 3 }],
    },
    ...desks,
    // Board end.
    { part: 'board', on: 'south', at: [0, 2.95, 5.98], turn: 180, size: [6.4, 2.5], title: 'GOOD MORNING CLASS', lines: ['1. read chapter four', '2. draw your town', '3. 12 x 12 = 144'] },
    { part: 'clock', on: 'south', at: [0, 4.75, 5.98], turn: 180, radius: 0.42, hour: 9, minute: 10 },
    { part: 'picture', on: 'south', at: [4.6, 3.1, 5.98], turn: 180, theme: 'map', size: [2, 1.4] },
    { part: 'picture', on: 'south', at: [-4.6, 3.1, 5.98], turn: 180, theme: 'science', text: 'TRY IT TWICE', size: [1.3, 1.7] },
    { part: 'desk', style: 'office', on: 'south', at: [4.6, 0, 3], turn: 180, width: 3, color: '#8a5a35', things: ['books', 'globe', 'mug'], id: 'teacher_desk' },
    { part: 'chair', style: 'office', on: 'south', at: [4.6, 0, 4.4], turn: 180, color: '#3a4350', id: 'teacher_chair' },
    { part: 'plant', on: 'south', at: [-6.6, 0, 5], height: 2.8 },
    // Back wall, seen behind the class.
    { part: 'notice_board', on: 'north', at: [0, 3.05, -11.98], size: [4.2, 2.1], notes: ['WE MEASURED A PUDDLE', 'POEMS ABOUT SOCKS', 'OUR SNAIL IS CALLED JET', 'FERN MONITOR: YOU'], seed: 5 },
    { part: 'picture', on: 'north', at: [0, 4.75, -11.98], theme: 'letters', size: [3.6, 0.75] },
    { part: 'bookshelf', on: 'north', at: [4.2, 0, -11.5], width: 3.2, height: 2.3, color: '#b98450', things: ['globe', 'trophy', 'plant'] },
    { part: 'cabinet', on: 'north', at: [-4.2, 0, -11.4], width: 3.2, height: 1.6, color: '#b98450', doors: true, things: ['books', 'jar', 'plant', 'box'] },
    { part: 'picture', on: 'north', at: [-4.2, 3.2, -11.98], theme: 'map', size: [2.6, 1.7], frame: '#5a3823' },
    { part: 'picture', on: 'north', at: [4.2, 3.6, -11.98], theme: 'space', text: 'LOOK UP', size: [1.3, 1.7] },
    { part: 'radiator', on: 'west', at: [-7.48, 0, -4.6], turn: 90, repeat: { count: 2, step: [0, 0, 4.4] } },
    { part: 'bag', at: [-4.1, 0, -4.9], turn: 30, color: '#b5432f' },
    { part: 'bag', at: [4.2, 0, -7.4], turn: -20 },
    { part: 'lamp', kind: 'panel', on: 'top', at: [-3.6, 5.5, 2.6], light: '#fff8ea', repeat: { count: 4, step: [0, 0, -4] } },
    { part: 'lamp', kind: 'panel', on: 'top', at: [3.6, 5.5, 2.6], light: '#fff8ea', repeat: { count: 4, step: [0, 0, -4] } },
    ...outlook('west', 7.5, -3),
  ],
};

export const schoolSets = [corridor, classroom];
export const schoolPlaces: PlaceInput[] = [
  {
    id: 'school_corridor', name: 'School corridor', about: 'A long bright school corridor with lockers on both sides, notice boards and a kite day banner',
    indoor: true, mood: 'corridor', haze: 6, view: { set: 'corridor' },
    spots: [
      { name: 'middle_left', at: [-1.1, 0, 0], facing: 30 },
      { name: 'middle_right', at: [1.1, 0, 0], facing: -30 },
      { name: 'far_end', at: [0, 0, -14], facing: 0 },
    ],
  },
  {
    id: 'school_lockers', name: 'School lockers', about: 'Close in front of a wall of teal lockers in the school corridor',
    indoor: true, mood: 'corridor', haze: 6, view: { set: 'corridor', at: [0, 0, 0], turn: 90 },
    spots: [
      { name: 'locker_left', at: [-1.2, 0, -1.2], facing: 20 },
      { name: 'locker_right', at: [1.2, 0, -1.2], facing: -20 },
    ],
  },
  {
    id: 'classroom', name: 'Classroom', about: 'A classroom seen from the teacher\'s end: rows of desks facing the camera, windows, and a notice board at the back',
    indoor: true, mood: 'corridor', haze: 3, view: { set: 'classroom' },
    spots: [
      { name: 'front_left', at: [-1.2, 0, 0], facing: 0 },
      { name: 'front_right', at: [1.2, 0, 0], facing: 0 },
      { name: 'aisle', at: [0, 0, -5.6], facing: 0 },
    ],
  },
  {
    id: 'classroom_board', name: 'Classroom board', about: 'The same classroom seen from the students\' side: a teacher stands in front of the chalkboard',
    indoor: true, mood: 'corridor', haze: 3, view: { set: 'classroom', at: [0, 0, 2.6], turn: 180 },
    spots: [
      { name: 'teacher', at: [0, 0, -1.4], facing: 0 },
      { name: 'student', at: [-1.2, 0, 0.6], facing: 150 },
    ],
  },
];
