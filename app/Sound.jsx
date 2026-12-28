import React, { useState } from 'react';
import { defaultAudio } from '../src/timeline';

function Level({ name, value, onChange, disabled }) {
  return (
    <label>
      {name}
      <small>{Math.round(value * 100)}%</small>
      <input
        type="range"
        disabled={disabled}
        min="0"
        max="1"
        step="0.05"
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}

export function Sound({ initial, submit, close, busy, status }) {
  const [a, set] = useState(initial ?? { ...defaultAudio, narrator: 'af_heart', effects: true });
  const voice = a.narrator !== 'off';
  const change = (patch) => set((current) => ({ ...current, ...patch }));
  return (
    <div className="shade" role="dialog" aria-labelledby="sound-title" aria-modal="true">
      <fieldset
        disabled={busy}
        className="form sound"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !busy) close();
        }}
      >
        <div className="row">
          <h2 id="sound-title">Voice &amp; sound</h2>
          <button className="pale" onClick={close}>
            Cancel
          </button>
        </div>
        <p>
          Each caption becomes a spoken line. Leave a caption blank for silence. Top labels stay on
          screen only.
        </p>
        <div className="pair">
          <label>
            Narrator
            <select autoFocus value={a.narrator} onChange={(e) => change({ narrator: e.target.value })}>
              <option value="af_heart">Heart · US English</option>
              <option value="am_michael">Michael · US English</option>
              <option value="off">No narration</option>
            </select>
          </label>
          <label>
            Caption style
            <select value={a.captions} onChange={(e) => change({ captions: e.target.value })}>
              <option value="phrase">Highlight each word</option>
              <option value="word">One word at a time</option>
              <option value="bubble">Bubble words</option>
              <option value="classic">Full line</option>
              <option value="off">Hidden</option>
            </select>
          </label>
        </div>
        <div className="pair">
          <label>
            Speech speed <small>{a.speed.toFixed(2)}×</small>
            <input
              disabled={!voice}
              type="range"
              min="0.85"
              max="1.4"
              step="0.05"
              value={a.speed}
              onChange={(e) => change({ speed: +e.target.value })}
            />
          </label>
          <Level
            name="Voice volume"
            value={a.voiceLevel}
            disabled={!voice}
            onChange={(voiceLevel) => change({ voiceLevel })}
          />
        </div>
        <div className="pair fx">
          <label className="toggle">
            <input
              type="checkbox"
              checked={a.effects}
              onChange={(e) => change({ effects: e.target.checked })}
            />
            Automatic effects
          </label>
          <Level
            name="Effects volume"
            value={a.fxLevel}
            disabled={!a.effects}
            onChange={(fxLevel) => change({ fxLevel })}
          />
        </div>
        <p>
          {voice
            ? 'First use downloads about 93 MB from Hugging Face. Speech runs locally. Long lines can shift cuts within the same total runtime.'
            : 'Word timing needs speech. Without a narrator, visible captions show the full line.'}
        </p>
        {busy && <p role="status">{status}</p>}
        <div className="buttons">
          <button className="pale" onClick={() => submit(a, false)}>
            Apply settings
          </button>
          <button onClick={() => submit(a, true)}>Build audio</button>
        </div>
      </fieldset>
    </div>
  );
}
