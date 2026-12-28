// Neutral version 1 projects. Saved files in this format must keep opening.
import { actors, cameras, locations } from '../src/timeline.ts';
// Every action version 1 files could hold when they were written.
const actions = ['idle', 'walk', 'wave', 'look', 'point', 'jump', 'dance', 'wish', 'react', 'treadmill'];
const make = (title, shots) => ({ title, actor: 'avi', scene: 'harbor', voice: null, shots });
const shot = (i, frames, patch) => ({
  frames,
  actor: actors[i % actors.length],
  scene: locations[i % locations.length],
  action: actions[i % actions.length],
  camera: cameras[i % cameras.length],
  label: '',
  caption: 'Test line number ' + (i + 1) + '.',
  ...patch,
});
export const short = make('Three shots', [
  { frames: 60, action: 'walk', camera: 'wide', label: 'ONE', caption: 'One.' },
  { frames: 30, action: 'look', camera: 'close', label: 'TWO', caption: 'Two.' },
  { frames: 60, action: 'react', camera: 'push', label: 'THREE', caption: 'Three.' },
]);
export const film = make('Ten shots', Array.from({ length: 10 }, (_, i) => shot(i, i % 2 ? 105 : 75)));
export const long = make('Two minutes', Array.from({ length: 40 }, (_, i) => shot(i, 90)));
export const treadmill = {
  ...make('Treadmill', [
    { frames: 99, action: 'treadmill', camera: 'wide', label: '$1,245', caption: 'A dollar for every step.' },
    { frames: 72, action: 'react', camera: 'close', label: '', caption: 'Wow.' },
  ]),
  characterStyle: 'town',
  actor: 'chef',
  scene: 'bakery',
  audio: { narrator: 'am_michael', speed: 1.18, captions: 'bubble', effects: true, fxLevel: 0.47, voiceLevel: 1 },
};
