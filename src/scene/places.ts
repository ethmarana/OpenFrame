import { ownPlaceProblems, placeAt } from '../places/project.ts';
import { spotsOf } from '../places/registry.ts';
import type { Stand } from '../places/builder.ts';
import type { Place } from '../places/schema.ts';
import { locations } from '../timeline.ts';
import type { SceneProject, SceneShot } from './schema.ts';

type Vec = [number, number, number];
type Someone = SceneShot['characters'][number];
// A shot once its place is looked up and everyone at a named spot has a position.
export type PlacedShot = Omit<SceneShot, 'characters'> & { characters: (Omit<Someone, 'at'> & { at?: Vec; seat?: Stand })[]; place?: Place };
export type PlacedProject = Omit<SceneProject, 'shots'> & { shots: PlacedShot[] };

// The floor below a spot. Seats are at most a tall bed above it.
export const floorOf = ({ at, pose }: Stand) => (pose === 'stand' ? at[1] : at[1] > 1.6 ? at[1] - 0.85 : Math.min(0, at[1]));

// Look up places and spots before anything else reads the scene.
export function findPlaces(project: SceneProject): { project: PlacedProject; issues: string[] } {
  const own = project.places,
    known = new Set<string>([...locations, ...(own ?? []).map((p) => p.id)]);
  const issues = ownPlaceProblems(own, locations);
  for (const o of project.objects) if (o.location && !known.has(o.location)) issues.push(`Object ${o.id}: there is no place called "${o.location}"`);
  const shots = project.shots.map((shot, line): PlacedShot => {
    const complain = (text: string) => void issues.push(`Shot ${line + 1}: ${text}`);
    if (!known.has(shot.location)) complain(`there is no place called "${shot.location}"`);
    const place = placeAt(shot.location, own) ?? undefined;
    const characters = shot.characters.map((c) => {
      if (typeof c.at !== 'string') return c as PlacedShot['characters'][number];
      const spots = place ? spotsOf(place) : [],
        spot = spots.find((s) => s.name === c.at);
      if (!spot) {
        complain(`${c.id} cannot stand at "${c.at}"` + (spots.length ? `. Spots here: ${spots.map((s) => s.name).join(', ')}` : ', because this place has no named spots'));
        return { ...c, at: undefined };
      }
      // Someone given a seat or a bed starts out on it, not standing on top of it.
      const seat = spot.pose === 'stand' ? {} : { seat: spot };
      return { ...c, at: spot.at, facing: c.facing ?? spot.facing, ...seat };
    });
    return { ...shot, characters, place };
  });
  return { project: { ...project, shots }, issues };
}
