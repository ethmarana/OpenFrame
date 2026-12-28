import { z } from 'zod';
import { moods } from '../timeline.ts';

// A compact request for a place OpenFrame does not have yet.
export const rooms = ['bedroom', 'living_room', 'kitchen', 'dining_room', 'office', 'library', 'shop', 'cafe', 'classroom', 'canteen', 'hallway', 'clinic', 'storeroom'] as const;
export const grounds = ['street', 'shopping_street', 'park', 'garden'] as const;
export const styles = ['cozy', 'modern', 'old', 'bright', 'dark'] as const;
// Things a request may ask for by name.
export const contents = [
  'bed', 'nightstand', 'wardrobe', 'sofa', 'armchair', 'tv', 'bookshelf', 'desk', 'computer_desk', 'cabinet', 'kitchen_units', 'fridge', 'lockers', 'counter', 'goods_shelf', 'mirror', 'radiator', 'plant',
  'floor_lamp', 'bin', 'window', 'picture', 'poster', 'notice_board', 'chalkboard', 'whiteboard', 'menu', 'clock', 'sign', 'wall_shelf', 'table', 'round_table', 'school_desks', 'rug', 'pendant_lamps', 'ceiling_panels', 'string_lights',
  'bench', 'tree', 'blossom_tree', 'autumn_tree', 'flowers', 'bush', 'street_lamp', 'car', 'market_stall', 'crossing', 'post_box', 'pond', 'fence', 'stop_sign',
] as const;
export const requestSchema = z.strictObject({
  kind: z.enum([...rooms, ...grounds]),
  size: z.enum(['small', 'medium', 'large']).default('medium'),
  style: z.enum(styles).default('cozy'),
  contents: z.array(z.enum(contents)).max(16).default([]), // added to what the kind always has
  without: z.array(z.enum(contents)).max(16).default([]),
  name: z.string().max(22).default(''), // written on a sign, where the place has one
  mood: z.enum(moods).optional(),
  seed: z.int().min(0).max(9999).default(0),
});
export type PlaceRequest = z.input<typeof requestSchema>;
