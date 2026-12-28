import type { PlaceInput, SetInput } from '../schema.ts';
import { cafe } from './cafe.ts';
import { delivered } from './delivered.ts';
import { homePlaces, homeSets } from './home.ts';
import { schoolPlaces, schoolSets } from './school.ts';
import { roadside } from './roadside.ts';
import { busyTown, outdoors, town } from './town.ts';

export const sets: SetInput[] = [town, busyTown, ...schoolSets, ...homeSets];
export const places: PlaceInput[] = [...outdoors, ...roadside, ...schoolPlaces, ...homePlaces, cafe, ...delivered];
