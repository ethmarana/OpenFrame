import { read } from '../animation/moves.ts';
import { compile } from '../scene/compile.ts';

// Keeps the camera on written animation: something made for one moment has to be seen.
const whole = ['wide', 'low', 'high', 'pull', 'pan', 'track'];
const TOO_SHORT = 6;
const runs = (scene) => {
  // Every move with the shot it begins in, and the frames of the shot it takes.
  return scene.shots.map(({ timed, shot }) =>
    timed.flatMap(({ event: e, start }) => {
      if (e.do !== 'play' && e.do !== 'perform') return [];
      const move = scene.project.moves?.find((m) => m.id === e.move);
      return move && start < shot.frames ? [{ id: e.do === 'play' ? e.object : e.who, move, start, span: Math.round((e.seconds ?? move.seconds) * 30) }] : [];
    }),
  );
};
const viewOf = ({ id, move }) =>
  move.who === 'object' ? { type: 'insert', target: [id] } : { type: read(move).outputs.some((o) => /^(body|hip|foot)\./.test(o)) ? 'wide' : 'push', target: [id] };
const shows = (camera, { id, move }) => {
  const seen = [camera.target ?? []].flat();
  if (!seen.includes(id)) return false;
  const all = viewOf({ id, move }).type;
  return all === 'insert' ? camera.type === 'insert' || (seen.length < 2 && whole.includes(camera.type)) : all === 'push' || whole.includes(camera.type);
};
// The move still going on when a shot ends, and how long it goes on: what a wait shows.
export function going(scene) {
  const all = runs(scene);
  let at = 0;
  let now;
  return scene.shots.map(({ shot }, line) => {
    if (!shot.continues) now = undefined;
    for (const m of all[line]) if (m.move.mode !== 'loop') now = { ...m, until: at + m.start + m.span };
    at += shot.frames;
    return now && now.until - at > TOO_SHORT ? { camera: viewOf(now), frames: now.until - at } : undefined;
  });
}
export function showMoves(project) {
  if (!project.moves?.length) return project;
  const all = runs(compile(project));
  return {
    ...project,
    shots: project.shots.map((s, line) => {
      const mine = all[line].filter((m) => m.start < s.frames - TOO_SHORT);
      if (!mine.length || mine.some((m) => shows(s.camera, m))) return s;
      return { ...s, camera: viewOf(mine.find((m) => m.move.who === 'object') ?? mine[0]) };
    }),
  };
}
// The frames that tell a shot: its middle, or three moments when a move plays in it.
export function looksAt(project, words = []) {
  const scene = compile(project, words);
  let at = 0;
  return project.shots.map((s, line) => {
    const { actors, objects } = scene.shots[line];
    const plays = [...actors.values()].some((a) => a.acts.some((x) => x.move && x.end > 0 && x.start < s.frames && (x.move.mode === 'loop' || x.start + x.move.seconds * 30 > 0))) || [...objects.values()].some((o) => o.plays.some((p) => p.start < s.frames && p.start + p.move.seconds * 30 > 0));
    const from = at;
    at += s.frames;
    return (plays && s.frames >= 12 ? [0.15, 0.5, 0.88] : [0.5]).map((u) => from + Math.min(s.frames - 1, Math.floor(s.frames * u)));
  });
}
