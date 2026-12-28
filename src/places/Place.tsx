import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Vector3, type Group } from 'three';
import { layers, type Bucket, type Layer } from './builder.ts';
import { useSignFonts } from './fonts/ready';
import { material } from './materials.ts';
import { printed } from './paint.ts';
import { resolve, stageOf } from './registry.ts';
import type { Place as PlaceData } from './schema.ts';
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
export const Place = memo(function Place({ id, place }: { id?: string; place?: PlaceData }) {
  const chosen = useMemo(() => resolve(place ?? id!), [id, place]);
  return useSignFonts() ? <Built place={chosen} /> : null;
});
function Built({ place }: { place: PlaceData }) {
  const staged = useMemo(() => stageOf(place), [place]);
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
  // Hide walls and ceiling the camera is behind. This depends only on where the
  // camera is in this frame, and runs before the frame is drawn.
  const groups = useRef<Partial<Record<Layer, Group | null>>>({});
  useFrame(({ camera }) => {
    const to = new Vector3();
    for (const layer of layers) {
      const group = groups.current[layer],
        beyond = layer.startsWith('beyond_'),
        wall = staged.walls.find((w) => layer.endsWith(w.layer));
      if (!group) continue;
      const inside = !wall || to.copy(camera.position).sub(new Vector3(...wall.at)).dot(new Vector3(...wall.into)) > 0.1;
      group.visible = inside !== beyond;
    }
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
