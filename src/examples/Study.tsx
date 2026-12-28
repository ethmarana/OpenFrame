import {ThreeCanvas} from '@remotion/three';
import {AbsoluteFill, Composition, registerRoot,
  useCurrentFrame} from 'remotion';
import first from '../../episodes/episode01.json';

type Episode = typeof first;
const duration = (e: Episode) =>
  e.shots.reduce((sum, s) => sum + s.frames, 0);

function locate(shots: Episode['shots'], frame: number) {
  let start = 0;
  for (const shot of shots) {
    const end = start + shot.frames;
    if (frame < end) {
      const local = frame - start;
      const u = local / Math.max(1, shot.frames - 1);
      return {shot, local, u};
    }
    start = end;
  }
  throw new RangeError('Frame past end');
}

const Study = ({shots}: Episode) => {
  const {shot, u} = locate(shots, useCurrentFrame());
  const z = shot.action === 'walk' ? -3 * (1 - u) : 0;
  const tilt = shot.action === 'wish' ? 0.5 * u : 0;
  const big = shot.action === 'react';
  return <AbsoluteFill>
    <ThreeCanvas width={1080} height={1920}>
      <color attach="background" args={['#103d3a']} />
      <directionalLight position={[2, 3, 4]} intensity={3} />
      <mesh position={[0, 0, z]} rotation={[tilt, 0.4, 0]}
        scale={big ? 1.5 : 1}>
        <boxGeometry args={[1.6, 1.6, 1.6]} />
        <meshStandardMaterial color={big ? 'gold' : 'coral'} />
      </mesh>
    </ThreeCanvas>
    <AbsoluteFill style={{color: 'white', textAlign: 'center',
      font: 'bold 74px sans-serif', padding: '230px 60px 320px',
      justifyContent: 'space-between'}}>
      <div>{shot.label}</div>
      <div>{shot.caption}</div>
    </AbsoluteFill>
  </AbsoluteFill>;
};

const Root = () => (
  <Composition id="Study" component={Study} width={1080}
    height={1920} fps={30} defaultProps={first}
    durationInFrames={duration(first)}
    calculateMetadata={({props}) => ({
      durationInFrames: duration(props)
    })} />
);
registerRoot(Root);
