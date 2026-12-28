import { TownActor } from './characters/TownActor';
import { Treadmill } from './props/Treadmill';
import { earnings } from './animation/treadmill';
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

function Camera({ beat, town, bakery }: { beat: Beat; town: boolean; bakery: boolean }) {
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
    const running = beat.shot.action === 'treadmill';
    const shop = mode === 'wide' && (bakery || running);
    const [x, y, distance, target] = shop ? [-0.48, 3.64, 10.35, 2.49] : config[mode];
    const extra = town && !shop ? (running ? 0.19 : 0) + (mode === 'close' ? 0.18 : 0.11) : 0;
    camera.position.set(x, y + extra, z + distance + (town && mode === 'close' ? 0.36 : 0));
    camera.lookAt(shop ? -0.48 : 0, target + extra, z);
    camera.updateMatrixWorld();
  }, [camera, mode, ease, z, town, bakery, beat.shot.action]);
  return null;
}

function Overlay({ beat, classic, revealAt }: { beat: Beat; classic: boolean; revealAt?: number }) {
  const { shot, local } = beat;
  const cash = shot.action === 'treadmill' ? earnings(shot.label, local) : null;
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
      {cash && labelFrame >= 0 && (
        <>
          <div
            style={{
              position: 'absolute',
              top: '17%',
              minWidth: 420,
              padding: '9px 34px',
              border: '8px solid #53ff87',
              color: '#51ff81',
              background: '#19161a',
              borderRadius: 32,
              fontSize: cash.amount.length > 9 ? 62 : 86,
              WebkitTextStroke: '3px',
              transform: 'scale(' + (1 + 0.036 * Math.sin(cash.phase * Math.PI)) + ')',
            }}
          >
            {cash.amount}
          </div>
          {shot.camera === 'wide' &&
            [0, 1, 2].map((i) => {
              const age = cash.phase + i,
                step = cash.steps - i;
              if (step <= 0) return null;
              return (
                <div
                  key={step}
                  style={{
                    position: 'absolute',
                    left: (step % 2 ? 53 : 68) + '%',
                    top: 78 - age * 5.3 + '%',
                    fontSize: 97,
                    WebkitTextStroke: '22px #082c18',
                    paintOrder: 'stroke fill',
                    color: '#39ff74',
                    opacity: Math.min(1, 3 - age),
                    transform:
                      'translate(-50%,-50%) scale(' + (0.86 + 0.18 * Math.sin(age * Math.PI)) + ')',
                  }}
                >
                  +$1
                </div>
              );
            })}
        </>
      )}
      {!cash && shot.label && labelFrame >= 0 && (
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
  characterStyle,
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
  const animated =
    words?.length &&
    (audio?.captions === 'bubble' || audio?.captions === 'phrase' || audio?.captions === 'word');
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const beat = locate(shots, frame);
  const who = beat.shot.actor ?? actor;
  const bakery = (beat.shot.scene ?? scene) === 'bakery';
  const running = beat.shot.action === 'treadmill';
  const town = characterStyle !== 'classic' || who === 'chef' || running;
  const now = frame / fps;
  const word = words?.find((w) => w.line === beat.index && w.s <= now && now < w.e);
  const open = word
    ? Math.sin((Math.PI * (now - word.s)) / (word.e - word.s)) * (0.74 - 0.26 * Math.cos(36 * now))
    : 0;
  return (
    <AbsoluteFill>
      <ThreeCanvas shadows="percentage" width={width} height={height} flat dpr={1} camera={{ fov: 36 }}>
        <Camera beat={beat} town={town} bakery={bakery} />
        <Scene scene={beat.shot.scene ?? scene} />
        <Atmosphere scene={beat.shot.scene ?? scene} frame={frame} />
        {running && <Treadmill frame={beat.local} />}
        {town ? (
          <group position={[0, running ? 0.19 : 0, 0]}>
            <TownActor actor={who} color={beat.shot.color} beat={beat} open={open} />
          </group>
        ) : (
          <Actor actor={who} color={beat.shot.color} beat={beat} />
        )}
      </ThreeCanvas>
      <Overlay
        beat={beat}
        revealAt={wordFrame(words ?? [], beat.index, beat.shot.cueWord)}
        classic={!animated && audio?.captions !== 'off'}
      />
      {animated && words ? (
        <WordCaptions
          words={words}
          line={beat.index}
          bubble={audio?.captions === 'bubble'}
          close={beat.shot.camera === 'close'}
          single={audio?.captions === 'bubble' || audio?.captions === 'word'}
        />
      ) : null}
      {source && <Html5Audio src={source} />}
      {voice && <Audio src={staticFile(voice)} />}
    </AbsoluteFill>
  );
}
