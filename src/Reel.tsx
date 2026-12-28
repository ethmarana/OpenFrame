import { Atmosphere } from './scenes/Atmosphere';
import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { WordCaptions } from './audio/WordCaptions';
import { wordFrame, type RenderEpisode } from './audio/captions';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Html5Audio, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Actor } from './characters/Actor';
import { Scene } from './scenes/Scene';
import { pose } from './animation/Movement';
import { locate, smooth, type Beat } from './timeline';

function Camera({ beat }: { beat: Beat }) {
  const camera = useThree((state) => state.camera);
  const mode = beat.shot.camera;
  const ease = smooth(beat.u);
  const z = pose(beat).gait.z;
  useLayoutEffect(() => {
    const config = {
      wide: [0.92 - 0.84 * ease, 1.61, 8.48, 1.39],
      push: [0.21, 1.86, 6.86 - 1.44 * ease, 1.76],
      close: [-0.17, 2.08, 4.62 - 0.24 * ease, 2.01],
      orbit: [-2.4 + 4.8 * ease, 1.49, 7.48, 1.39],
      pull: [0.14 + 0.94 * ease, 1.62 + 0.86 * ease, 6.16 + 2.63 * ease, 1.5],
    };
    const [x, y, distance, target] = config[mode];
    camera.position.set(x, y, z + distance);
    camera.lookAt(0, target, z);
    camera.updateMatrixWorld();
  }, [camera, mode, ease, z]);
  return null;
}

function Overlay({ beat, classic, revealAt }: { beat: Beat; classic: boolean; revealAt?: number }) {
  const { shot, local } = beat;
  const reveal = shot.action === 'react';
  const labelFrame = local - (revealAt === undefined ? 0 : revealAt - beat.start);
  const pop =
    reveal || revealAt !== undefined ? 1 + 0.08 * Math.sin(Math.min(1, labelFrame / 10) * Math.PI) : 1;
  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        fontFamily: 'Arial, sans-serif',
        fontWeight: 900,
        textAlign: 'center',
        color: '#1d2035',
      }}
    >
      {shot.label && labelFrame >= 0 && (
        <div
          style={{
            position: 'absolute',
            top: 135,
            background: reveal ? '#ffdb49' : '#fff7da',
            fontSize: shot.label.length > 9 ? 57 : 68,
            padding: '13px 42px',
            borderRadius: 44,
            border: '10px solid #1d2035',
            boxShadow: '0 12px 0 #1d2035',
            transform: 'scale(' + pop + ')',
          }}
        >
          {shot.label}
        </div>
      )}
      {classic && shot.caption && (
        <div
          style={{
            position: 'absolute',
            bottom: 231,
            fontSize: shot.caption.length > 30 ? 56 : 64,
            borderRadius: 21,
            maxWidth: 905,
            padding: '16px 32px',
            lineHeight: 1.1,
            overflowWrap: 'anywhere',
            backgroundColor: '#19172df0',
            color: 'white',
          }}
        >
          {shot.caption}
        </div>
      )}
    </AbsoluteFill>
  );
}

export function Reel({
  shots,
  scene,
  actor,
  voice,
  audio,
  track,
  preview,
}: RenderEpisode & {
  preview?: { url: string; words: NonNullable<RenderEpisode['track']>['words'] };
}) {
  const source = track ? staticFile(track.file) : preview?.url;
  const words = track?.words ?? preview?.words;
  const animated = words?.length && (audio?.captions === 'phrase' || audio?.captions === 'word');
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const beat = locate(shots, frame);
  return (
    <AbsoluteFill>
      <ThreeCanvas width={width} height={height} flat dpr={1} camera={{ fov: 36 }}>
        <Camera beat={beat} />
        <Scene scene={beat.shot.scene ?? scene} />
        <Atmosphere scene={beat.shot.scene ?? scene} frame={frame} />
        <Actor actor={beat.shot.actor ?? actor} color={beat.shot.color} beat={beat} />
      </ThreeCanvas>
      <Overlay
        beat={beat}
        revealAt={wordFrame(words ?? [], beat.index, beat.shot.cueWord)}
        classic={!animated && audio?.captions !== 'off'}
      />
      {animated && words ? (
        <WordCaptions words={words} line={beat.index} single={audio?.captions === 'word'} />
      ) : null}
      {source && <Html5Audio src={source} />}
      {voice && <Audio src={staticFile(voice)} />}
    </AbsoluteFill>
  );
}
