import { Bakery } from './Bakery';
import { memo } from 'react';
import type { Episode } from '../timeline';
import { LighthousePier } from './LighthousePier';
import { NightSkyline } from './NightSkyline';
import { PineValley } from './PineValley';
import { Market } from './Market';

export const Scene = memo(function Scene({ scene }: { scene: Episode['scene'] }) {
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
      return <Market scene={scene} />;
    default: {
      const missing: never = scene;
      throw new Error('Unknown location ' + missing);
    }
  }
});
