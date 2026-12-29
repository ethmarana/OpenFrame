import React, { useRef, useState, useEffect, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import { Sound } from './Sound';
import { Reel } from '../src/Reel';
import { Choose } from './Choose';
import { SceneShot } from './SceneShot';
import { checkAny, isScene, repair } from '../src/scene/project';
import {
  audioKey,
  defaultAudio,
  effects,
  actors,
  locations,
  actions,
  cameras,
  colors,
  placeNames,
  duration,
  locate,
  retime,
  FPS,
  MAX_FRAMES,
  MIN_CUT,
  MIN_SHOT,
  MAX_SHOTS,
} from '../src/timeline';
import { blank } from '../src/blank';

const display = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (n, unit) => n + ' ' + unit + (n === 1 ? '' : 's');
const num = (n) => String(n).padStart(2, '0');
const clock = (f) => num(Math.floor(f / 1800)) + ':' + num(Math.floor(f / 30) % 60);
const decimal = (f) => Number((f / FPS).toFixed(2));
const pointIn = (film, i) => film.shots.slice(0, i).reduce((v, s) => v + s.frames, 0);
function Director({ busy, run, accept, close, canReplace, projectAudio }) {
  const [soundtrack, chooseSoundtrack] = useState('auto');
  const [preset, choosePreset] = useState('reels');
  const [provider, setProvider] = useState('claude'),
    [model, setModel] = useState(''),
    [ready, setReady] = useState(false);
  const [prompt, setPrompt] = useState(''),
    [msg, say] = useState('');
  const key = useRef(null);
  const [found, setFound] = useState({ claude: true, codex: true });
  const local = provider === 'claude' || provider === 'codex';
  useEffect(() => {
    window.story.assistants().then((r) => {
      if (r.error) return;
      setFound(r);
      if (!r.claude) setProvider(r.codex ? 'codex' : 'openai');
    });
  }, []);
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
        say('Key in memory. Make a video to test it.');
      }
      return r;
    });
  }
  function generate(finish) {
    if (!canReplace()) return;
    execute(async () => {
      say('Reading your script…');
      const stop = window.story.onStage(say);
      const r = await window.story.plan({ mode: provider, prompt, preset }).finally(stop);
      if (r.episode) {
        say('');
        close();
        const audio =
          soundtrack === 'auto'
            ? { ...defaultAudio, narrator: 'af_heart', effects: true }
            : soundtrack === 'silent'
              ? defaultAudio
              : projectAudio;
        return accept({ ...r.episode, audio }, r.notes ?? [], finish);
      }
      return r;
    });
  }
  return (
    <fieldset disabled={busy} className="form">
      <div className="row">
        <h2>Turn a script into a video</h2>
        <button className="pale" onClick={close}>
          Back to editor
        </button>
      </div>
      <div className="pair">
        <Choose
          label="Made with"
          items={['claude', 'codex', 'openai', 'anthropic', 'gemini']}
          names={{
            claude: 'Claude Code · no key' + (found.claude ? '' : ' (not installed)'),
            codex: 'Codex · no key' + (found.codex ? '' : ' (not installed)'),
            openai: 'OpenAI API key',
            anthropic: 'Anthropic API key',
            gemini: 'Gemini API key',
          }}
          value={provider}
          onChange={(v) =>
            execute(async () => {
              await forget();
              setProvider(v);
            })
          }
        />
        {!local && (
          <label>
            Model ID
            <input
              value={model}
              disabled={ready}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Structured output model"
            />
          </label>
        )}
      </div>
      {!local && (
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
      )}
      <label>
        Your script{' '}
        <small>
          {prompt.length.toLocaleString()} / 12,000
        </small>
        <textarea
          className="script"
          maxLength={12000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            'Write the whole script: the scenes in order, the surroundings, who is there and what happens. For example:\n\nScene 1: a busy market. Kit walks up to a fruit seller.\nNarrator: Kit only wanted one apple.\n(The seller hands him the apple.)\nKit says: "Thanks!"'
          }
        />
      </label>
      <label>
        Directing
        <select value={preset} onChange={(e) => choosePreset(e.target.value)}>
          <option value="reels">Reels · fast cuts, reveals and reactions</option>
          <option value="classic">Classic · calmer cuts</option>
        </select>
      </label>
      <label>
        Story audio
        <select value={soundtrack} onChange={(e) => chooseSoundtrack(e.target.value)}>
          <option value="project">
            Use current settings
            {!projectAudio || (projectAudio.narrator === 'off' && !projectAudio.effects)
              ? ' · Silent'
              : ''}
          </option>
          <option value="auto">Narration + synced captions + effects</option>
          <option value="silent">Silent · Full captions</option>
        </select>
      </label>
      <p>
        {(soundtrack === 'auto' ||
          (soundtrack === 'project' && projectAudio && projectAudio.narrator !== 'off')) &&
          'Local narration downloads about 93 MB on first use. '}
        Your words are kept exactly. The narrator reads them unless the script says a character speaks.
        The video can run up to two minutes. Your script is sent to the assistant above. It also makes the characters and things your library lacks and writes the animation, and saves both for later videos.{' '}
        {local && 'Then it looks at pictures of the shots and corrects them. '}
        {local ? 'It uses the plan you are signed in with.' : 'API charges may apply.'} A successful result replaces the storyboard.
      </p>
      <div className="buttons">
        <button disabled={!(ready || local) || !prompt.trim()} onClick={() => generate(true)}>
          Make my video
        </button>
        <button
          className="pale"
          disabled={!(ready || local) || !prompt.trim()}
          onClick={() => generate(false)}
        >
          Only create scenes
        </button>
      </div>
      <p role="status">{msg}</p>
    </fieldset>
  );
}

