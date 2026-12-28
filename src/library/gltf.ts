import type { LibraryItem } from './schema.ts';

// Reads what a GLB or GLTF file contains without drawing it, so a file can be
// refused with a reason before it is saved. No dependency on three or Node.
//
// A character file must follow this convention:
// - It faces +Z and stands upright with arms hanging down.
// - Six nodes are named head, torso, left_arm, right_arm, left_leg, right_leg.
//   Capitals, spaces, dots, dashes and underscores do not matter. Left is the
//   character's own left, which is +X.
// - Each node's origin is its joint: neck, waist, shoulders and hips.
export const limbs = ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'] as const;
export type Limb = (typeof limbs)[number];
const plainName = (name = '') => name.toLowerCase().replace(/[^a-z0-9]/g, '');
export const limbOf = (name?: string) => limbs.find((l) => plainName(l) === plainName(name));
export const STANDING = 2.42; // top of the head of a character of height 1

export const MAX_BYTES = 30_000_000;
const MAX_TRIANGLES = { character: 60_000, prop: 80_000 };
// Extensions the plain loader reads by itself.
const known = /^(KHR_materials_\w+|KHR_texture_transform|KHR_mesh_quantization|KHR_lights_punctual|EXT_texture_webp)$/;

type Vec = [number, number, number];
type Node = {
  name?: string;
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: Vec;
  rotation?: number[];
  scale?: Vec;
};
type Gltf = {
  asset?: { version?: string };
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: Node[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number; mode?: number }[] }[];
  accessors?: {
    count: number;
    componentType?: number;
    type?: string;
    bufferView?: number;
    byteOffset?: number;
    min?: number[];
    max?: number[];
  }[];
  bufferViews?: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
  buffers?: { uri?: string; byteLength: number }[];
  images?: { uri?: string }[];
  skins?: { joints: number[] }[];
  extensionsRequired?: string[];
};
export type ModelReport = { size: Vec; triangles: number; attach: LibraryItem['attach'] };

function readJson(bytes: Uint8Array): { json: Gltf; binary: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (from: number, to: number) => new TextDecoder().decode(bytes.subarray(from, to));
  let json = '',
    binary = 0; // bytes in the block after the JSON
  if (bytes.length >= 20 && view.getUint32(0, true) === 0x46546c67) {
    if (view.getUint32(4, true) !== 2) throw Error('Only GLB version 2 files are supported.');
    const length = view.getUint32(12, true);
    if (view.getUint32(8, true) > bytes.length || view.getUint32(16, true) !== 0x4e4f534a || 20 + length > bytes.length)
      throw Error('This GLB file is damaged or incomplete.');
    json = text(20, 20 + length);
    const next = 20 + length;
    if (next + 8 <= bytes.length && view.getUint32(next + 4, true) === 0x004e4942)
      binary = Math.min(view.getUint32(next, true), bytes.length - next - 8);
  } else json = text(0, bytes.length);
  try {
    const data = JSON.parse(json);
    if (data && typeof data === 'object') return { json: data, binary };
  } catch {}
  throw Error('This is not a GLB or GLTF file.');
}

const MAX_COUNT = 2_000_000,
  MAX_NODES = 2000;
const widths: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const parts: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
// The file states its own sizes. Believe them only when the data is really there.
function checkData(g: Gltf, binary: number) {
  const whole = (n: unknown, max = Number.MAX_SAFE_INTEGER): n is number => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= max;
  const damaged = () => Error('This file describes more data than it contains.');
  const buffers = (g.buffers ?? []).map(({ uri, byteLength }, i) => {
    const comma = uri ? uri.indexOf(',') + 1 : 0;
    // Base64 holds three bytes in four letters.
    const room = uri ? (uri.length - comma) * (/;base64,$/.test(uri.slice(0, comma)) ? 0.75 : 1) : i === 0 ? binary : 0;
    if (!whole(byteLength) || byteLength > room) throw damaged();
    return byteLength;
  });
  const views = g.bufferViews ?? [];
  for (const { buffer, byteOffset = 0, byteLength } of views)
    if (!whole(byteOffset) || !whole(byteLength) || !(byteOffset + byteLength <= buffers[buffer])) throw damaged();
  for (const { count, componentType, type, bufferView, byteOffset = 0 } of g.accessors ?? []) {
    if (!whole(count, MAX_COUNT) || count === 0) throw Error('This file has an impossible number of points.');
    const item = widths[componentType!] * parts[type!];
    const view = views[bufferView!];
    if (!view || !item) throw Error('This file stores its shape in a way that is not supported. Export it without compression.');
    const step = view.byteStride ?? item;
    if (!whole(byteOffset) || !whole(step) || step < item || byteOffset + step * (count - 1) + item > view.byteLength) throw damaged();
  }
}

