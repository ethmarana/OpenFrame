import type { PlaceInput, SetInput } from '../schema.ts';
import { cafe } from './cafe.ts';
import { homePlaces, homeSets } from './home.ts';
import { schoolPlaces, schoolSets } from './school.ts';
import { outdoors, town } from './town.ts';

export const sets: SetInput[] = [town, ...schoolSets, ...homeSets];
export const places: PlaceInput[] = [...outdoors, ...schoolPlaces, ...homePlaces, cafe];
