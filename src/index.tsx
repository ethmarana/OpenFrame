import {Composition, registerRoot} from 'remotion';
import first from '../episodes/signal.json';
import {duration, episodeSchema} from './timeline';
import {Reel} from './Reel';

const defaults = episodeSchema.parse(first);

const Root = () => (
  <Composition
    id="Reel" component={Reel}
    width={1080} height={1920} fps={30}
    defaultProps={defaults}
    durationInFrames={duration(defaults)}
    calculateMetadata={({props}) => {
      const episode = episodeSchema.parse(props);
      return {props: episode, durationInFrames: duration(episode)};
    }}
  />
);

registerRoot(Root);
