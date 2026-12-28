import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AbsoluteFill } from 'remotion';
import {
  Fog,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  Matrix4,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type PointLight,
  type Scene,
} from 'three';
import type { CompiledScene } from '../scene/compile';
import { evaluate, type Snapshot } from '../scene/evaluate';
import { seq } from '../scenes/shared';
import { headOf } from './camera';
import { aimKey, levelAxes, pointsOf } from './light/aim';
import { Footing } from './light/Footing';
import { Leaves } from './light/Leaves';
import { moodOf, setupOf, setups, treeless } from './light/moods';
import { gentle, glowOf, nearest, practicals as builtIn, SHINING, type Practical } from './light/practicals';
import { Pipeline } from './light/Pipeline';
import { scenery } from './light/scenery';
import { practicalsOf } from '../places/registry';
import { Sky } from './light/Sky';
import './light/shaders';

const none: Practical[] = [];
const SHADOW = 2048;
const REACH = 13; // half the width of the area with shadows, in world units

// Faces are drawn without lights, so tell them how bright the place is.
function inkFaces(scene: Scene, level: number) {
  scene.traverse((o) => {
    const m = o instanceof Mesh ? o.material : null;
    if (m instanceof MeshBasicMaterial && m.map && m.transparent && !m.toneMapped) m.color.setScalar(level);
  });
}

