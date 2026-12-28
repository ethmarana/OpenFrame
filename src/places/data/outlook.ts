import type { PlacedInput } from '../parts/index.ts';

// What shows through a window: a garden, a hedge and houses across the way.
// `edge` is the distance of the wall from the middle and `along` the window's middle.
export function outlook(side: 'north' | 'west' | 'east', edge: number, along = 0): PlacedInput[] {
  const turn = { north: 0, west: 90, east: -90 }[side];
  const at = (a: number, d: number): [number, number, number] =>
    side === 'north' ? [along + a, 0, -edge - d] : [side === 'west' ? -edge - d : edge + d, 0, along + a];
  const [w, d] = side === 'north' ? [70, 40] : [40, 70];
  const [x, , z] = at(0, 20.4);
  return [
    { part: 'floor', surface: 'grass', color: '#7fae4f', at: [x, -0.3, z], size: [w, d] },
    { part: 'hedge', at: at(0, 5.5), turn, length: 40, height: 1.5 },
    { part: 'house', at: at(-7, 17), turn, width: 9.5, wall: 'siding', color: '#aebba4', shutters: '#29493c', seed: 1 },
    { part: 'house', at: at(4.5, 18), turn, width: 10, wall: 'brick', color: '#b5684a', roof: '#4c4f5a', door: '#2f6b4f', seed: 2 },
    { part: 'tree', at: at(-1.6, 10), height: 7, seed: 3 },
    { part: 'tree', at: at(10.5, 11), height: 8, leaves: 'fresh', seed: 4 },
  ];
}
