import type { Episode } from './timeline';
// What the editor and Remotion Studio show before a script or project is opened.
export const blank: Episode = {
  title: 'Untitled film',
  actor: 'avi',
  scene: 'harbor',
  voice: null,
  shots: [{ frames: 90, action: 'idle', camera: 'wide', caption: '', label: '' }],
};
