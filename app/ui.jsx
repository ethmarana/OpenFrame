import React, { useRef, useState, useEffect, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import { Reel } from '../src/Reel';
import {
  actors,
  locations,
  actions,
  cameras,
  colors,
  placeNames,
  duration,
  locate,
  retime,
  checkProject,
  FPS,
  MAX_FRAMES,
  MAX_SECONDS,
  MIN_SHOT,
  MAX_SHOTS,
} from '../src/timeline';
import extended from '../episodes/loop.json';
import sample from '../episodes/signal.json';

const display = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (n) => String(n).padStart(2, '0');
const clock = (f) => num(Math.floor(f / 1800)) + ':' + num(Math.floor(f / 30) % 60);
const decimal = (f) => Number((f / FPS).toFixed(2));
const pointIn = (film, i) => film.shots.slice(0, i).reduce((v, s) => v + s.frames, 0);
function Choose({ label, value, onChange, items, names = {} }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((v) => (
          <option key={v} value={v}>
            {names[v] ?? display(v)}
          </option>
        ))}
      </select>
    </label>
  );
}
function Director({ busy, run, accept, close, canReplace }) {
  const [provider, setProvider] = useState('openai'),
    [model, setModel] = useState(''),
    [ready, setReady] = useState(false);
  const [actor, setActor] = useState('avi'),
    [scene, setScene] = useState('harbor'),
    [seconds, setSeconds] = useState('30');
  const [prompt, setPrompt] = useState(''),
    [msg, say] = useState('');
  const key = useRef(null);
  async function forget() {
    await window.story.forget();
    setReady(false);
    setModel('');
    if (key.current) key.current.value = '';
    say('Session key cleared.');
  }
  function execute(work) {
    run(async () => {
      try {
        const r = await work();
        if (r?.error) say(r.error);
      } catch {
        say('Check the desktop connection.');
      }
    });
  }
  function connect() {
    execute(async () => {
      if (ready) return forget();
      const task = window.story.connect({ provider, model, key: key.current.value });
      key.current.value = '';
      const r = await task;
      if (r.ok) {
        setReady(true);
        say('Key in memory. Generate to test it.');
      }
      return r;
    });
  }
  function generate() {
    if (!canReplace()) return;
    execute(async () => {
      say('Writing shots…');
      const r = await window.story.plan({
        mode: provider,
        prompt,
        options: { actor, scene, seconds: +seconds },
      });
      if (r.episode) {
        accept(r.episode);
        say('');
        close();
      }
      return r;
    });
  }
  return (
    <fieldset disabled={busy} className="form">
      <div className="row">
        <h2>Direct a new story</h2>
        <button className="pale" onClick={close}>
          Back to editor
        </button>
      </div>
      <div className="pair">
        <Choose
          label="Provider"
          items={['openai', 'anthropic', 'gemini']}
          names={{ openai: 'OpenAI' }}
          value={provider}
          onChange={(v) =>
            execute(async () => {
              await forget();
              setProvider(v);
            })
          }
        />
        <label>
          Model ID
          <input
            value={model}
            disabled={ready}
            onChange={(e) => setModel(e.target.value)}
            placeholder="Structured output model"
          />
        </label>
      </div>
      <div className="row">
        {ready ? (
          <p>Key held for this session</p>
        ) : (
          <label>
            Session key
            <input type="password" ref={key} autoComplete="off" placeholder="Provider API key" />
          </label>
        )}
        <button onClick={connect}>{ready ? 'Forget key' : 'Use key'}</button>
      </div>
      <div className="row">
        <Choose label="Lead" value={actor} items={actors} onChange={setActor} />
        <Choose
          label="First location"
          value={scene}
          items={locations}
          names={placeNames}
          onChange={setScene}
        />
        <label>
          Seconds
          <input
            type="number"
            min={5}
            max={MAX_SECONDS}
            value={seconds}
            onChange={(e) => setSeconds(e.target.value)}
          />
        </label>
      </div>
      <label>
        Story prompt
        <textarea
          maxLength={1600}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="A pilot follows a blinking light from the pier to a rooftop. Who is sending the signal?"
        />
      </label>
      <p>
        Choose 5–120 seconds. Generate sends your prompt and settings to the chosen provider. API charges
        may apply. A successful result replaces the storyboard.
      </p>
      <button
        disabled={
          !ready ||
          !prompt.trim() ||
          !Number.isInteger(+seconds) ||
          +seconds < 5 ||
          +seconds > MAX_SECONDS
        }
        onClick={generate}
      >
        Generate storyboard
      </button>
      <p role="status">{msg}</p>
    </fieldset>
  );
}

