import { functionNames } from '../animation/code.ts';
import { actionNames, library as acting } from '../animation/library.ts';
import { bodyAt, channels, moveSchema, partsAt, posed, read, ways } from '../animation/moves.ts';
import { perform } from '../animation/Movement.ts';
import { boundsOf } from '../library/registry.ts';

// Animation the assistant writes for a script: how it is asked for, and how it is
// measured before anybody sees it. The language is in src/animation/code.ts.

export const movePrompt = (known) =>
  [
    'MOVES are the animation of this video, and yours to write. The engine draws the models, the light and the captions; how things move is up to you. Everyday acting is there already: ' +
      actionNames.map((a) => a + (/^\w+$/.test(acting[a].about) ? '' : ' (' + acting[a].about + ')')).join(', ') +
      '; also walking to places, giving, taking, riding, growing. Write a move for each thing that happens in the script and is not in that list, and for the two or three moments the story turns on, where a general gesture would be weak: a claw that drops and misses, a door that swings open, a car that shakes, somebody who flies, faints, spins, is thrown back or sneaks a look. At most 12.' +
      (known.length ? ' These exist and can be used again: ' + known.map((m) => m.id + ' (' + (m.prop ?? m.who) + ': ' + m.about + ')').join(', ') + '.' : ''),
    'A move is code in a small language: one `name = formula` per line, # for comments. Given are t (seconds since it began), p (0 to 1 through it), d (its length in seconds), clock (seconds of the video). Functions: ' +
      functionNames.join(', ') +
      '. smooth(a, b, x) eases from 0 to 1 while x goes from a to b, bump(a, b, x) goes up to 1 and back to 0, back(a, b, x) arrives with an overshoot, bounce(a, b, x) lands and bounces, spring(a, speed, x) arrives and wobbles, noise(x) wanders between -1 and 1. sin and cos take radians. There are also + - * / %, comparisons, && || ! and a ? b : c. Any other name you set is a helper for the lines below it.',
    'For `who` "object" the outputs are group.way: a group is the `group` name of parts of the prop in `prop`, or "all" for the whole thing; the ways are ' +
      ways.join(', ') +
      '. x, y, z are shifts in units from where the parts are built, pitch, yaw, roll are degrees around the joint, scale is 1 at rest, show 0 hides. A prop of yours that moves names its moving parts by `group` and gives in `joints` the point each group turns around, such as the hinge of a lid. A move with "all" only may leave `prop` empty and then fits any object. To move a part of something, make that thing yourself with groups, even if the library has a similar one that stands still.',
    'For `who` "character" the outputs are ' +
      channels.join(', ') +
      '. body.* moves the whole figure: y lifts it off the ground, turn, flip (forward) and roll are degrees. hip.y sinks into the knees, 0 to -0.6. torso.bend forward, torso.lean and head.tilt sideways, head.nod down. arm.*.raise is 0 hanging, 90 straight ahead, 180 up; arm.*.out is sideways. hand.*.x y z puts a hand at a point instead: x is minus for the right hand, shoulders are at y 1.7, the ground is y 0, forward is +z; target.x, target.y, target.z is the point of what the move is aimed at. foot.*.y lifts a foot, foot.*.point tips its toes down, 0 to 60. A head is at y 2.2.',
    'Move well: a small wind-up the other way first, then fast, then settle with back or spring; things that fall get faster (t * t); nothing jumps from one frame to the next. Everything begins at rest: every output is 0 at t 0 (scale 1). `mode` once must end at rest again; hold stays as it ends (an open door); loop must end as it begins (hovering, spinning). Keep `seconds` short, 0.5 to 2.5 for most.',
    'EXAMPLE, a claw that drops, closes on nothing and comes back: down = smooth(0.2, 0.9, t) - smooth(1.5, 2.3, t)\\nclaw.y = -1.1 * down\\nclaw.yaw = 6 * sin(9 * t) * down\\nleft-finger.roll = 25 * bump(0.9, 1.6, t)',
  ].join('\n');

