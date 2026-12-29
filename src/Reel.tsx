import { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Html5Audio, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { RenderEpisode } from './audio/captions';
import { VIEW } from './render/camera';
import { CameraRig } from './render/CameraRig';
import { Captions } from './render/Captions';
import { Grade, Light } from './render/Light';
import { Stage } from './render/Stage';
import { compile } from './scene/compile';
import { evaluate } from './scene/evaluate';
import { migrate } from './scene/migrate';
import { Atmosphere } from './scenes/Atmosphere';
import { Scene } from './scenes/Scene';

// Assembles one frame. Each layer lives in src/render/.
export function Reel(
  props: RenderEpisode & {
    preview?: { url: string; words: NonNullable<RenderEpisode['track']>['words'] };
  },
) {
  const { shots, voice, audio, track, preview } = props;
  const source = track ? staticFile(track.file) : preview?.url;
  const words = track?.words ?? preview?.words;
  const scene = useMemo(
    () => compile('version' in props ? props : migrate(props), words),
    // The player passes a new props object per frame; the project inside it is stable.
    [shots, words, props.characterStyle, ...('version' in props ? [props.cast, props.objects, props.library, props.places] : [props.scene, props.actor])],
  );
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const snapshot = evaluate(scene, frame);
  const { shot, index } = snapshot.beat;
  const now = frame / fps;
  const word = words?.find((w) => w.line === index && w.s <= now && now < w.e);
  const open = word
    ? Math.sin((Math.PI * (now - word.s)) / (word.e - word.s)) * (0.74 - 0.26 * Math.cos(36 * now))
    : 0;
  // The canvas stays mounted, so the preview does not rebuild the scene afterwards.
  const black = shot.camera.type === 'black';
  return (
    <AbsoluteFill>
      {snapshot.whip > 0 && (
        <svg width={0} height={0} style={{ position: 'absolute' }}>
          <filter id="whip" x="-10%" y="0" width="120%" height="100%">
            <feGaussianBlur stdDeviation={`${snapshot.whip * width * 0.07} 0`} />
          </filter>
        </svg>
      )}
      <AbsoluteFill style={snapshot.whip > 0 ? { filter: 'url(#whip)', transform: `scaleX(${1 + 0.35 * snapshot.whip})` } : undefined}>
      <ThreeCanvas
        shadows="percentage"
        width={width}
        height={height}
        flat
        dpr={1}
        camera={{ fov: VIEW.fov }}
      >
        <CameraRig {...snapshot.camera} />
        <Scene scene={shot.location} place={shot.place} story={scene} line={index} />
        <Atmosphere scene={shot.location} frame={frame} />
        <Light scene={scene} snapshot={snapshot} frame={frame} />
        <Stage snapshot={snapshot} open={open} />
      </ThreeCanvas>
      </AbsoluteFill>
      <Grade snapshot={snapshot} />
      {black ? <AbsoluteFill style={{ backgroundColor: '#000000' }} /> : <Captions scene={scene} snapshot={snapshot} words={words} style={audio?.captions} />}
      {source && <Html5Audio src={source} />}
      {voice && <Audio src={staticFile(voice)} />}
    </AbsoluteFill>
  );
}
