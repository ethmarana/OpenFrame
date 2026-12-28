import { findCharacter } from '../library/registry.ts';
import { cast } from '../library/characters.ts';
import { lookSchema, type Look } from '../characters/look.ts';
import type { PropItem } from '../library/schema.ts';
import type { CompiledScene } from '../scene/compile.ts';
import type { SceneObject } from '../scene/schema.ts';
import { linesOf, type Tile } from './screens.ts';

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
// Strangers in a class, and anyone who has no built look.
const crowd = cast.filter((c) => ['theo', 'mum', 'kai', 'teacher', 'axel', 'dad', 'ruby'].includes(c.id)).map((c): Look => lookSchema.parse(c.look));
type Story = Pick<CompiledScene, 'project' | 'models'>;
const known = new WeakMap<SceneObject, { models: Story['models']; tiles: Tile[] }>();

// The people a class on a screen shows. A name can be a character of this story.
export function tilesOf(o: SceneObject, item: PropItem | undefined, { project, models }: Story): Tile[] | undefined {
  const kind = o.screen ?? (item?.model.type === 'parts' ? item.model.parts.find((p) => p.screen)?.screen : undefined);
  if (kind !== 'class') return undefined;
  const made = known.get(o);
  if (made?.models === models) return made.tiles;
  const names = linesOf(o.text ?? '').slice(0, 9);
  const tiles = (names.length ? names : ['Ana', 'Ben', 'Chloe', 'Dev']).map((given, i): Tile => {
    const muted = /\bmuted\b/i.test(given);
    const name = given.replace(/\s*[([]?\s*\bmuted\b\s*[)\]]?/i, '').trim() || 'Guest';
    const own = project.cast.find((c) => plain(c.id) === plain(name)) ?? project.cast.find((c) => plain(models.get(c.id)?.name ?? '') === plain(name));
    const model = own ? models.get(own.id) : findCharacter(project.library ?? [], name);
    const look = model?.model.type === 'look' ? model.model.look : crowd[(i * 3 + name.length) % crowd.length];
    // An id such as gas_man reads as "Gas man".
    const shown = name === own?.id ? name.replace(/[_-]+/g, ' ') : name;
    return { name: shown.charAt(0).toUpperCase() + shown.slice(1), look, muted, ...(own ? { id: own.id } : {}) };
  });
  known.set(o, { models, tiles });
  return tiles;
}
