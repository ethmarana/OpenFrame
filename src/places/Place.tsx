import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, type Group } from 'three';
import { layers, type Bucket, type Layer, type Vec } from './builder.ts';
import { useSignFonts } from './fonts/ready';
import { material } from './materials.ts';
import { printed } from './paint.ts';
import { resolve, stageOf } from './registry.ts';
import type { Place as PlaceData } from './schema.ts';
import { hiddenLayers } from './stage.ts';
import { surfaces } from './surfaces.ts';

function geometry(b: Bucket) {
  const g = new BufferGeometry();
  const floats = (list: number[], n: number) => new BufferAttribute(new Float32Array(list), n);
  g.setAttribute('position', floats(b.position, 3));
  g.setAttribute('normal', floats(b.normal, 3));
  g.setAttribute('uv', floats(b.uv, 2));
  // Decals carry their strength as alpha.
  g.setAttribute('color', surfaces[b.surface].kind === 'decal' ? floats(b.color.flatMap((v, i) => (i % 3 ? [] : [1, 1, 1, v])), 4) : floats(b.color, 3));
  g.setIndex(new BufferAttribute(new Uint32Array(b.index), 1));
  g.computeBoundingSphere();
  return g;
}

// A complete place by id, or from generated data. It adds no lights: pass
// practicalsOf(place) to Light.
// `view` tells it where the camera goes in this shot and how tall anyone gets.
export type ShotView = { eyes: Vec[]; tallest: number };
export const Place = memo(function Place({ id, place, view }: { id?: string; place?: PlaceData; view?: ShotView }) {
  const chosen = useMemo(() => resolve(place ?? id!), [id, place]);
  return useSignFonts() ? <Built place={chosen} view={view} /> : null;
});
function Built({ place, view }: { place: PlaceData; view?: ShotView }) {
  const tallest = view?.tallest ?? 1;
  const staged = useMemo(() => stageOf(place, tallest), [place, tallest]);
  const built = useMemo(() => {
    const prints = staged.prints.length ? printed(staged.prints) : null;
    return { prints, meshes: staged.buckets.map((b) => ({ b, geometry: geometry(b), material: material(b.surface, prints) })) };
  }, [staged]);
  useEffect(
    () => () => {
      built.prints?.dispose();
      for (const m of built.meshes) {
        m.geometry.dispose();
        if (['print', 'screen'].includes(m.b.surface)) m.material.dispose();
      }
    },
    [built],
  );
  // Hide what stands between the camera and the room. Without a shot to go by,
  // the camera in this frame decides, just before the frame is drawn.
  const groups = useRef<Partial<Record<Layer, Group | null>>>({});
  useFrame(({ camera }) => {
    const hidden = hiddenLayers(staged, view?.eyes ?? [camera.position.toArray()]);
    for (const layer of layers) if (groups.current[layer]) groups.current[layer].visible = !hidden.has(layer);
  });
  return (
    <>
      {layers.map((layer) => (
        <group key={layer} ref={(g) => void (groups.current[layer] = g)}>
          {built.meshes
            .filter((m) => m.b.layer === layer)
            .map(({ b, geometry, material }) => (
              // Room shells cast no shadows, or no light would get in.
              <mesh
                key={b.surface + b.shell}
                geometry={geometry}
                material={material}
                castShadow={!b.shell && surfaces[b.surface].shadow !== false}
                receiveShadow={surfaces[b.surface].shade !== false}
                renderOrder={surfaces[b.surface].kind === 'glass' ? 2 : surfaces[b.surface].kind === 'decal' ? 1 : 0}
              />
            ))}
        </group>
      ))}
    </>
  );
}
