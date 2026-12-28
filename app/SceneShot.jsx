import { locations, placeNames } from '../src/timeline';
import { MAX_CAPTION, moods, sceneCameras } from '../src/scene/schema';
import { Choose } from './Choose';

const place = (to) => (Array.isArray(to) ? 'a spot on stage' : to);
function describe(e) {
  switch (e.do) {
    case 'act':
      return `${e.who} · ${e.action}`;
    case 'move':
      return `${e.who} walks to ${place(e.to)}`;
    case 'face':
      return `${e.who} faces ${place(e.to)}`;
    case 'take':
      return `${e.who} takes ${e.object}`;
    case 'give':
      return `${e.who} gives ${e.object} to ${e.to}`;
    case 'put':
      return `${e.who} puts down ${e.object}`;
    case 'wear':
      return `${e.who} puts on ${e.object}`;
    case 'set':
      return [
        e.target,
        e.scale !== undefined && `size ×${e.scale}`,
        e.expression && `looks ${e.expression}`,
        e.visible !== undefined && (e.visible ? 'appears' : 'disappears'),
      ]
        .filter(Boolean)
        .join(' · ');
    case 'sound':
      return `sound · ${e.sound}`;
    default:
      return `effect · ${e.effect}`;
  }
}
function timing(at) {
  if (typeof at === 'number') return at ? at + 's' : 'start';
  if ('word' in at) return 'on “' + at.word + '”';
  return 'after' in at ? 'then' : 'near end';
}

// Inspector for one version 2 scene. The director stages it; this edits the result.
export function SceneShot({ shot, cast, places = [], edit, pause, seconds, first }) {
  const targets = shot.camera.target ? [shot.camera.target].flat() : [];
  const onStage = shot.characters.map((c) => c.id);
  return (
    <>
      <div className="pair">
        <Choose
          label="Location"
          items={[...locations, ...places.map((p) => p.id)]}
          names={placeNames}
          value={shot.location}
          onChange={(location) => edit({ location })}
        />
        {seconds}
      </div>
      <div className="pair">
        <Choose
          label="Camera"
          items={sceneCameras}
          value={shot.camera.type}
          onChange={(type) => edit({ camera: { ...shot.camera, type } })}
        />
        <Choose
          label="Camera follows"
          items={['', ...onStage, ...(targets.length > 1 ? ['group'] : [])]}
          names={{ '': 'Everyone', group: targets.join(' + ') }}
          value={targets.length > 1 ? 'group' : (targets[0] ?? '')}
          onChange={(id) => {
            if (id !== 'group')
              edit({ camera: id ? { type: shot.camera.type, target: id } : { type: shot.camera.type } });
          }}
        />
      </div>
      <div className="pair">
        <Choose
          label="Light"
          items={['', ...moods]}
          names={{ '': 'Automatic', corridor: 'Bright indoor', void: 'Gray world' }}
          value={shot.mood ?? ''}
          onChange={(mood) => edit({ mood: mood || undefined })}
        />
        <label>
          Top label
          <input
            maxLength={12}
            value={shot.label}
            onFocus={pause}
            onChange={(e) => edit({ label: e.target.value })}
          />
        </label>
      </div>
      <Choose
        label="Who speaks"
        items={['', ...onStage]}
        names={{ '': 'Narrator' }}
        value={shot.speaker ?? ''}
        onChange={(id) => edit({ speaker: id || undefined })}
      />
      <label>
        Script line{' '}
        <small>
          {shot.caption.length} / {MAX_CAPTION}
        </small>
        <textarea
          rows={3}
          maxLength={MAX_CAPTION}
          value={shot.caption}
          onFocus={pause}
          onChange={(e) => edit({ caption: e.target.value.replace(/[\r\n]/g, ' ') })}
        />
      </label>
      {!first && (
        <label className="joined">
          <input
            type="checkbox"
            checked={Boolean(shot.continues)}
            onChange={(e) => edit({ continues: e.target.checked || undefined })}
          />
          Same sentence as the scene before
        </label>
      )}
      <div className="stage">
        <b>On stage</b>
        <p>
          {onStage.length
            ? onStage.map((id) => `${id} (${cast.find((c) => c.id === id)?.model})`).join(', ')
            : 'Nobody'}
        </p>
        <b>Actions</b>
        {shot.events.length === 0 && <p>None</p>}
        <ul>
          {shot.events.map((e, i) => (
            <li key={i}>
              <span>
                {describe(e)} <small>{timing(e.at)}</small>
              </span>
              <button
                className="pale"
                aria-label={'Remove action: ' + describe(e)}
                onClick={() => edit({ events: shot.events.filter((_, n) => n !== i) })}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
