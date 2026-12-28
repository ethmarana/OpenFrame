// Measurements of the Town body in scene units (a teenager is about 2.4 tall),
// and the geometry that puts a hand or a foot where an action wants it.
//
// Character space: origin on the floor between the feet, x to the character's
// left, y up, z the way they face. Torso space: the same axes after the hips
// have moved and the torso has turned, with the origin at the waist.
// Side -1 is the character's right, the hand that holds things. Side 1 is left.
export type Vec = [number, number, number];
export const UNIT = 0.485; // one Town block
export const HIP = 2 * UNIT; // standing height of the waist
export const HALF = 0.2425; // half the thickness of a torso, an arm or a leg
export const STANCE = 0.502 * UNIT; // sideways distance of a foot from the middle
export const SHOULDER: Vec = [1.49 * UNIT, 1.538 * UNIT, 0];
export const ARM = 1.53 * UNIT; // shoulder joint to the end of the hand
export const SPLAY = 0.068; // the arm model leans outward by this much at rest
export const ANKLE = 0.245 * UNIT; // sole to where the leg block ends
export const LEG = HIP - ANKLE;
export const MOUTH: Vec = [0, 1.1, 0.3]; // torso space, with the head level
// A shoulder may give this much, as in the blocky style: arms have no elbow.
const PULL = 0.2;
const STRETCH = 0.36;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, w: number) => a + (b - a) * w;

export function turnX([x, y, z]: Vec, a: number): Vec {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [x, y * c - z * s, y * s + z * c];
}
export function turnY([x, y, z]: Vec, a: number): Vec {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [x * c + z * s, y, z * c - x * s];
}
export function turnZ([x, y, z]: Vec, a: number): Vec {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [x * c - y * s, x * s + y * c, z];
}
export type Trunk = { hip: Vec; torso: Vec }; // waist position, and pitch, yaw, roll
export const toTorso = (v: Vec, { hip, torso }: Trunk): Vec =>
  turnZ(turnY(turnX([v[0] - hip[0], v[1] - hip[1], v[2] - hip[2]], -torso[0]), -torso[1]), -torso[2]);
export function fromTorso(v: Vec, { hip, torso }: Trunk): Vec {
  const p = turnX(turnY(turnZ(v, torso[2]), torso[1]), torso[0]);
  return [p[0] + hip[0], p[1] + hip[1], p[2] + hip[2]];
}