function Studio() {
  const [ep, setEp] = useState(sample),
    [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false),
    [status, say] = useState('Select a shot, then change its cast, motion or setting.');
  const [target, setTarget] = useState('30'),
    [quality, qualitySet] = useState('full'),
    [dirty, change] = useState(false);
  const [time, setTime] = useState('3'),
    [director, showDirector] = useState(false);
  const player = useRef(null),
    jump = useRef(null),
    active = useRef(null);
  const shots = ep.shots,
    shot = shots[index],
    total = duration(ep),
    start = pointIn(ep, index);
  const canAdd = shots.length < MAX_SHOTS && MAX_FRAMES - total >= MIN_SHOT;
  const actor = shot.actor ?? ep.actor,
    scene = shot.scene ?? ep.scene;
  useEffect(() => window.story.onProgress((p) => say('Rendering · ' + Math.round(p * 100) + '%')), []);
  useLayoutEffect(() => {
    if (jump.current !== null) {
      player.current?.seekTo(jump.current);
      jump.current = null;
    }
  }, [ep, index]);
  useEffect(() => {
    const p = player.current;
    function tick({ detail: { frame } }) {
      if (frame >= 0 && frame < total) setIndex(locate(shots, frame).index);
    }
    p?.addEventListener('frameupdate', tick);
    return () => p?.removeEventListener('frameupdate', tick);
  }, [shots, total]);
  useEffect(() => {
    setTime(String(decimal(shot.frames)));
    active.current?.scrollIntoView({ block: 'nearest' });
  }, [index, shot.frames]);
  useEffect(() => {
    const protect = (e) => {
      if (dirty && !window.confirm('Discard unsaved storyboard edits and close?')) e.returnValue = false;
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);
  function confirmReplace() {
    return !dirty || window.confirm('Replace your unsaved storyboard edits?');
  }
  function run(op) {
    if (busy) return;
    player.current?.pause();
    setBusy(true);
    Promise.resolve()
      .then(op)
      .then((res) => {
        if (res?.error) say(res.error);
        else if (res?.canceled) say('Canceled.');
      })
      .catch(() => say('Operation failed. Check your inputs, browser and disk space.'))
      .finally(() => setBusy(false));
  }
  function select(i) {
    player.current?.pause();
    setIndex(i);
    player.current?.seekTo(pointIn(ep, i));
  }
  function install(data, i = 0, edited = true) {
    player.current?.pause();
    jump.current = pointIn(data, i);
    setIndex(i);
    setEp(data);
    change(edited);
    setTime(String(decimal(data.shots[i].frames)));
  }
  function replace(data, edited = true) {
    const project = checkProject(data);
    install(project, 0, edited);
    setTarget(String(Math.max(5, Math.round(duration(project) / 30))));
    say(edited ? 'New storyboard ready. Save a JSON copy to keep it.' : 'Storyboard loaded.');
  }
  function edit(patch) {
    player.current?.pause();
    const next = shots.map((s, i) => (i === index ? { ...s, ...patch } : s));
    setEp({ ...ep, shots: next });
    change(true);
  }
  function trim(n) {
    if (!Number.isFinite(n) || n < MIN_SHOT || n + total - shot.frames > MAX_FRAMES) {
      setTime(String(decimal(shot.frames)));
      say('Keep at least 0.5s per shot and 120s or less in total.');
      return;
    }
    setTime(String(decimal(n)));
    if (n === shot.frames) return;
    const next = shots.slice();
    next[index] = { ...shot, frames: n };
    install({ ...ep, shots: next }, index);
    say('Shot length updated.');
  }
  function fit() {
    if (!Number.isInteger(+target) || +target < 5 || +target > 120)
      return say('Choose a whole number from 5 to 120.');
    if (+target * FPS < MIN_SHOT * shots.length)
      return say('Allow at least half a second for each shot.');
    install(retime(ep, +target * FPS), index);
    say('All shots scaled to ' + target + ' seconds.');
  }
  function alter(action) {
    const a = shots.slice();
    let i = index;
    if (action === 'remove') {
      if (a.length < 2) return;
      a.splice(i, 1);
      i = Math.min(i, a.length - 1);
    } else if (typeof action === 'number') {
      if (i + action < 0 || i + action >= a.length) return;
      const [s] = a.splice(i, 1);
      i += action;
      a.splice(i, 0, s);
    } else {
      if (!canAdd) return;
      const copy =
        action === 'copy'
          ? { ...shot }
          : {
              actor,
              scene,
              color: shot.color ?? 'original',
              frames: 90,
              camera: 'wide',
              action: 'idle',
              label: '',
              caption: '',
            };
      copy.frames = Math.min(copy.frames, MAX_FRAMES - total);
      a.splice(++i, 0, copy);
    }
    install({ ...ep, shots: a }, i);
    say('Storyboard updated.');
  }
  function save() {
    if (!ep.title.trim()) return say('Give this film a title first.');
    run(async () => {
      const r = await window.story.save(ep);
      if (r.ok) {
        change(false);
        say('Project saved.');
      }
      return r;
    });
  }
  function load() {
    if (confirmReplace())
      run(async () => {
        const r = await window.story.load();
        if (r.episode) replace(r.episode, false);
        return r;
      });
  }
  function exportVideo() {
    if (!ep.title.trim()) return say('Give this film a title first.');
    run(async () => {
      say('Choose an MP4 destination…');
      const r = await window.story.exportVideo({ episode: ep, quality });
      if (r.ok) say('MP4 saved. Use Save project to keep editable shots.');
      return r;
    });
  }
  function blank() {
    if (confirmReplace())
      replace({
        title: 'Untitled film',
        actor: 'avi',
        scene: 'harbor',
        voice: null,
        shots: [{ frames: 90, action: 'idle', camera: 'wide', caption: '', label: '' }],
      });
  }
  return (
    <>
      <header inert={director}>
        <div className="logo">
          <i />
          Story Studio<span> / &nbsp; DIRECTOR LAB</span>
        </div>
        <div className="buttons">
          <button disabled={busy} onClick={blank}>
            New
          </button>
          <button
            disabled={busy}
            onClick={() => {
              if (confirmReplace()) replace(sample, false);
            }}
          >
            30s sample
          </button>
          <button
            disabled={busy}
            onClick={() => {
              if (confirmReplace()) replace(extended, false);
            }}
          >
            2m sample
          </button>
          <button disabled={busy} onClick={load}>
            Open project
          </button>
          <button className="light" disabled={busy} onClick={save}>
            Save project{dirty ? ' *' : ''}
          </button>
          <button
            disabled={busy}
            className="accent"
            onClick={() => {
              player.current?.pause();
              showDirector(true);
            }}
          >
            AI director
          </button>
        </div>
      </header>
      <main>
        <div className="workspace" inert={director}>
          <div className="row heading">
            <label className="label">
              PROJECT TITLE
              <input
                className="title"
                aria-label="Project title"
                disabled={busy}
                value={ep.title}
                maxLength={96}
                onChange={(e) => {
                  setEp({ ...ep, title: e.target.value });
                  change(true);
                }}
              />
            </label>
            <div className="length">
              <label className="label">
                TARGET (S)
                <input
                  type="number"
                  aria-label="Target seconds"
                  min={5}
                  max={120}
                  disabled={busy}
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </label>
              <button onClick={fit} disabled={busy}>
                Fit length
              </button>
            </div>
          </div>
          <fieldset disabled={busy} className="bar">
            {shots.map((s, i) => (
              <button
                key={i}
                style={{ flexGrow: s.frames }}
                title={'Shot ' + (i + 1) + ' · ' + decimal(s.frames) + 's'}
                aria-label={'Seek to shot ' + (i + 1)}
                className={i === index ? 'selected' : ''}
                onClick={() => select(i)}
              />
            ))}
          </fieldset>
          <div className="facts">
            <span>
              {shots.length} {shots.length === 1 ? 'SHOT' : 'SHOTS'} &nbsp; / &nbsp; {total} FRAMES
            </span>
            <strong>{decimal(total)}s / 120s</strong>
          </div>
          <fieldset disabled={busy} className="columns">
            <section className="list">
              <div className="row">
                <h2>Storyboard</h2>
                <button className="small" onClick={() => alter('new')} disabled={!canAdd}>
                  + Add shot
                </button>
              </div>
              <div className="scroller">
                {shots.map((s, i) => (
                  <button
                    className={'entry ' + (i === index ? 'current' : '')}
                    ref={i === index ? active : null}
                    key={i}
                    onClick={() => select(i)}
                  >
                    <span className="no">{num(i + 1)}</span>
                    <span className="desc">
                      <b>{s.caption || display(s.action)}</b>
                      <span>
                        {display(s.actor ?? ep.actor)} · {display(s.action)} · {decimal(s.frames)}s
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <section className="edit">
              <div className="row">
                <h2>Shot {num(index + 1)}</h2>
                <span className="stamp">
                  {clock(start)}:{num(start % 30)} IN
                </span>
              </div>
              <div className="pair">
                <Choose
                  label="Character"
                  items={actors}
                  value={actor}
                  onChange={(actor) => edit({ actor })}
                />
                <Choose
                  label="Jacket"
                  items={colors}
                  value={shot.color ?? 'original'}
                  onChange={(color) => edit({ color })}
                />
              </div>
              <div className="pair">
                <Choose
                  label="Location"
                  items={locations}
                  names={placeNames}
                  value={scene}
                  onChange={(scene) => edit({ scene })}
                />
                <label>
                  Seconds
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    max={120}
                    value={time}
                    onFocus={() => player.current?.pause()}
                    onChange={(e) => setTime(e.target.value)}
                    onBlur={() => trim(Math.round(Number(time) * 30))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.target.blur();
                    }}
                  />
                </label>
              </div>
              <div className="pair">
                <Choose
                  label="Action"
                  items={actions}
                  value={shot.action}
                  onChange={(action) => edit({ action })}
                />
                <Choose
                  label="Camera"
                  items={cameras}
                  value={shot.camera}
                  onChange={(camera) => edit({ camera })}
                />
              </div>
              <label>
                Top label
                <input
                  maxLength={12}
                  value={shot.label}
                  onFocus={() => player.current?.pause()}
                  onChange={(e) => edit({ label: e.target.value })}
                />
              </label>
              <label>
                Caption <small>{shot.caption.length} / 44</small>
                <textarea
                  rows={2}
                  maxLength={44}
                  value={shot.caption}
                  onFocus={() => player.current?.pause()}
                  onChange={(e) => edit({ caption: e.target.value.replace(/[\r\n]/g, ' ') })}
                />
              </label>
              <div className="buttons tools">
                <button disabled={!index} title="Move shot earlier" onClick={() => alter(-1)}>
                  ↑
                </button>
                <button
                  disabled={index === shots.length - 1}
                  title="Move shot later"
                  onClick={() => alter(1)}
                >
                  ↓
                </button>
                <button disabled={!canAdd} onClick={() => alter('copy')}>
                  Duplicate
                </button>
                <button className="remove" disabled={shots.length === 1} onClick={() => alter('remove')}>
                  Delete
                </button>
              </div>
            </section>
          </fieldset>
          <p role="status" className="status">
            {status}
          </p>
        </div>
        <aside inert={director}>
          <div className="row">
            <h2>Preview</h2>
            <span className="stamp">9:16 &nbsp; / &nbsp; 30 FPS</span>
          </div>
          <div className={'screen ' + (busy ? 'locked' : '')}>
            <Player
              ref={player}
              component={Reel}
              inputProps={ep}
              durationInFrames={total}
              fps={FPS}
              compositionWidth={1080}
              compositionHeight={1920}
              numberOfSharedAudioTags={0}
              showVolumeControls={false}
              controls
              loop
              style={{ width: '100%' }}
            />
          </div>
          <div className="export">
            <select
              disabled={busy}
              aria-label="Export resolution"
              value={quality}
              onChange={(e) => qualitySet(e.target.value)}
            >
              <option value="full">1080p</option>
              <option value="draft">540p</option>
            </select>
            <button disabled={busy} onClick={exportVideo}>
              Export MP4
            </button>
          </div>
          <p>Local export · H.264 · Silent</p>
        </aside>
      </main>
      <div className="shade" hidden={!director}>
        <Director
          busy={busy}
          run={run}
          close={() => showDirector(false)}
          accept={replace}
          canReplace={confirmReplace}
        />
      </div>
    </>
  );
}
createRoot(document.getElementById('root')).render(<Studio />);
