import { Bakery } from './Bakery';
import { memo, useMemo } from 'react';
import type { Episode } from '../timeline';
import { LighthousePier } from './LighthousePier';
import { NightSkyline } from './NightSkyline';
import { PineValley } from './PineValley';
import { Market } from './Market';
import { Place } from '../places/Place';
import { hasPlace } from '../places/registry';
import { viewOf } from '../places/view';
import type { CompiledScene } from '../scene/compile';
import { blankPlace, type Place as PlaceData } from '../places/schema';

export const Scene = memo(function Scene({ scene, place, story, line = 0 }: { scene: Episode['scene']; place?: PlaceData; story?: CompiledScene; line?: number }) {
  const view = useMemo(() => story && viewOf(story, line), [story, line]);
  switch (scene) {
    case 'bakery':
      return <Bakery />;
    case 'harbor':
      return <LighthousePier />;
    case 'roof':
      return <NightSkyline />;
    case 'pines':
      return <PineValley />;
    case 'square':
    case 'sunset':
      return <Market />;
    default:
      // An unknown place is reported when the project is checked. Until it is
      // fixed, show open ground instead of failing.
      return place || hasPlace(scene) ? <Place id={scene} place={place} view={view} /> : <Place place={blankPlace} />;
  }
});
