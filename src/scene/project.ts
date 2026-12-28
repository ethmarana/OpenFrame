import { checkProject, duration, FPS, MAX_FRAMES, MIN_CUT, type Episode } from '../timeline.ts';
import type { Word } from '../audio/captions.ts';
import { compile } from './compile.ts';
import { sceneSchema, type SceneEvent, type SceneProject } from './schema.ts';

export type Project = Episode | SceneProject;
export const isScene = (p: Project): p is SceneProject => 'version' in p;

// References, ownership and timing that a JSON schema cannot express.
export function assertPlayable(project: SceneProject, words: Word[] = []) {
  const { issues } = compile(project, words);
  if (issues.length) throw Error('Scene problems:\n- ' + issues.join('\n- '));
  return project;
}
export function checkScene(data: unknown): SceneProject {
  const project = sceneSchema.parse(data);
  if (
    project.voice !== null ||
    project.shots.some((s) => s.frames < MIN_CUT) ||
    duration(project) > MAX_FRAMES
  )
    throw Error('Use shots of at least a fifth of a second, at most 2 minutes total and no voice file.');
  return assertPlayable(project);
}
// Remove events that cannot happen, for instance after a line was edited or a
// shot deleted. A bad word anchor only moves its event to the start.
export function repair(project: SceneProject, words: Word[] = []) {
  let dropped = 0;
  for (;;) {
    const { failed, absent } = compile(project, words);
    if (absent.length) {
      // Someone or something was deleted elsewhere: fall back to framing everyone.
      const gone = (line: number, id: string) => absent.some((a) => a.line === line && a.id === id);
      const shots = project.shots.map((s, line) => {
        const targets = [s.camera.target ?? []].flat().filter((id) => !gone(line, id));
        return {
          ...s,
          speaker: s.speaker && gone(line, s.speaker) ? undefined : s.speaker,
          camera: { type: s.camera.type, ...(targets.length ? { target: targets } : {}) },
        };
      });
      dropped += absent.length;
      project = { ...project, shots };
      continue;
    }
    if (!failed.length) return { project, dropped };
    // Events waiting on a failed one get another chance once it is gone.
    const now = failed.filter((x) => x.word || typeof x.event.at !== 'object' || !('after' in x.event.at));
    const chosen = now.length ? now : failed;
    dropped += chosen.length;
    const shots = project.shots.map((s, line) => {
      const mine = new Map(chosen.filter((x) => x.line === line).map((x) => [x.event, x]));
      if (!mine.size) return s;
      const gone = new Set([...mine.values()].flatMap((x) => (x.word ? [] : (x.event.id ?? []))));
      const events = s.events.flatMap((e): SceneEvent[] => {
        const bad = mine.get(e);
        if (bad && !bad.word) return [];
        const waits = typeof e.at === 'object' && 'after' in e.at && gone.has(e.at.after);
        return [bad || waits ? { ...e, at: 0 } : e];
      });
      return { ...s, events };
    });
    project = { ...project, shots };
  }
}

// A comfortable length for a line before its narration exists.
export function readingFrames({ caption, continues }: { caption: string; continues?: boolean }) {
  const count = caption.split(/\s+/).filter(Boolean).length;
  return count ? Math.max(continues ? 12 : 45, Math.round((count / 2.6) * FPS) + 8) : 60;
}

// Give automatic shots time to finish their actions, but not so long that the video
// goes quiet. The limit does not depend on earlier builds.
const WAIT = 40;
export function settle(project: SceneProject, wordsFor: (p: SceneProject) => Word[] = () => []) {
  const limit = project.shots.map((s) => Math.max(s.frames, (s.caption ? readingFrames(s) : 45) + WAIT));
  for (let i = 0; i < 24; i++) {
    const { shots } = compile(project, wordsFor(project));
    const next = shots.map(({ shot, wants }, n) =>
      shot.auto ? Math.max(shot.frames, Math.min(wants, limit[n])) : shot.frames,
    );
    if (next.every((f, n) => f === project.shots[n].frames)) break;
    project = { ...project, shots: project.shots.map((s, n) => ({ ...s, frames: next[n] })) };
  }
  return project;
}

// Accept either project format. A file without a version is version 1.
export function checkAny(data: unknown): Project {
  return data && typeof data === 'object' && 'version' in data ? checkScene(data) : checkProject(data);
}
