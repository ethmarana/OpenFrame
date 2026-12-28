import { checkProject, duration, MAX_FRAMES, MIN_SHOT, type Episode } from '../timeline.ts';
import type { Word } from '../audio/captions.ts';
import { compile } from './compile.ts';
import { sceneSchema, type SceneProject } from './schema.ts';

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
    project.shots.some((s) => s.frames < MIN_SHOT) ||
    duration(project) > MAX_FRAMES
  )
    throw Error('Use shots of at least half a second, at most 2 minutes total and no voice file.');
  return assertPlayable(project);
}
// Accept either project format. A file without a version is version 1.
export function checkAny(data: unknown): Project {
  return data && typeof data === 'object' && 'version' in data ? checkScene(data) : checkProject(data);
}
