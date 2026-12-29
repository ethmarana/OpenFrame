import { answer, chosenFor, schemaOf, stage } from './providers.mjs';
import { ask as consultant, assistants } from './assistants.mjs';
import { readScript } from './director.mjs';
import { made, makeMissing } from './maker.mjs';
import { fromLibrary } from './manifest/models.mjs';
import { numbered } from './script.mjs';
import { apply, betterMoves, defectsIn, reviewQuestion } from './review.mjs';
import { addItem, builtIn } from '../library/registry.ts';

// From a script to finished scenes: make what is missing, stage it, look at it, correct
// it. Every step after the staging may fail without losing the video.
// `library` holds built-in and saved models and `moves` the saved animation. `save` and
// `saveMove` keep new ones. `modelSheets` and `shotSheets` draw pictures; without them, or with an API key, nothing is looked at.
export async function makeStory(config, prompt, { library = builtIn, moves = [], save, saveMove, modelSheets, shotSheets, say = () => {}, send = fetch, consult = consultant } = {}) {
  const { script, error } = readScript(prompt);
  if (error) return { error };
  const local = Object.hasOwn(assistants, config.provider);
  const lines = numbered(script);
  const question = (q) => answer(config, q, send, consult);
  const notes = [];
  let shelf = library;
  let known = moves;
  const fresh = [];
  async function make(wanted) {
    say(wanted ? 'Making what is still missing…' : 'Checking the script for models and animation it needs…');
    const result = await makeMissing(lines, shelf, { ask: question, schema: schemaOf(made), picture: local ? modelSheets : undefined, wanted, known, say });
    notes.push(...result.notes);
    for (const item of result.items) {
      shelf = addItem(shelf, item);
      fresh.push(item.id);
      await save?.(item).catch(() => notes.push(item.name + ' is in this video but could not be saved to your library.'));
    }
    known = [...known, ...result.moves];
    for (const move of result.moves) await saveMove?.(move).catch(() => notes.push('The move ' + move.id + ' is in this video but could not be saved.'));
    return result;
  }
  const offer = () => (shelf === builtIn && !known.length ? undefined : { ...fromLibrary(shelf), fresh, moves: known });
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
  if (missing.length) {
    const more = await make(missing);
    const again = more.items.length || more.moves.length ? await staged() : undefined;
    if (again && !again.error) result = again;
  }

  // Looked at twice at most: the second time to see what the corrections did.
  for (let round = 0; local && shotSheets && round < 2; round++) {
    const { raw, ...before } = result;
    let chosen = chosenFor(config.preset, offer());
    say(round ? 'Looking at the corrected shots…' : 'Looking at every shot…');
    const pictures = await shotSheets(before.episode).catch(() => undefined);
    if (!pictures) break;
    say('Checking that every shot makes sense…');
    const { schemaOf: shape, ...q } = reviewQuestion({ script: lines, instructions: chosen.instructions(), plan: chosen.plan, raw, episode: before.episode, defects: defectsIn(before.episode), pictures });
    const reply = await question({ ...q, schema: schemaOf(shape) });
    try {
      const review = shape.parse(JSON.parse(reply.text));
      const direct = (plan) => chosen.direct(plan, script);
      const rewritten = betterMoves(review, before.episode.moves ?? [], shelf);
      let base = before;
      if (rewritten.length) {
        known = known.map((m) => rewritten.find((x) => x.id === m.id) ?? m);
        chosen = chosenFor(config.preset, offer());
        base = direct(raw);
        for (const move of rewritten) await saveMove?.(move).catch(() => {});
      }
      const done = apply(review, { raw, result: base, direct });
      result = { ...done.result, raw: done.raw };
      const changed = [...rewritten.map((m) => 'the move ' + m.id + ': ' + review.moves.find((x) => x.id === m.id).why), ...done.changed];
      if (!changed.length) break;
      notes.push((round ? 'Corrected after a second look: ' : 'Corrected after a look at the shots: ') + changed.map((w) => w.trim().slice(0, 80)).join('; ') + '.');
    } catch {
      if (!round) notes.push('The shots could not be checked by the assistant.');
      break;
    }
  }
  const { raw, ...story } = result;
  return { ...story, notes: [...notes, ...(story.notes ?? [])], raw };
}
