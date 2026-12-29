import { compile, pointAt } from '../scene/compile.ts';
import { tools } from './manifest/actions.mjs';
import { onTop } from './manifest/models.mjs';

// Common sense a plan can lack: a seat under whoever sits, a machine within reach of
// whoever uses it, and hands that hold something only while the story needs it.
// Works on a project that is not yet checked, and never changes the words.
// `loose` lists the objects for which the plan gave no place.
export function makeSense(project, { props, places }, text = '', loose = []) {
  return hands(reach(seats(found(project, loose), props, text), props, places));
}

// Nothing lies in the road because the plan forgot to place it: whoever uses it first
// has it with them, and what nobody uses is not there.
function found(project, loose) {
  for (const id of loose) {
    const o = project.objects.find((x) => x.id === id);
    if (!o?.at) continue;
    const names = (e) => e.object === id || e.target === id;
    const line = project.shots.findIndex((s) => s.events.some(names));
    if (line < 0) {
      if (project.shots.some((s) => [s.camera.target ?? []].flat().includes(id))) continue;
      project = { ...project, objects: project.objects.filter((x) => x !== o) };
      continue;
    }
    const first = project.shots[line].events.find(names);
    if (!['take', 'give', 'put'].includes(first.do) || !project.shots[line].characters.some((c) => c.id === first.who)) continue;
    const { at, ...rest } = o;
    const objects = project.objects.map((x) => (x === o ? { ...rest, location: project.shots[line].location, holder: first.who } : x));
    // Already in hand: what waited for the taking starts when it would have.
    const shots = project.shots.map((s, i) =>
      i !== line || first.do !== 'take' ? s : { ...s, events: s.events.filter((e) => e !== first).map((e) => (first.id && e.at?.after === first.id ? { ...e, at: first.at } : e)) },
    );
    project = { ...project, objects, shots };
  }
  return project;
}

const FLOOR = /\b(on|onto) (the|a|her|his|their|my) (\w+ )?(floor|ground|grass|rug|carpet|sand|snow|curb|sidewalk|pavement|steps?|stairs)\b/i;
const known = (props) => new Map(props.map((p) => [p.id, p]));
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const half = (parts, k) => Math.max(...parts.map((p) => Math.abs(p.at[k]) + p.size[k] / 2));
// A cup can stand on a closed laptop, but nobody sits down at one.
// Something wide with a top at sitting height: not a laptop, and not a washing machine.
const isTable = (prop) => Boolean(prop?.desk) && half(prop.parts, 0) > 0.7 && Math.max(...prop.parts.map((p) => p.at[1] + p.size[1])) < 1.9;
const tablesIn = (project, table, location) => project.objects.filter((o) => o.location === location && o.at && isTable(table.get(o.prop)));
// The first event of its kind for each shot, with where its actor is by then.
const stands = (compiled, line, e) => {
  const at = compiled.findIndex((c, i) => i >= line && c.timed.some((t) => t.event === e));
  if (at < 0) return;
  const actor = compiled[at].actors.get(e.who);
  const { start } = compiled[at].timed.find((t) => t.event === e);
  return actor && { actor, start, at: pointAt(actor.position, start) };
};

function seats(project, props, text) {
  if (FLOOR.test(text) || !props.some((p) => p.id === 'chair')) return project;
  const table = known(props);
  const { shots: compiled } = compile(project);
  const added = new Map(); // place and person, to their chair
  const shots = project.shots.map((s, line) => {
    let { characters } = s;
    const events = s.events.map((e) => {
      if (e.do !== 'act' || e.action !== 'sit' || e.target) return e;
      const here = stands(compiled, line, e);
      if (!here || here.actor.acts.some((a) => a.seat && a.start <= here.start + 1 && a.end > here.start)) return e;
      const key = s.location + ' ' + e.who;
      if (!added.has(key)) {
        // Only at a table: elsewhere someone may well sit on the ground.
        const near = tablesIn(project, table, s.location).sort((a, b) => flat(a.at, here.at) - flat(b.at, here.at))[0];
        if (!near || flat(near.at, here.at) > 2.8) return e;
        const { parts } = table.get(near.prop);
        const turn = ((near.facing ?? 0) * Math.PI) / 180;
        const [dx, dz] = [here.at[0] - near.at[0], here.at[2] - near.at[2]];
        // The side of the table they are on, in the table's own directions.
        const own = [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)];
        const [w, d] = [half(parts, 0), half(parts, 2)];
        const across = Math.abs(own[0]) / w >= Math.abs(own[1]) / d;
        const spot = across
          ? [Math.sign(own[0] || 1) * (w + 0.5), Math.max(-d + 0.3, Math.min(d - 0.3, own[1]))]
          : [Math.max(-w + 0.4, Math.min(w - 0.4, own[0])), Math.sign(own[1] || 1) * (d + 0.5)];
        const at = [near.at[0] + spot[0] * Math.cos(turn) + spot[1] * Math.sin(turn), near.at[1], near.at[2] - spot[0] * Math.sin(turn) + spot[1] * Math.cos(turn)];
        const inward = across ? [-Math.sign(spot[0]), 0] : [0, -Math.sign(spot[1])];
        const facing = Math.round(((Math.atan2(inward[0], inward[1]) + turn) * 180) / Math.PI);
        const taken = new Set([...project.objects, ...project.cast, ...added.values()].map((o) => o.id));
        let id = 'chair-of-' + e.who;
        for (let n = 2; taken.has(id); n++) id = 'chair-of-' + e.who + '-' + n;
        added.set(key, { id, prop: 'chair', location: s.location, at, facing });
      }
      const chair = added.get(key);
      characters = characters.map((c) => (c.id === e.who && c.at ? { id: c.id, at: [chair.at[0], c.at[1], chair.at[2]], facing: chair.facing } : c));
      return { ...e, target: chair.id };
    });
    return { ...s, characters, events };
  });
  return added.size ? { ...project, shots, objects: [...project.objects, ...added.values()] } : project;
}

