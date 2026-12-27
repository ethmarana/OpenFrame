import {ThreeCanvas} from '@remotion/three';
import {Composition, registerRoot, useCurrentFrame} from 'remotion';

const Box = () => {
  const f = useCurrentFrame();
  return (
    <ThreeCanvas width={1080} height={1920}>
      <color attach="background" args={['#103d3a']} />
      <directionalLight position={[2, 3, 4]} intensity={3} />
      <mesh rotation={[0.3, f * 0.03, 0]}>
        <boxGeometry args={[2, 2, 2]} />
        <meshStandardMaterial color="#ff8739" />
      </mesh>
    </ThreeCanvas>
  );
};

const Root = () => (
  <Composition id="Box" component={Box} width={1080}
    height={1920} fps={30} durationInFrames={150} />
);
registerRoot(Root);
