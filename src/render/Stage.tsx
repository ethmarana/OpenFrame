import { Actor } from '../characters/Actor';
import { TownActor } from '../characters/TownActor';
import { Thing } from '../props/Thing';
import { Treadmill } from '../props/Treadmill';
import type { Snapshot } from '../scene/evaluate';

// Characters and loose objects. `open` is how far the speaker's mouth is open.
export function Stage({ snapshot, open }: { snapshot: Snapshot; open: number }) {
  const { actors, objects, beat } = snapshot;
  const { shot, local } = beat;
  return (
    <>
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
    </>
  );
}
