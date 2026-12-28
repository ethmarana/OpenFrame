import { TownActor } from './characters/TownActor';
import { Treadmill } from './props/Treadmill';
import { earnings } from './animation/treadmill';
import { Atmosphere } from './scenes/Atmosphere';
import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Fog } from 'three';
import { ThreeCanvas } from '@remotion/three';
import { WordCaptions } from './audio/WordCaptions';
import type { RenderEpisode } from './audio/captions';
import { Audio } from '@remotion/media';
import { AbsoluteFill, Html5Audio, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Actor } from './characters/Actor';
import { Scene } from './scenes/Scene';
import { compile } from './scene/compile';
import { evaluate, VIEW, type Snapshot } from './scene/evaluate';
import { migrate } from './scene/migrate';
import { Thing } from './props/Thing';

const haze = new WeakMap<Fog, [number, number]>();
function Camera({ position, target, extra }: Snapshot['camera']) {
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  // Each set tunes its fog for one character. Move it back with the camera so
  // wider groups stay as clear. Runs every frame because sets change at cuts.
  useLayoutEffect(() => {
    if (!(scene.fog instanceof Fog)) return;
    const [near, far] = haze.get(scene.fog) ?? [scene.fog.near, scene.fog.far];
    haze.set(scene.fog, [near, far]);
    scene.fog.near = near + extra;
    scene.fog.far = far + extra;
  });
  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.lookAt(...target);
    camera.updateMatrixWorld();
  }, [camera, ...position, ...target]);
  return null;
}

const tint = { natural: null, warm: '#ffd9a8', cool: '#b4cdff', dim: '#6f749c' };

function Overlay({ beat, classic, labelAt }: { beat: Snapshot['beat']; classic: boolean; labelAt?: number }) {
  const { shot, local } = beat;
  const cash = shot.labelStyle === 'counter' ? earnings(shot.label, local) : null;
  const reveal = shot.labelStyle === 'reveal';
  const labelFrame = local - (labelAt ?? 0);
  const pop =
    reveal || labelAt !== undefined ? 1 + 0.08 * Math.sin(Math.min(1, labelFrame / 10) * Math.PI) : 1;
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
          {shot.camera.type === 'wide' &&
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
    [shots, words, props.characterStyle, ...('version' in props ? [props.cast, props.objects] : [props.scene, props.actor])],
  );
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const { beat, actors, objects, camera, labelAt, flash } = evaluate(scene, frame);
  const { shot, local } = beat;
  const captions = shot.captionStyle ?? audio?.captions;
  const animated =
    words?.length && (captions === 'bubble' || captions === 'phrase' || captions === 'word');
  const now = frame / fps;
  const word = words?.find((w) => w.line === beat.index && w.s <= now && now < w.e);
  const open = word
    ? Math.sin((Math.PI * (now - word.s)) / (word.e - word.s)) * (0.74 - 0.26 * Math.cos(36 * now))
    : 0;
  const shade = tint[shot.lighting];
  return (
    <AbsoluteFill>
      <ThreeCanvas
        shadows="percentage"
        width={width}
        height={height}
        flat
        dpr={1}
        camera={{ fov: VIEW.fov }}
      >
        <Camera {...camera} />
        <Scene scene={shot.location} />
        <Atmosphere scene={shot.location} frame={frame} />
        {objects.map((o) => (
          <group key={o.id} position={o.at} scale={o.scale}>
            <Thing parts={o.parts} />
          </group>
        ))}
        {actors.map((a) => {
          const running = a.treadmill !== null;
          const rig = {
            m: a.m,
            frame: local,
            label: shot.label,
            actor: a.model,
            color: a.color,
            held: a.held.length ? (
              // Objects keep their own size in a larger or smaller hand.
              <group scale={1 / a.scale}>
                {a.held.map((o) => (
                  <group key={o.id} scale={o.scale}>
                    <Thing parts={o.parts} />
                  </group>
                ))}
              </group>
            ) : null,
          };
          return (
            <group key={a.id} position={a.position} rotation={[0, a.facing, 0]} scale={a.scale}>
              {a.treadmill !== null && <Treadmill frame={a.treadmill} />}
              {a.town ? (
                <group position={[0, running ? 0.19 : 0, 0]}>
                  <TownActor {...rig} running={running} open={a.speaking ? open : 0} />
                </group>
              ) : (
                <Actor {...rig} />
              )}
            </group>
          );
        })}
      </ThreeCanvas>
      {shade && <AbsoluteFill style={{ backgroundColor: shade, mixBlendMode: 'multiply' }} />}
      {flash > 0 && <AbsoluteFill style={{ backgroundColor: 'white', opacity: 0.85 * flash }} />}
      <Overlay beat={beat} labelAt={labelAt} classic={!animated && captions !== 'off'} />
      {animated && words ? (
        <WordCaptions
          words={words}
          line={beat.index}
          bubble={captions === 'bubble'}
          close={shot.camera.type === 'close'}
          single={captions === 'bubble' || captions === 'word'}
        />
      ) : null}
      {source && <Html5Audio src={source} />}
      {voice && <Audio src={staticFile(voice)} />}
    </AbsoluteFill>
  );
}