// What someone types on stands in front of them, not across the room.
function reach(project, props, places) {
  const table = known(props);
  const { shots: compiled } = compile(project);
  const moved = new Map();
  project.shots.forEach((s, line) => {
    for (const e of s.events) {
      if (e.do !== 'act' || e.action !== 'type' || typeof e.target !== 'string' || moved.has(e.target)) continue;
      const tool = project.objects.find((o) => o.id === e.target && o.at && !isTable(table.get(o.prop)));
      const here = tool && stands(compiled, line, e);
      if (!here || (tool.location === s.location && flat(tool.at, here.at) < 1.8)) continue;
      const spots = [
        ...tablesIn(project, table, s.location).map((o) => ({ by: flat(o.at, here.at) - 0.6, at: onTop(table.get(o.prop).parts, o.at, [here.at[0], 0, here.at[2]]) })),
        ...(places.find((p) => p.id === s.location)?.surfaces ?? []).map((r) => ({ by: flat(r.at, here.at), at: r.at })),
      ].sort((a, b) => a.by - b.by);
      if (spots[0]?.by < 1.6) moved.set(tool.id, { ...tool, location: s.location, at: spots[0].at });
    }
  });
  return moved.size ? { ...project, objects: project.objects.map((o) => moved.get(o.id) ?? o) } : project;
}

// Out of sight in the scenes that have no use for it. What was taken or given stays
// once it is there: that belongs to the story. A scene is judged as a whole, so
// nothing comes and goes between two cuts.
function hands(project) {
  const scenes = [];
  project.shots.forEach((s, i) => {
    if (scenes.length && s.location === project.shots[i - 1].location) scenes.at(-1).push(i);
    else scenes.push([i]);
  });
  const before = project.shots.map(() => []);
  const events = project.shots.flatMap((s) => s.events);
  for (const o of project.objects) {
    if (!o.holder || events.some((e) => e.do === 'set' && e.target === o.id && e.visible !== undefined)) continue;
    const others = project.objects.filter((x) => x !== o && x.holder === o.holder);
    // Reading needs what they read, not the cup in their other hand.
    const uses = (e) => {
      const tool = e.do === 'act' && e.who === o.holder && tools[e.action];
      return tool && (o.prop === tool || !others.some((x) => x.prop === tool));
    };
    const holds = (s) => s.characters.some((c) => c.id === o.holder);
    const needs = (s) =>
      s.events.some((e) => e.object === o.id || e.target === o.id || uses(e)) || [s.camera.target ?? []].flat().includes(o.id) || (s.location === o.location && holds(s));
    const wanted = scenes.map((lines) => lines.some((i) => needs(project.shots[i])));
    if (!wanted.includes(true)) continue;
    const passed = scenes.findIndex((lines) => lines.some((i) => project.shots[i].events.some((e) => e.object === o.id && ['take', 'give', 'put'].includes(e.do))));
    let shown = true;
    scenes.forEach((lines, n) => {
      const line = lines.find((i) => holds(project.shots[i]));
      const visible = wanted[n] || (passed >= 0 && n > passed);
      if (visible === shown || (line === undefined && !visible)) return;
      before[visible ? lines[0] : line].push({ do: 'set', target: o.id, visible, at: 0 });
      shown = visible;
    });
  }
  if (!before.some((l) => l.length)) return project;
  return { ...project, shots: project.shots.map((s, i) => ({ ...s, events: [...before[i], ...s.events] })) };
}
