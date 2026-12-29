import { z } from 'zod';
import { director, readScript } from './director.mjs';
import { ask, assistants, AssistantError } from './assistants.mjs';
import { numbered } from './script.mjs';

export const credentials = z.strictObject({
  provider: z.enum(['openai', 'anthropic', 'gemini']),
  key: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .regex(/^[!-~]+$/),
  model: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{1,120}$/),
});
export function schemaOf(shape) {
  const { $schema, ...schema } = z.toJSONSchema(shape, { target: 'draft-7' });
  return schema;
}
// One director per preset, built when it is first asked for. One with models of its
// own is built for that script.
const directors = new Map();
export { directorFor as chosenFor };
function directorFor(preset, offered) {
  if (!offered && directors.has(preset)) return directors.get(preset);
  const made = director(offered, preset);
  const built = { ...made, schema: schemaOf(made.plan) };
  if (!offered) directors.set(preset, built);
  return built;
}

export function requestFor({ preset, offered, ...config }, prompt) {
  const { instructions, schema } = directorFor(preset, offered);
  const { script, error } = readScript(prompt);
  if (error) throw Error(error);
  return bodyFor(config, { system: instructions(), input: numbered(script), schema, budget: budgetOf(script) });
}
// Room for reasoning plus roughly one scene per piece of script.
const budgetOf = (script) => Math.min(32000, 10000 + 350 * script.pieces.length);
function bodyFor(config, { system, input, schema, budget = 16000 }) {
  const { provider, key, model } = credentials.parse(config);
  if (provider === 'openai')
    return {
      url: 'https://api.openai.com/v1/responses',
      headers: { Authorization: 'Bearer ' + key },
      body: {
        model,
        input,
        instructions: system,
        store: false,
        max_output_tokens: budget,
        text: { format: { type: 'json_schema', name: 'story', strict: true, schema } },
      },
    };
  if (provider === 'anthropic')
    return {
      url: 'https://api.anthropic.com/v1/messages',
      headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' },
      body: {
        model,
        system,
        messages: [{ role: 'user', content: input }],
        max_tokens: budget,
        output_config: { format: { type: 'json_schema', schema } },
      },
    };
  return {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    headers: { 'x-goog-api-key': key },
    body: {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: input }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        maxOutputTokens: budget,
      },
    },
  };
}

export const readPlan = (provider, result, preset) => directorFor(preset).plan.parse(JSON.parse(textOf(provider, result)));
function textOf(provider, result) {
  let text;
  if (provider === 'openai' && result.status === 'completed') {
    const parts = result.output.filter((o) => o.type === 'message').flatMap((o) => o.content);
    if (parts.some((p) => p.type === 'refusal')) throw new Error('No plan');
    text = parts
      .filter((p) => p.type === 'output_text')
      .map((p) => p.text)
      .join('');
  }
  if (provider === 'anthropic' && result.stop_reason === 'end_turn') {
    text = result.content
      .filter((p) => p.type === 'text')
      .map((p) => p.text)
      .join('');
  }
  if (provider === 'gemini' && result.candidates?.[0]?.finishReason === 'STOP') {
    text = result.candidates[0].content.parts
      .filter((p) => !p.thought)
      .map((p) => p.text)
      .join('');
  }
  if (!text || text.length > 200000) throw new Error('No plan');
  return text;
}

// Asks once and returns the JSON as text, or { error } with words for the user.
// `config` is an API connection, or { provider: 'claude' | 'codex' } to use the
// assistant installed on this computer, the only kind that is shown pictures.
export async function answer({ provider, key, model }, question, send = fetch, consult = ask) {
  try {
    if (Object.hasOwn(assistants, provider)) return { text: await consult(provider, question) };
    let request;
    try {
      request = bodyFor({ provider, key, model }, question);
    } catch {
      return { error: 'Check the provider, key and model name.' };
    }
    const r = await send(request.url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(300000),
      headers: { ...request.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(request.body),
    });
    if (!r.ok) return { error: 'Provider HTTP ' + r.status + '. Check key, model access and quota.' };
    return { text: textOf(provider, await r.json()) };
  } catch (error) {
    return { error: error instanceof AssistantError ? error.message : unusable };
  }
}
const unusable = 'No usable answer. Check the network and that the model supports structured output.';

// `preset` names a way of directing, and `offered` replaces lists of what may be used,
// for example with a saved library.
export async function generate(...given) {
  const { raw, ...result } = await stage(...given);
  return result;
}
// The same, with the plan as it was answered in `raw`.
export async function stage({ preset, offered, ...config }, prompt, send = fetch, consult = ask) {
  const { script, error } = readScript(prompt);
  if (error) return { error };
  let chosen;
  try {
    chosen = directorFor(preset, offered);
  } catch {
    return { error: 'Choose a directing preset from the list.' };
  }
  const { plan, instructions, schema } = chosen;
  const said = await answer(config, { system: instructions(), input: numbered(script), schema, budget: budgetOf(script) }, send, consult);
  if (said.error) return said;
  let raw;
  try {
    raw = plan.parse(JSON.parse(said.text));
  } catch {
    return { error: unusable };
  }
  return { ...finish(raw, script, chosen), raw };
}
export function finish(raw, script, { direct }) {
  try {
    return direct(raw, script);
  } catch (error) {
    // Schema errors are long lists; our own messages are written for people.
    const own = error instanceof Error && error.constructor === Error;
    return { error: own ? error.message : 'The AI returned scenes the engine cannot play. Try again.' };
  }
}