// Column-major 4x4, as the format stores them.
const multiply = (a: number[], b: number[]) =>
  Array.from({ length: 16 }, (_, i) =>
    [0, 1, 2, 3].reduce((v, k) => v + a[k * 4 + (i % 4)] * b[Math.floor(i / 4) * 4 + k], 0),
  );
function local({ matrix, translation: t = [0, 0, 0], rotation: q = [0, 0, 0, 1], scale: s = [1, 1, 1] }: Node) {
  if (matrix) return matrix;
  const [x, y, z, w] = q;
  return [
    ...[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)].map((v) => v * s[0]), 0,
    ...[2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)].map((v) => v * s[1]), 0,
    ...[2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)].map((v) => v * s[2]), 0,
    ...t, 1,
  ];
}
type Box = { min: Vec; max: Vec };
const empty = (): Box => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
const drawn = (box: Box) => box.max[1] > box.min[1];
function grow(box: Box, p: number[]) {
  for (const i of [0, 1, 2]) {
    box.min[i] = Math.min(box.min[i], p[i]);
    box.max[i] = Math.max(box.max[i], p[i]);
  }
}

// Throws an Error whose message can be shown to the user.
export function inspectModel(bytes: Uint8Array, kind: LibraryItem['kind']): ModelReport {
  if (bytes.length > MAX_BYTES) throw Error('This file is larger than 30 MB. Export a smaller one.');
  const { json: g, binary } = readJson(bytes);
  if (!g.asset?.version?.startsWith('2')) throw Error('Only GLTF version 2 files are supported.');
  for (const { uri } of [...(g.buffers ?? []), ...(g.images ?? [])])
    if (uri && !uri.startsWith('data:'))
      throw Error('This file needs a second file (' + uri.slice(0, 60) + '). Export a single GLB with everything inside.');
  if ((g.scenes?.length ?? 0) > 1 || (g.scene ?? 0) !== 0) throw Error('This file holds several scenes. Export only one.');
  if ((g.nodes?.length ?? 0) > MAX_NODES) throw Error('This file has more than ' + MAX_NODES + ' parts. Join some of them.');
  const missing = g.extensionsRequired?.find((x) => !known.test(x));
  if (missing) throw Error('This file uses ' + missing + ', which is not supported. Export it without compression.');
  checkData(g, binary);

  const nodes = g.nodes ?? [];
  const whole = empty();
  const places = new Map<Limb, { origin: Vec; box: Box }>();
  const seen = new Set<number>();
  let triangles = 0;
  // Bounds come from each mesh's stated corners, moved by its node.
  const visit = (index: number, parent: number[], above: Box[]) => {
    const node = nodes[index];
    if (!node || seen.has(index)) throw Error('This file has a broken node tree.');
    seen.add(index);
    const world = multiply(parent, local(node));
    const boxes = [...above];
    const name = limbOf(node.name);
    if (name && kind === 'character') {
      if (places.has(name)) throw Error('Two parts are named ' + name + '. Keep one.');
      const box = empty();
      places.set(name, { origin: [world[12], world[13], world[14]], box });
      boxes.push(box);
    }
    for (const { attributes, indices, mode = 4 } of g.meshes?.[node.mesh ?? -1]?.primitives ?? []) {
      const shape = g.accessors?.[attributes.POSITION];
      if (!shape?.min || !shape.max) throw Error('A mesh in this file has no size information.');
      const count = indices === undefined ? shape.count : (g.accessors?.[indices]?.count ?? 0);
      if (mode === 4) triangles += count / 3;
      else if (mode > 4) triangles += Math.max(0, count - 2);
      for (let c = 0; c < 8; c++) {
        const [x, y, z] = [0, 1, 2].map((i) => ((c >> i) & 1 ? shape.max! : shape.min!)[i]);
        const p = [0, 1, 2].map((i) => world[i] * x + world[4 + i] * y + world[8 + i] * z + world[12 + i]);
        for (const box of boxes) grow(box, p);
      }
    }
    for (const child of node.children ?? []) visit(child, world, boxes);
  };
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const root of g.scenes?.[g.scene ?? 0]?.nodes ?? []) visit(root, identity, [whole]);
  if (!triangles) throw Error('This file has no visible shape.');
  if (triangles > MAX_TRIANGLES[kind])
    throw Error('This model has ' + Math.round(triangles) + ' triangles. The limit is ' + MAX_TRIANGLES[kind] + '.');
  const size = [0, 1, 2].map((i) => Math.max(0.001, whole.max[i] - whole.min[i])) as Vec;
  if (!size.every(Number.isFinite)) throw Error('This file has broken size information.');
  if (kind === 'prop') {
    if (Math.max(...size) > 20) throw Error('This prop is ' + Math.round(Math.max(...size)) + ' units long. Export it in meters.');
    return { size, triangles, attach: { grip: [0, 0, 0], top: [0, size[1], 0] } };
  }

  const absent = limbs.filter((l) => !places.has(l));
  if (absent.length)
    throw Error('A character needs parts named ' + limbs.join(', ') + '. Missing: ' + absent.join(', ') + '.');
  const get = (l: Limb) => places.get(l)!;
  const bones = new Set(g.skins?.flatMap((s) => s.joints).map((j) => limbOf(nodes[j]?.name)));
  for (const l of limbs) {
    const { box, origin } = get(l);
    if (!drawn(box) && !bones.has(l)) throw Error('The part named ' + l + ' is empty.');
    if (!drawn(box) || l === 'head' || l === 'torso') continue;
    const [w, h, d] = [0, 1, 2].map((i) => box.max[i] - box.min[i]);
    if (h < Math.max(w, d) * 0.8) throw Error('The ' + l.replace('_', ' ') + ' does not hang down. Pose arms and legs straight down.');
    if (origin[1] < box.min[1] + 0.6 * h) throw Error('The origin of ' + l + ' must be at its joint, near the top of the part.');
  }
  for (const part of ['arm', 'leg'] as const)
    if (get(`left_${part}`).origin[0] <= get(`right_${part}`).origin[0])
      throw Error('The left ' + part + ' must be on the +X side, with the character facing +Z.');
  if (get('head').origin[1] <= get('left_leg').origin[1]) throw Error('The head must be above the legs. Export with Y up.');

  // Every character is drawn at the cast's standing height.
  const k = STANDING / size[1];
  const middle = [(whole.min[0] + whole.max[0]) / 2, whole.min[1], (whole.min[2] + whole.max[2]) / 2];
  const place = (p: number[]): Vec => [0, 1, 2].map((i) => +((p[i] - middle[i]) * k).toFixed(4)) as Vec;
  const { origin: neck, box: skull } = get('head');
  const face = drawn(skull) ? [0, 1, 2].map((i) => (skull.min[i] + skull.max[i]) / 2) : [neck[0], whole.max[1] - size[1] * 0.1, neck[2]];
  const hand = (side: 'left' | 'right') => {
    const { origin, box } = get(`${side}_arm`);
    return place([origin[0], drawn(box) ? box.min[1] : origin[1] - size[1] * 0.36, origin[2]]);
  };
  const hips = get('left_leg').origin;
  return {
    size: size.map((v) => +(v * k).toFixed(4)) as Vec,
    triangles,
    attach: {
      head: place(face),
      eyes: place([face[0], face[1], drawn(skull) ? skull.max[2] : face[2] + size[1] * 0.1]),
      'left-hand': hand('left'),
      'right-hand': hand('right'),
      seat: place([middle[0], hips[1], hips[2]]),
    },
  };
}
