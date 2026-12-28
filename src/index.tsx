import { Composition, registerRoot } from 'remotion';
import first from '../episodes/signal.json';
import { duration } from './timeline';
import { renderSchema } from './audio/captions';
import { assertPlayable } from './scene/project';
import { Reel } from './Reel';

const defaults = renderSchema.parse(first);

const Root = () => (
  <Composition
    id="Reel"
    component={Reel}
    width={1080}
    height={1920}
    fps={30}
    defaultProps={defaults}
    durationInFrames={duration(defaults)}
    calculateMetadata={({ props }) => {
      // Remotion merges the default sample into every input. Its version 1 fields
      // do not belong in a scene.
      const { scene, actor, ...rest } = props as Record<string, unknown>;
      const episode = renderSchema.parse('version' in props ? rest : props);
      if ('version' in episode) assertPlayable(episode, episode.track?.words);
      return { props: episode, durationInFrames: duration(episode) };
    }}
  />
);

registerRoot(Root);
