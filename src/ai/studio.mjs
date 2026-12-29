import { answer, chosenFor, schemaOf, stage } from './providers.mjs';
import { ask as consultant, assistants } from './assistants.mjs';
import { readScript } from './director.mjs';
import { made, makeMissing } from './maker.mjs';
import { fromLibrary } from './manifest/models.mjs';
import { numbered } from './script.mjs';
import { apply, defectsIn, reviewQuestion } from './review.mjs';
import { addItem, builtIn } from '../library/registry.ts';

// From a script to finished scenes: make what is missing, stage it, look at it, correct
// it. Every step after the staging may fail without losing the video.
// `library` holds built-in and saved models. `save` keeps a new one. `modelSheet` and
// `shotSheets` draw pictures; without them, or with an API key, nothing is looked at.
export async function makeStory(config, prompt, { library = builtIn, save, modelSheet, shotSheets, say = () => {}, send = fetch, consult = consultant } = {}) {
  const { script, error } = readScript(prompt);
  if (error) return { error };
  const local = Object.hasOwn(assistants, config.provider);
  const lines = numbered(script);
  const question = (q) => answer(config, q, send, consult);
  const notes = [];
  let shelf = library;
  const fresh = [];
  async function make(wanted) {
    say(wanted ? 'Making what is still missing…' : 'Checking the script for models the library lacks…');
    const result = await makeMissing(lines, shelf, { ask: question, schema: schemaOf(made), picture: local ? modelSheet : undefined, wanted, say });
    notes.push(...result.notes);
    for (const item of result.items) {
      shelf = addItem(shelf, item);
      fresh.push(item.id);
      await save?.(item).catch(() => notes.push(item.name + ' is in this video but could not be saved to your library.'));
    }
    return result;
  }
  const offer = () => (shelf === builtIn ? undefined : { ...fromLibrary(shelf), fresh });
  const staged = async () => {
    say('Staging your script… Long scripts can take a few minutes.');
    return stage({ ...config, offered: offer() }, prompt, send, consult);
  };

  const first = await make();
  // Signed out or out of usage: the next question would fail in the same way.
  if (first.error && first.error !== 'The new models could not be read.') return { error: first.error };
  let result = await staged();
  if (result.error) return { error: result.error };
  const missing = result.raw.missing.filter((m) => m.trim());
  if (missing.length && (await make(missing)).items.length) {
    const again = await staged();
    if (!again.error) result = again;
  }

  if (local && shotSheets) {
    const { raw, ...before } = result;
    const chosen = chosenFor(config.preset, offer());
    say('Looking at every shot…');
    const pictures = await shotSheets(before.episode).catch(() => undefined);
    if (pictures) {
      say('Checking that every shot makes sense…');
      const { schemaOf: shape, ...q } = reviewQuestion({ script: lines, instructions: chosen.instructions(), plan: chosen.plan, raw, episode: before.episode, defects: defectsIn(before.episode), pictures });
      const reply = await question({ ...q, schema: schemaOf(shape) });
      try {
        const done = apply(shape.parse(JSON.parse(reply.text)), { raw, result: before, direct: (plan) => chosen.direct(plan, script) });
        result = { ...done.result, raw: done.raw };
        if (done.changed.length) notes.push('Corrected after a look at the shots: ' + done.changed.map((w) => w.trim().slice(0, 80)).join('; ') + '.');
      } catch {
        notes.push('The shots could not be checked by the assistant.');
      }
    }
  }
  const { raw, ...story } = result;
  return { ...story, notes: [...notes, ...(story.notes ?? [])], raw };
}
