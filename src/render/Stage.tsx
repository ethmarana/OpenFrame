import { staticFile } from 'remotion';
import { Actor } from '../characters/Actor';
import { Character } from '../characters/Character';
import { ModelGuard } from '../library/ModelGuard';
import type { LibraryItem } from '../library/schema';
import { Prop } from '../props/Prop';
import { Thing } from '../props/Thing';
import { Treadmill } from '../props/Treadmill';
import type { Snapshot } from '../scene/evaluate';

// Imported model files are served beside the bundle.
const fileOf = (item?: LibraryItem) =>
  item?.model.type === 'gltf' ? staticFile('library/' + item.model.file) : undefined;
type Shown = Pick<Snapshot['objects'][number], 'parts' | 'item' | 'text' | 'lay'>;
function SceneThing({ lay, ...thing }: Shown & { held?: boolean }) {
  if (!lay) return <Standing {...thing} />;
  return (
    <group position={lay} rotation={[-Math.PI / 2, 0, 0]}>
      <Standing {...thing} />
    </group>
  );
}
function Standing({ parts, item, text, held }: Omit<Shown, 'lay'> & { held?: boolean }) {
  if (!item) return parts ? <Thing parts={parts} /> : null;
  return (
    <ModelGuard key={item.id} size={item.size}>
      <Prop item={item} url={fileOf(item)} held={held} text={text} />
    </ModelGuard>
  );
}

// Characters and loose objects. `open` is how far the speaker's mouth is open.
export function Stage({ snapshot, open }: { snapshot: Snapshot; open: number }) {
  const { actors, objects, beat } = snapshot;
  const { shot, local } = beat;
  return (
    <>
      {objects.map((o) => (
        <group key={o.id} position={o.at} rotation={[0, o.facing, 0]} scale={o.scale}>
          <SceneThing {...o} />
        </group>
      ))}
      {actors.map((a) => {
        const running = a.treadmill !== null;
        const wornOn = (bone: 'torso' | 'head') =>
          a.worn
            .filter((o) => o.bone === bone)
            .map((o) => (
              <group key={o.id} position={o.at} scale={o.scale}>
                <SceneThing {...o} />
              </group>
            ));
        const rig = {
          m: a.m,
          frame: local,
          label: shot.label,
          actor: a.model,
          color: a.color,
          worn: a.worn.length ? { torso: wornOn('torso'), head: wornOn('head') } : undefined,
          held: a.held.length ? (
            // Objects keep their own size in a larger or smaller hand.
            <group scale={1 / a.scale}>
              {a.held.map((o) => (
                <group key={o.id} scale={o.scale}>
                  <SceneThing {...o} held />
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
                <ModelGuard key={a.item?.id} size={a.item?.size ?? [1, 1, 1]}>
                  <Character
                    {...rig}
                    item={a.item}
                    url={fileOf(a.item)}
                    expression={a.expression}
                    running={running}
                    open={a.speaking ? open : 0}
                  />
                </ModelGuard>
              </group>
            ) : (
              <Actor {...rig} />
            )}
          </group>
        );
      })}
    </>
  );
}
