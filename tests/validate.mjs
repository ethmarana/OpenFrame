import {readFileSync, existsSync} from 'node:fs';
import {episodeSchema, duration} from '../src/timeline.ts';
const path = process.argv[2] ?? 'episodes/episode01.json';
const episode = episodeSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
if (episode.voice && !existsSync('public/' + episode.voice)) {
  throw new Error('Missing media: public/' + episode.voice);
}
console.log(episode.title, '|', duration(episode), 'frames |', duration(episode)/30, 'seconds');
let start = 0;
for (const shot of episode.shots) {
  console.log(start + '..' + (start + shot.frames - 1), shot.action, shot.camera, shot.label);
  start += shot.frames;
}
