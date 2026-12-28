import type { Episode } from '../timeline.ts';
import type { SceneProject } from './schema.ts';

// Old projects draw through the v2 runtime. This covers visuals only: their
// audio is still scored from the original shots, so files are never rewritten.
export function migrate(ep: Episode): SceneProject {
  const used = [...new Set(ep.shots.map((s) => s.actor ?? ep.actor))];
  return {
    version: 2,
    title: ep.title,
    characterStyle: ep.characterStyle,
    audio: ep.audio,
    voice: ep.voice,
    cast: used.map((id) => ({ id, model: id })),
    objects: [],
    shots: ep.shots.map((s) => {
      const who = s.actor ?? ep.actor;
      return {
        location: s.scene ?? ep.scene,
        frames: s.frames,
        caption: s.caption,
        speaker: who,
        label: s.label,
        labelStyle: s.action === 'react' ? 'reveal' : s.action === 'treadmill' ? 'counter' : 'plain',
        ...(s.cueWord === undefined ? {} : { labelAt: { word: s.cueWord } }),
        characters: [{ id: who, at: [0, 0, 0], facing: 0, color: s.color }],
        camera: { type: s.camera, target: who },
        lighting: 'natural',
        events: s.action === 'idle' ? [] : [{ do: 'act', at: 0, who, action: s.action }],
      };
    }),
  };
}