function Studio() {
  const [ep, setEp] = useState(blank),
    [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false),
    [status, say] = useState('Click AI director and paste your script to begin.');
  const [target, setTarget] = useState('5'),
    [quality, qualitySet] = useState('full'),
    [dirty, change] = useState(false);
  const [time, setTime] = useState('3'),
    [director, showDirector] = useState(false);
  const [sound, showSound] = useState(false);
  const [master, setMaster] = useState(null);
  const [notes, setNotes] = useState([]);
  const staged = isScene(ep); // version 2: several characters and timed actions
  const audio = ep.audio ?? defaultAudio;
  const enabled = audio.narrator !== 'off' || audio.effects;
  const fresh = master?.key === audioKey(ep);
  useEffect(() => window.story.onStage(say), []);
  useEffect(
    () => () => {
      if (master?.url) URL.revokeObjectURL(master.url);
    },
    [master],
  );
  const player = useRef(null),
    jump = useRef(null),
    active = useRef(null);
  const shots = ep.shots,
    shot = shots[index],
    total = duration(ep),
    start = pointIn(ep, index);
  const spoken = fresh
    ? master.words.filter((w) => w.line === index).map((w) => w.w)
    : shot.caption.trim().split(/\s+/);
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
      // Browsers block dialogs here. The desktop process asks in will-prevent-unload.
      if (dirty) e.preventDefault();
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
  // Edits can leave an action impossible, such as one timed to a deleted word.
  function mend(project) {
    if (!isScene(project)) return project;
    const { project: fixed, dropped } = repair(project);
    if (dropped) setEp(fixed);
    return fixed;
  }
  function replace(data, edited = true) {
    setNotes([]);
    const project = checkAny(data);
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
    const least = shot.continues || shots[index + 1]?.continues ? MIN_CUT : MIN_SHOT;
    if (!Number.isFinite(n) || n < least || n + total - shot.frames > MAX_FRAMES) {
      setTime(String(decimal(shot.frames)));
      say('Keep at least ' + decimal(least) + 's here and 120s or less in total.');
      return;
    }
    setTime(String(decimal(n)));
    if (n === shot.frames) return;
    const next = shots.slice();
    next[index] = { ...shot, frames: n, ...(staged ? { auto: false } : {}) };
    install({ ...ep, shots: next }, index);
    say('Shot length updated.');
  }
  function fit() {
    if (staged && audio.narrator !== 'off' && shots.some((s) => s.continues))
      return say('Scene lengths follow the narration. Change the speech speed in Voice & sound instead.');
    if (!Number.isInteger(+target) || +target < 5 || +target > 120)
      return say('Choose a whole number from 5 to 120.');
    if (+target * FPS < MIN_SHOT * shots.length)
      return say('Allow at least half a second for each shot.');
    const next = retime(ep, +target * FPS);
    install(staged ? { ...next, shots: next.shots.map((s) => ({ ...s, auto: false })) } : next, index);
    say('All shots scaled to ' + target + ' seconds.');
  }
  function alter(action) {
    const a = shots.slice();
    let i = index;
    // A sentence only runs on between the shots it was written for.
    const before = new Map(shots.map((s, n) => [s, shots[n - 1]]));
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
          : staged
            ? {
                location: shot.location,
                frames: 90,
                caption: '',
                label: '',
                labelStyle: 'plain',
                characters: shot.characters.map(({ id }) => ({ id })),
                camera: { type: 'wide' },
                lighting: shot.lighting,
                events: [],
              }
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
    const joined = a.map((s, n) =>
      s.continues && (!n || before.get(s) !== a[n - 1]) ? { ...s, continues: undefined } : s,
    );
    install({ ...ep, shots: joined }, i);
    say('Storyboard updated.');
  }
  function save() {
    if (!ep.title.trim()) return say('Give this film a title first.');
    run(async () => {
      const r = await window.story.save(mend(ep));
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
  async function prepare(project, selected = index) {
    project = mend(project);
    say('Preparing audio…');
    const r = await window.story.prepare(project);
    if (r.error) return r;
    const url = r.wav ? URL.createObjectURL(new Blob([r.wav], { type: 'audio/wav' })) : null;
    setMaster({ url, words: r.words, key: audioKey(r.episode), count: r.cues.length });
    if (r.adjusted) {
      install(r.episode, selected, true);
      setTarget(String(Math.max(5, Math.round(duration(r.episode) / FPS))));
    }
    say(
      (r.adjusted ? 'Shots adjusted to fit speech. ' : '') +
        (url
          ? 'Ready · ' +
            count(r.words.length, 'timed word') +
            ' · ' +
            count(r.cues.length, 'sound cue') +
            '. Press play to listen.'
          : 'No audio in these shots. Add a caption with narration or select an effect.'),
    );
    return r;
  }
  function applySound(options, build) {
    if (!ep.title.trim()) {
      showSound(false);
      return say('Give this film a title first.');
    }
    const project = { ...ep, audio: options };
    setEp(project);
    change(true);
    if (build) {
      run(async () => {
        try {
          return await prepare(project);
        } finally {
          showSound(false);
        }
      });
    } else {
      showSound(false);
      say('Settings applied. Export builds audio automatically.');
    }
  }
  function exportVideo() {
    if (!ep.title.trim()) return say('Give this film a title first.');
    run(async () => {
      let episode = mend(ep);
      if (enabled && !fresh) {
        const score = await prepare(ep);
        if (score.error) return score;
        episode = score.episode;
      }
      say('Choose an MP4 destination…');
      const r = await window.story.exportVideo({ episode, quality });
      if (r.ok) say('MP4 saved. Use Save project to keep editable shots.');
      return r;
    });
  }
  function startOver() {
    if (confirmReplace()) replace(blank);
  }
  const secondsField = (
    <label>
      Seconds
      <input
        type="number"
        min={0.5}
        step={0.5}
        max={120}
        disabled={staged && audio.narrator !== 'off' && Boolean(shots[index + 1]?.continues)}
        title={staged && shots[index + 1]?.continues ? 'This cut follows the narration' : undefined}
        value={time}
        onFocus={() => player.current?.pause()}
        onChange={(e) => setTime(e.target.value)}
        onBlur={() => trim(Math.round(Number(time) * 30))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.target.blur();
        }}
      />
    </label>
  );
  return (
    <>
      <header inert={director || sound}>
        <div className="logo">
          <i />
          OpenFrame<span> / &nbsp; DIRECTOR LAB</span>
        </div>
        <div className="buttons">
          <button disabled={busy} onClick={startOver}>
            New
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
        <div className="workspace" inert={director || sound}>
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
            <select
              aria-label="Character style"
              disabled={busy}
              value={ep.characterStyle ?? 'town'}
              onChange={(e) => {
                setEp({ ...ep, characterStyle: e.target.value });
                change(true);
              }}
            >
              <option value="town">Town</option>
              <option value="classic">Classic</option>
            </select>
            <span>
              {shots.length} {shots.length === 1 ? 'SHOT' : 'SHOTS'} &nbsp; / &nbsp; {total} FRAMES
            </span>
            <strong>{decimal(total)}s / 120s</strong>
          </div>
          {notes.length > 0 && (
            <div className="notes">
              <div className="row">
                <b>From the director</b>
                <button className="pale" onClick={() => setNotes([])}>
                  Dismiss
                </button>
              </div>
              <ul>
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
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
                      <b>{s.caption || (staged ? 'Silent scene' : display(s.action))}</b>
                      <span>
                        {staged
                          ? display(s.speaker ?? 'narrator') + ' · ' + (placeNames[s.location] ?? s.location)
                          : display(s.actor ?? ep.actor) + ' · ' + display(s.action)}{' '}
                        · {decimal(s.frames)}s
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
              {staged ? (
                <SceneShot
                  shot={shot}
                  cast={ep.cast}
                  places={ep.places}
                  edit={edit}
                  pause={() => player.current?.pause()}
                  seconds={secondsField}
                  first={index === 0}
                />
              ) : (
                <>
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
                    {secondsField}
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
                  <div className="pair">
                    <label>
                      Top label
                      <input
                        maxLength={12}
                        value={shot.label}
                        onFocus={() => player.current?.pause()}
                        onChange={(e) => edit({ label: e.target.value })}
                      />
                    </label>
                    <Choose
                      label="Shot effect"
                      value={shot.effect ?? 'auto'}
                      items={effects}
                      names={{ auto: audio.effects ? 'Automatic' : 'Auto · FX off' }}
                      onChange={(effect) => {
                        edit({ effect });
                        if (!audio.effects && effect !== 'auto' && effect !== 'none') {
                          setEp((prev) => ({ ...prev, audio: { ...audio, effects: true } }));
                          say('Effects enabled. Build audio to hear your changes.');
                        }
                      }}
                    />
                  </div>
                  <label>
                    Caption <small>{shot.caption.length} / 44</small>
                    <textarea
                      rows={2}
                      maxLength={44}
                      value={shot.caption}
                      onFocus={() => player.current?.pause()}
                      onChange={(e) =>
                        edit({ cueWord: undefined, caption: e.target.value.replace(/[\r\n]/g, ' ') })
                      }
                    />
                  </label>
                  {audio.narrator !== 'off' &&
                    shot.caption.trim() &&
                    (shot.label || (audio.effects && shot.effect !== 'none')) && (
                      <label className="cue">
                        Label &amp; effect timing
                        <select
                          value={shot.cueWord ?? ''}
                          onChange={(e) =>
                            edit({ cueWord: e.target.value === '' ? undefined : Number(e.target.value) })
                          }
                        >
                          <option value="">Automatic</option>
                          {spoken.map((word, i) => (
                            <option key={i} value={i}>
                              {i + 1} · {word}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                </>
              )}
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
            {enabled && !fresh && !busy && status.startsWith('Ready ·')
              ? 'Audio changed. Rebuild the preview or export to hear the new version.'
              : status}
          </p>
        </div>
        <aside inert={director || sound}>
          <div className="row">
            <h2>Preview</h2>
            <button
              className={'small sound-button' + (fresh && master.url ? ' ready' : '')}
              disabled={busy}
              onClick={() => {
                player.current?.pause();
                showSound(true);
              }}
            >
              Voice &amp; sound
            </button>
          </div>
          <div className={'screen ' + (busy ? 'locked' : '')}>
            <Player
              ref={player}
              component={Reel}
              inputProps={fresh && master.url ? { ...ep, preview: master } : ep}
              durationInFrames={total}
              fps={FPS}
              compositionWidth={1080}
              compositionHeight={1920}
              numberOfSharedAudioTags={1}
              showVolumeControls={Boolean(fresh && master.url)}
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
          <p>
            {!enabled ? (
              '9:16 · 30 FPS · Silent'
            ) : fresh ? (
              master.url ? (
                count(master.words.length, 'word') + ' · ' + count(master.count, 'sound cue')
              ) : (
                'Silent · No cues'
              )
            ) : (
              <button className="refresh" disabled={busy} onClick={() => run(() => prepare(ep))}>
                Build audio for preview
              </button>
            )}
          </p>
        </aside>
      </main>
      {sound && (
        <Sound
          initial={ep.audio}
          submit={applySound}
          close={() => showSound(false)}
          busy={busy}
          status={status}
        />
      )}
      <div className="shade" hidden={!director}>
        <Director
          busy={busy}
          run={run}
          close={() => showDirector(false)}
          projectAudio={ep.audio}
          accept={async (project, found, finish) => {
            project = { ...project, characterStyle: ep.characterStyle ?? 'town' };
            replace(project);
            setNotes(found);
            if (project.audio && (project.audio.narrator !== 'off' || project.audio.effects)) {
              try {
                const result = await prepare(project, 0);
                if (result.error) return result;
                project = result.episode;
              } catch {
                return { error: 'Storyboard ready. Open Voice & sound to retry audio.' };
              }
            }
            if (!finish) return;
            say('Rendering…');
            const r = await window.story.exportVideo({ episode: project, quality: 'full', quick: true });
            if (r.ok) say('Video saved to ' + r.path);
            return r;
          }}
          canReplace={confirmReplace}
        />
      </div>
    </>
  );
}
createRoot(document.getElementById('root')).render(<Studio />);
