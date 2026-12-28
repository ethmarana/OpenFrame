import { AbsoluteFill } from 'remotion';
import { earnings } from '../animation/treadmill';
import type { Snapshot } from '../scene/evaluate';

// Labels, counters and the full-line caption.
export function Overlay({ beat, classic, labelAt }: { beat: Snapshot['beat']; classic: boolean; labelAt?: number }) {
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