const FRAMES = 30;
// What is wrong with a move, in words its writer can act on. `prop` is the thing it moves.
export function moveFaults(move, prop) {
  const out = [];
  const total = Math.max(2, Math.round(move.seconds * FRAMES));
  const { outputs, run } = read(move);
  const groups = new Set(prop?.model.type === 'parts' ? prop.model.parts.map((p) => p.group).filter(Boolean) : []);
  if (move.who === 'object') {
    const unknown = [...new Set(outputs.map((o) => o.split('.')[0]))].filter((g) => g !== 'all' && !groups.has(g));
    if (unknown.length) out.push('no part of ' + (prop ? prop.id : 'any object') + ' has the group ' + unknown.join(', ') + (groups.size ? '; it has ' + [...groups].join(', ') : ''));
  }
  const at = (f) => {
    const t = Math.min(f / FRAMES, move.seconds * (move.mode === 'loop' ? 0.9999 : 1));
    return run({ t, p: t / move.seconds, d: move.seconds, clock: 1 + f / FRAMES, 'target.x': 0, 'target.y': 1.4, 'target.z': 1.5 });
  };
  const frames = Array.from({ length: total + 1 }, (_, f) => at(f));
  const angle = (o) => /(pitch|yaw|roll|turn|flip|bend|lean|nod|tilt|raise|out|point)$/.test(o);
  const still = (o) => (/scale|show/.test(o) ? 1 : /^hand\./.test(o) ? undefined : 0);
  // A whole turn is as good as none.
  const off = (o, v) => (still(o) === undefined ? 0 : angle(o) ? Math.abs((((v + 180) % 360) + 360) % 360 - 180) / 60 : Math.abs(v - still(o)));
  const least = Math.max(...outputs.map((o) => Math.max(...frames.map((v) => v[o])) - Math.min(...frames.map((v) => v[o]))));
  if (least < 0.02) out.push('nothing moves enough to be seen');
  for (const o of outputs) {
    if (/show$/.test(o)) continue;
    const jump = Math.max(...frames.slice(1).map((v, i) => Math.abs(v[o] - frames[i][o])));
    if (jump > (angle(o) ? 48 : 0.75)) out.push(o + ' jumps by ' + jump.toFixed(2) + ' within one frame');
    if (move.mode !== 'loop' && off(o, frames[0][o]) > 0.12) out.push(o + ' does not begin at rest');
    if (move.mode === 'once' && off(o, frames[total][o]) > 0.12) out.push(o + ' does not end at rest');
    if (move.mode === 'loop' && Math.abs(frames[total][o] - frames[0][o]) > (angle(o) ? 12 : 0.12) && !(angle(o) && off(o, frames[total][o] - frames[0][o]) < 0.2) && !/clock/.test(move.code)) out.push(o + ' does not end the loop where it began');
  }
  if (move.who === 'object' && prop?.model.type === 'parts' && !out.some((x) => x.startsWith('no part'))) {
    const { parts, joints } = prop.model;
    let low = 0;
    for (let f = 0; f <= total; f += 2) {
      const pose = partsAt(move, f / FRAMES, 1);
      low = Math.min(low, boundsOf(posed(parts, pose, joints)).min[1] + (pose.all?.at[1] ?? 0));
    }
    if (low < -0.12) out.push('it goes ' + (-low).toFixed(2) + ' into the ground');
  }
  if (move.who === 'character') {
    let low = 0, inside = 0;
    for (let f = 0; f <= total; f += 2) {
      const act = { action: 'custom', start: -30, end: 1e6, play: (c) => bodyAt(move, f / FRAMES, 1, c.target).part };
      const m = perform([act], f);
      const { whole } = bodyAt(move, f / FRAMES, 1);
      if (whole.flip || whole.roll) continue;
      for (const s of [-1, 1]) {
        const [x, y, z] = m.hand(s);
        low = Math.min(low, y + whole.shift[1]);
        if (Math.abs(x) < 0.3 && y > 1.05 && y < 1.8 && Math.abs(z) < 0.15) inside++;
      }
    }
    if (low < -0.1) out.push('a hand goes into the ground');
    if (inside > 3) out.push('a hand goes through the chest');
  }
  return out;
}
export function parseMove(raw) {
  const result = moveSchema.safeParse(raw);
  if (result.success) return result.data;
  throw Error(result.error.issues.map((i) => i.message).join(' '));
}