type Props = {
  snapshot: Snapshot;
  frame: number;
  // Lets the key hold still for a whole shot. Without it, it follows the camera.
  scene?: CompiledScene;
  practicals?: Practical[];
};
// All lights, the sky and the finished picture for one frame. The set of lights
// never changes between moods, only their values, so no shader is rebuilt at a cut.
export function Light({ snapshot, scene: story, practicals }: Props) {
  const { shot } = snapshot.beat;
  const { place } = shot;
  const sources = practicals ?? (place ? practicalsOf(place) : builtIn[shot.location]) ?? none;
  const haze = place?.haze ?? 1;
  const mood = moodOf(shot, place?.mood);
  const setup = setupOf(mood, place?.indoor);
  const { start } = snapshot.beat;
  const first = useMemo(() => story && evaluate(story, start), [story, start]);
  const way = useMemo(() => aimKey(first ?? snapshot, setup, sources), [first ?? snapshot, setup, sources]);
  const ambient = useRef<HemisphereLight>(null);
  const key = useRef<DirectionalLight>(null);
  const fill = useRef<DirectionalLight>(null);
  const rim = useRef<DirectionalLight>(null);
  const lamp = useRef<PointLight>(null);
  const canopy = useRef<Group>(null);
  const shining = useRef<(PointLight | null)[]>([]);
  const pipeline = useMemo(() => new Pipeline(), []);
  useEffect(() => () => pipeline.dispose(), [pipeline]);

  // A positive priority hands drawing over to this component.
  useFrame(({ gl, scene, camera }) => {
    const sun = key.current!;
    const { points, middle, eye, look } = pointsOf(snapshot);
    const size = snapshot.subjects.length ? Math.max(...snapshot.subjects.map((s) => s.scale)) : 1;
    const small = Math.min(1, size);

    scenery.windows.value = setup.windows;
    scenery.neon.value = setup.neon;
    scenery.drain.value = setup.drain;
    inkFaces(scene, setup.ink);

    ambient.current!.color.set(setup.ambient.sky);
    ambient.current!.groundColor.set(setup.ambient.ground);
    ambient.current!.intensity = setup.ambient.power;

    const { back, side } = levelAxes(snapshot);
    const screens = snapshot.objects.flatMap((o) => glowOf(o.item?.model.type === 'parts' ? o.item.model.parts : [], o.at, o.facing, o.scale) ?? []);
    const faces = snapshot.subjects.filter((s) => !s.object).map((s) => headOf(s).center);
    const near = [...screens.slice(0, 2), ...nearest(sources, [middle.x, middle.y, middle.z])].slice(0, SHINING).map((p) => gentle(p, faces));

    // Shadows follow the subject in whole shadow pixels, so edges never crawl.
    const reach = REACH * (size > 2 ? 2 : 1);
    const right = new Vector3(0, 1, 0).cross(way).normalize();
    const up = way.clone().cross(right);
    const step = (2 * reach) / SHADOW;
    const center = new Vector3(middle.x, 0, middle.z).addScaledVector(back, -3);
    const snap = (v: Vector3) => Math.round(center.dot(v) / step) * step;
    const at = new Vector3().addScaledVector(right, snap(right)).addScaledVector(up, snap(up));
    at.addScaledVector(way, center.dot(way));
    sun.target.position.copy(at);
    sun.target.updateMatrixWorld();
    sun.position.copy(at).addScaledVector(way, 30);
    sun.color.set(setup.key.color);
    sun.intensity = setup.key.power;
    sun.shadow.radius = setup.key.soft;
    const box = sun.shadow.camera;
    if (box.right !== reach) {
      box.left = box.bottom = -reach;
      box.right = box.top = reach;
      box.updateProjectionMatrix();
    }

    // Fill and rim turn with the camera but stay level. They stand across from the key and change sides with it.
    const across = Math.min(1, Math.max(-1, -way.dot(side) / 0.35));
    const place = (v: [number, number, number]) =>
      new Vector3(0, v[1], 0).addScaledVector(side, v[0] * across).addScaledVector(back, v[2]);
    canopy.current?.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, way));
    for (const [light, s] of [
      [fill.current!, setup.fill],
      [rim.current!, setup.rim],
    ] as const) {
      light.position.copy(place(s.from)).multiplyScalar(10);
      light.color.set(s.color);
      light.intensity = s.power;
    }
    const [lx, ly, lz] = setup.lamp.at;
    const beside = way.clone().setY(0).normalize().multiplyScalar(Math.hypot(lx, lz));
    const lampAt = (setup.key.lamps ? beside : place(setup.lamp.at)).setY(ly).multiplyScalar(size);
    lampAt.add(new Vector3(middle.x, 0, middle.z));
    lamp.current!.position.copy(lampAt);
    lamp.current!.color.set(setup.lamp.color);
    // The same light on a child or a giant as on an adult; see the falloff in shaders.ts.
    const apart = lx * lx + (ly - 2.25) ** 2 + lz * lz;
    lamp.current!.intensity = (setup.lamp.power * (apart * size * size + 1)) / (apart + 1);

    // Lamps that belong to the place burn as brightly as its windows.
    shining.current.forEach((light, i) => {
      if (!light) return;
      const p = near[i];
      light.intensity = p ? (p.power * setup.windows) / setups.lamp.windows : 0;
      if (p) light.position.set(...p.at);
      if (p) light.color.set(p.color);
    });

    // Everyone the camera is on stays sharp; the rest falls out of focus.
    const depths = points.map((p) => p.clone().sub(eye).dot(look));
    const closest = Math.max(0.1, Math.min(...depths) - 1.5 * size);
    const farthest = Math.max(0.2, Math.max(...depths) + 0.7 * size);
    // Haze starts behind the subject, however far back the camera stands.
    if (scene.fog instanceof Fog) {
      scene.fog.near = farthest + setup.fog.near * haze;
      scene.fog.far = farthest + setup.fog.far * haze;
    }
    scene.updateMatrixWorld();
    pipeline.render(gl, scene, camera, setup, {
      near: closest,
      far: farthest,
      lamp: lampAt,
      others: near,
      // Wide groups need a wider pool.
      reach: setup.lamp.reach && setup.lamp.reach * size + 0.5 * Math.max(0, snapshot.camera.extra),
      small,
      bend: snapshot.camera.bend,
      veilSide: Math.min(1, Math.max(0, 0.5 + way.dot(side) / 0.6)),
    });
  }, 1);

  return (
    <>
      <Sky sky={setup.sky} />
      <fog key={mood + shot.location} attach="fog" args={[setup.fog.color, setup.fog.near, setup.fog.far]} />
      <hemisphereLight ref={ambient} />
      <directionalLight
        ref={key}
        castShadow
        shadow-mapSize={[SHADOW, SHADOW]}
        shadow-camera-near={1}
        shadow-camera-far={70}
        shadow-bias={-0.0004}
        shadow-normalBias={0.05}
      />
      <directionalLight ref={fill} />
      <directionalLight ref={rim} />
      <pointLight ref={lamp} decay={2} />
      {seq(SHINING).map((i) => (
        <pointLight key={i} ref={(light) => void (shining.current[i] = light)} decay={2} />
      ))}
      {setup.footing && <Footing actors={snapshot.actors} strength={setup.footing} />}
      {setup.key.leaves && !treeless.has(shot.location) && !place?.indoor && <group ref={canopy}><Leaves /></group>}
    </>
  );
}

// Laid over the finished picture, below captions and labels.
export function Grade({ snapshot }: { snapshot: Snapshot }) {
  const { flash } = snapshot;
  return flash > 0 ? <AbsoluteFill style={{ backgroundColor: 'white', opacity: 0.85 * flash }} /> : null;
}
