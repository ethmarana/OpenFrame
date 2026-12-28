import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectModel } from './gltf.ts';
import { addItem, builtIn, parseItem, type Library } from './registry.ts';
import type { LibraryItem } from './schema.ts';

// Node only. The user's saved models: one <id>.json each, with <id>.glb or
// <id>.gltf beside it when the model is a file. Ids are checked before they
// become paths, so nothing is read or written outside `folder`.
async function put(path: string, data: string | Uint8Array) {
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, data);
    await rename(temporary, path);
  } catch (e) {
    await rm(temporary, { force: true });
    throw e;
  }
}

// One damaged entry is reported and skipped; the others still load.
export async function readLibrary(folder: string) {
  const problems: { file: string; reason: string }[] = [];
  let library: Library = builtIn;
  const names = await readdir(folder).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return [] as string[];
    throw e;
  });
  for (const file of names.filter((n) => /^[a-z][a-z0-9_-]{0,31}\.json$/.test(n)).sort())
    try {
      const item = parseItem(JSON.parse(await readFile(join(folder, file), 'utf8')));
      if (file !== item.id + '.json') throw Error('The file name does not match the id ' + item.id + '.');
      if (item.model.type === 'gltf') inspectModel(await readFile(join(folder, item.model.file)), item.kind);
      library = addItem(library, item);
    } catch (e) {
      problems.push({ file, reason: (e as Error).message });
    }
  return { library, problems };
}

// Saves an entry the AI or the user made. For a GLB or GLTF, pass its bytes:
// size and attachment points are measured, so they may be left out.
export async function saveItem(folder: string, data: unknown, model?: Uint8Array, { replace = false } = {}): Promise<LibraryItem> {
  let entry = data as Record<string, unknown>;
  if (model) {
    const kind = entry.kind;
    if (kind !== 'character' && kind !== 'prop') throw Error('Say whether this file is a character or a prop.');
    const { size, attach } = inspectModel(model, kind);
    // GLB files start with "glTF"; the text form is JSON.
    const binary = new TextDecoder().decode(model.subarray(0, 4)) === 'glTF';
    const file = entry.id + (binary ? '.glb' : '.gltf');
    entry = { ...entry, size, attach: { ...attach, ...(entry.attach as object) }, model: { type: 'gltf', file } };
  }
  const item = parseItem(entry);
  if (item.model.type === 'gltf' && !model) throw Error('The model file for ' + item.name + ' is missing.');
  const { library } = await readLibrary(folder);
  addItem(library, item, { replace });
  await mkdir(folder, { recursive: true });
  if (model && item.model.type === 'gltf') await put(join(folder, item.model.file), model);
  await put(join(folder, item.id + '.json'), JSON.stringify(item, null, 2) + '\n');
  // A replaced entry may leave a file of the other kind behind.
  const old = library.find((i) => i.id === item.id)?.model;
  if (old?.type === 'gltf' && !(item.model.type === 'gltf' && item.model.file === old.file))
    await rm(join(folder, old.file), { force: true });
  return item;
}

export async function removeItem(folder: string, id: string) {
  const { library } = await readLibrary(folder);
  const item = library.find((i) => i.id === id);
  if (!item || builtIn.includes(item)) throw Error('There is no saved model named ' + id + '.');
  await rm(join(folder, id + '.json'));
  if (item.model.type === 'gltf') await rm(join(folder, item.model.file), { force: true });
}