export type Arm = { swing: number; spread: number; shift: Vec };
export const shoulder = (side: number): Vec => [side * SHOULDER[0], SHOULDER[1], SHOULDER[2]];
// End of the hand in torso space.
export function handOf({ swing, spread, shift }: Arm, side: number): Vec {
  const p = turnX(turnZ([0, -ARM, 0], spread - SPLAY * side), swing);
  const s = shoulder(side);
  return [p[0] + s[0] + shift[0], p[1] + s[1] + shift[1], p[2] + s[2] + shift[2]];
}
// Angles that put the end of the hand on a point in torso space. The shoulder
// gives a little to make up the difference; beyond that the hand falls short.
export function reach(to: Vec, side: number): Arm {
  const s = shoulder(side);
  const v: Vec = [to[0] - s[0], to[1] - s[1], to[2] - s[2]];
  const far = Math.max(1e-6, Math.hypot(...v));
  const [x, y, z] = v.map((n) => n / far);
  let swing = Math.atan2(-z, -y);
  if (swing > 2.2) swing -= 2 * Math.PI; // behind the head counts as raised past vertical
  const give = clamp(far - ARM, -PULL, STRETCH);
  return {
    swing,
    spread: Math.asin(clamp(x, -1, 1)) + SPLAY * side,
    shift: [x * give, y * give, z * give],
  };
}
// How far up its own axis something has to be moved to stand on a hand instead of in
// it. `base` is its room around the point it is held by, `turn` its pitch and yaw.
export function clearOf(arm: Arm, side: number, at: Vec, [pitch, yaw]: number[], { min, max }: { min: Vec; max: Vec }) {
  const spin = (v: Vec) => turnX(turnY(v, yaw), pitch);
  const swung = (v: Vec) => turnX(turnZ(v, arm.spread - SPLAY * side), arm.swing);
  const units: Vec[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const [mine, theirs] = [units.map(spin), units.map(swung)];
  // Only the lower end matters: the rest is above the hand already.
  const top = Math.min(max[1], min[1] + 0.3);
  const half: Vec = [(max[0] - min[0]) / 2, (top - min[1]) / 2, (max[2] - min[2]) / 2];
  const middle = spin([(min[0] + max[0]) / 2, (min[1] + top) / 2, (min[2] + max[2]) / 2]);
  const end = handOf(arm, side),
    back = swung([0, 0.45, 0]);
  const block: Vec = [HALF - 0.01, 0.45, HALF - 0.01];
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const axes = [...mine, ...theirs, ...mine.flatMap((a) => theirs.map((b) => cross(a, b)))].filter((v) => Math.hypot(...v) > 0.05);
  // Apart as soon as one axis separates them; find the nearest place where one does.
  let least = Infinity;
  for (const raw of axes) {
    const far = Math.hypot(...raw),
      axis = raw.map((v) => v / far) as Vec;
    const span = mine.reduce((n, v, k) => n + Math.abs(dot(v, axis)) * half[k], 0) + theirs.reduce((n, v, k) => n + Math.abs(dot(v, axis)) * block[k], 0) - 0.015;
    const gap = dot([at[0] + middle[0] - end[0] - back[0], at[1] + middle[1] - end[1] - back[1], at[2] + middle[2] - end[2] - back[2]], axis);
    if (Math.abs(gap) >= span) return 0;
    const speed = dot(mine[1], axis);
    if (Math.abs(speed) < 1e-3) continue;
    least = Math.min(least, (Math.sign(speed) * span - gap) / speed);
  }
  return least === Infinity ? 0 : Math.max(0, least);
}
// How far to bend at the waist so that a hand gets to a point in character space.
export function lean(to: Vec, side: number, hip: Vec = [0, HIP, 0]) {
  const miss = (a: number) => {
    const p = fromTorso(shoulder(side), { hip, torso: [a, 0, 0] });
    return Math.hypot(to[0] - p[0], to[1] - p[1], to[2] - p[2]) - ARM - STRETCH + 0.02;
  };
  let bend = 0;
  while (bend < 0.95 && miss(bend) > 0) bend += 0.02;
  return bend;
}

export const THIGH = 0.64; // hip to knee of someone sitting on a chair
export const DROP = 0.13; // how much lower that knee is, so the legs do not hide the body
export type Foot = { x: number; y: number; z: number; pitch: number; bend: number; raise: number; hinge: number };
export type Leg = { top: Vec; knee: Vec | null; ankle: Vec; foot: Vec; pitch: number };
// The leg between the waist and a foot. `raise` lifts its upper end into the
// torso for sitting. `bend` keeps the leg's length by folding the knee; at 0 a
// short leg is squeezed instead, which is right for small steps. `hinge` puts the
// knee ahead of the hip, as on a chair.
export function legOf(foot: Foot, hip: Vec, side: number): Leg {
  const top: Vec = [side * STANCE + hip[0], hip[1] + foot.raise, hip[2]];
  const sole: Vec = [side * STANCE + foot.x, foot.y, foot.z];
  const ankle: Vec = [sole[0], sole[1] + ANKLE * Math.cos(foot.pitch), sole[2] + ANKLE * Math.sin(foot.pitch)];
  const dy = ankle[1] - top[1],
    dz = ankle[2] - top[2],
    far = Math.max(1e-6, Math.hypot(dy, dz));
  const out = foot.bend * Math.sqrt(Math.max(0, (LEG / 2) ** 2 - (far / 2) ** 2));
  const folded: Vec = [(top[0] + ankle[0]) / 2, (top[1] + ankle[1]) / 2 + (out * dz) / far, (top[2] + ankle[2]) / 2 - (out * dy) / far];
  const seated: Vec = [folded[0], top[1] - DROP, top[2] + THIGH];
  const knee = out > 0.012 || foot.hinge > 0.01 ? (folded.map((v, i) => mix(v, seated[i], foot.hinge)) as Vec) : null;
  return { top, knee, ankle, foot: sole, pitch: foot.pitch };
}
