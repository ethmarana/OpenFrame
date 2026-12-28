import { useEffect, useLayoutEffect, useMemo } from 'react';
import {
  Box3,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { useModel } from '../library/useModel';
import type { Part, PropItem, ScreenKind } from '../library/schema';
import { drawScreen, type Tile } from './screens';

type Vec = [number, number, number];
const radians = (turn: Vec = [0, 0, 0]) => turn.map((d) => (d * Math.PI) / 180) as Vec;

// Flat outlines around the middle.
function outlineOf(shape: 'wedge' | 'heart' | 'star', w: number, h: number) {
  const s = new Shape();
  if (shape === 'wedge') s.moveTo(-w / 2, -h / 2).lineTo(w / 2, -h / 2).lineTo(0, h / 2);
  else if (shape === 'star')
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + Math.PI / 2,
        r = i % 2 ? 0.25 : 0.526;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * w, (Math.sin(a) * r - 0.026) * h);
    }
  else
    s.moveTo(0, -0.5 * h)
      .bezierCurveTo(-0.16 * w, -0.3 * h, -0.5 * w, -0.1 * h, -0.5 * w, 0.2 * h)
      .bezierCurveTo(-0.5 * w, 0.6 * h, -0.08 * w, 0.6 * h, 0, 0.27 * h)
      .bezierCurveTo(0.08 * w, 0.6 * h, 0.5 * w, 0.6 * h, 0.5 * w, 0.2 * h)
      .bezierCurveTo(0.5 * w, -0.1 * h, 0.16 * w, -0.3 * h, 0, -0.5 * h);
  s.closePath();
  return s;
}
// Any outline, with softened edges that stay inside the stated size.
function profileOf(points: [number, number][], [w, h, d]: Vec, round: number, taper: number) {
  const edge = Math.min(w, h, d) * Math.min(0.3, round);
  const s = new Shape();
  points.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo']((x - 0.5) * (w - 2 * edge), (y - 0.5) * (h - 2 * edge)));
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: d - 2 * edge, bevelEnabled: edge > 0, bevelSize: edge, bevelThickness: edge, bevelSegments: 3 }).translate(0, 0, edge - d / 2);
  if (taper !== 1) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 + (taper - 1) * Math.min(1, Math.max(0, p.getY(i) / h + 0.5))));
    g.computeVertexNormals();
  }
  return g;
}
function shapeOf({ shape, size: [w, h, d], round, taper, points }: Part): BufferGeometry {
  if (shape === 'profile') return profileOf(points ?? [[0, 0], [1, 0], [1, 1], [0, 1]], [w, h, d], round, taper);
  if (shape === 'box') return new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * round);
  // Small round parts need fewer triangles.
  if (shape === 'sphere') return new SphereGeometry(0.5, ...(Math.max(w, h, d) > 0.3 ? [32, 20] : [18, 12])).scale(w, h, d);
  if (shape === 'cone') return new ConeGeometry(0.5, 1, 32).scale(w, h, d);
  if (shape === 'cylinder') return new CylinderGeometry(0.5 * taper, 0.5, 1, 40).scale(w, h, d);
  if (shape === 'wedge' || shape === 'heart' || shape === 'star') {
    // Rounded edges stay inside the stated size.
    const edge = Math.min(w, h, d) * Math.min(0.45, round);
    return new ExtrudeGeometry(outlineOf(shape, w - 2 * edge, h - 2 * edge), {
      depth: d - 2 * edge,
      curveSegments: 14,
      bevelEnabled: edge > 0,
      bevelSize: edge,
      bevelThickness: edge,
      bevelSegments: 4,
    }).translate(0, 0, edge - d / 2);
  }
  // A ring lies flat. Its height is the thickness of the tube.
  const tube = Math.min(h, w * 0.45) / 2;
  return new TorusGeometry(w / 2 - tube, tube, 12, 40).rotateX(Math.PI / 2).scale(1, 1, d / w);
}
// Handwriting on the front of a box.
function useText(text: string | undefined, ink: string, [w, h]: Vec) {
  const map = useMemo(() => {
    if (!text) return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = Math.min(2048, Math.max(32, Math.round((512 * h) / w)));
    const g = c.getContext('2d')!;
    const lines = text.split('\n');
    const longest = Math.max(...lines.map((l) => l.length));
    const size = Math.min((c.height * 0.72) / lines.length, 880 / longest);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 ' + size + 'px "Marker Felt", "Comic Sans MS", "Segoe Print", cursive';
    lines.forEach((l, i) => g.fillText(l, 256, c.height / 2 + (i - (lines.length - 1) / 2) * size * 1.12, 470));
    const texture = new CanvasTexture(c);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, [text, ink, w, h]);
  useEffect(() => () => map?.dispose(), [map]);
  return map;
}
// What an object's screens show. `kind` and `text` belong to the main one, its first.
export type Showing = {
  frame: number;
  kind?: ScreenKind;
  text?: string;
  tiles?: Tile[];
  talking?: { id?: string; open: number };
  grown?: number; // 0 to 1, for knitting
};
function Screen({ size: [w, h, d], kind, main, seed, showing }: { size: Vec; kind: ScreenKind; main: boolean; seed: number; showing: Showing }) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    const long = main ? 1024 : 512;
    c.width = Math.round(long * Math.min(1, w / h));
    c.height = Math.round(long * Math.min(1, h / w));
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }, [w, h, main]);
  useEffect(() => () => texture.dispose(), [texture]);
  const { frame, text, tiles, talking } = showing;
  useLayoutEffect(() => {
    const c = texture.image as HTMLCanvasElement;
    drawScreen(c.getContext('2d')!, c.width, c.height, { kind, seed, frame, text: main ? (text ?? '') : '', ...(main ? { tiles, talking } : {}) });
    texture.needsUpdate = true;
  }, [texture, kind, seed, frame, text, main, JSON.stringify(tiles), talking?.id, talking?.open]);
  return (
    <mesh position={[0, 0, d / 2 + 0.004]}>
      <planeGeometry args={[w * 0.985, h * 0.975]} />
      {/* A little over white, so it reads as a light in a dark room. */}
      <meshBasicMaterial map={texture} fog={false} color={[1.25, 1.25, 1.25]} />
    </mesh>
  );
}
function Piece({ part: given, index, main, showing }: { part: Part; index: number; main: boolean; showing: Showing }) {
  const grown = 0.25 + 0.75 * (showing.grown ?? 1);
  // Its top edge stays where it is.
  const part: Part = given.grows
    ? { ...given, size: [given.size[0], given.size[1] * grown, given.size[2]], at: [given.at[0], given.at[1] + given.size[1] * (1 - grown), given.at[2]] }
    : given;
  const { size, at, color, finish, turn } = part;
  const geometry = useMemo(() => shapeOf(part), [JSON.stringify(part)]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const map = useText(part.shape === 'box' ? part.text : undefined, part.ink, size);
  const glass = finish === 'glass';
  return (
    <group position={[at[0], at[1] + size[1] / 2, at[2]]} rotation={radians(turn)}>
      <mesh castShadow={!glass} receiveShadow geometry={geometry}>
        <meshStandardMaterial
          color={color}
          roughness={{ matte: 0.85, glossy: 0.25, metal: 0.38, glass: 0.08, glow: 0.7 }[finish]}
          metalness={finish === 'metal' ? 0.35 : 0}
          emissive={finish === 'glow' ? color : '#000000'}
          emissiveIntensity={finish === 'glow' ? 0.55 : 0}
          transparent={glass}
          opacity={glass ? 0.35 : 1}
        />
      </mesh>
      {part.screen && part.shape === 'box' && (
        <Screen size={size} main={main} seed={index * 7 + 3} kind={main ? (showing.kind ?? part.screen) : part.screen} showing={showing} />
      )}
      {map && (
        <mesh position={[0, 0, size[2] / 2 + 0.002]}>
          <planeGeometry args={[size[0], size[1]]} />
          <meshStandardMaterial map={map} transparent depthWrite={false} roughness={1} />
        </mesh>
      )}
    </group>
  );
}

const still: Showing = { frame: 0 };
export function Parts({ parts, text, showing = still }: { parts: Part[]; text?: string; showing?: Showing }) {
  const main = parts.findIndex((p) => p.screen);
  return parts.map((p, i) => (
    <Piece key={i} index={i} main={i === main} showing={showing} part={text !== undefined && p.text !== undefined ? { ...p, text } : p} />
  ));
}

function File({ url, item }: { url: string; item: PropItem }) {
  const model = useModel(url);
  // Stand the file on the ground, centered, at the size the entry gives.
  const { scale, position } = useMemo(() => {
    const box = new Box3().setFromObject(model);
    const k = item.size[1] / Math.max(1e-6, box.max.y - box.min.y);
    const position: Vec = [(-k * (box.min.x + box.max.x)) / 2, -k * box.min.y, (-k * (box.min.z + box.max.z)) / 2];
    return { scale: k, position };
  }, [model, item.size[1]]);
  return (
    <group position={position} scale={scale}>
      <primitive object={model} dispose={null} />
    </group>
  );
}

// A library prop standing on its base, or hung from its grip when `held`.
// `url` is where a GLB or GLTF entry's file can be loaded from. `text` replaces
// the writing on props that have some.
export function Prop({ item, url, held = false, text, showing }: { item: PropItem; url?: string; held?: boolean; text?: string; showing?: Showing }) {
  const [x, y, z] = (held && item.attach.grip) || [0, 0, 0];
  const { model } = item;
  if (model.type === 'gltf' && !url) throw Error('No file was given for ' + item.name);
  return (
    <group position={[-x, -y, -z]}>
      {model.type === 'gltf' ? (
        <File url={url!} item={item} />
      ) : (
        <Parts parts={model.parts} text={text} showing={showing} />
      )}
    </group>
  );
}
