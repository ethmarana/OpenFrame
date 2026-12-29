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
// One director per preset, built when it is first asked for.
const directors = new Map();
function directorFor(preset) {
  if (!directors.has(preset)) {
    const made = director({}, preset);
    const { $schema, ...schema } = z.toJSONSchema(made.plan, { target: 'draft-7' });
    directors.set(preset, { ...made, schema });
  }
  return directors.get(preset);
}

export function requestFor({ preset, ...config }, prompt) {
  const { instructions, schema } = directorFor(preset);
  const { provider, key, model } = credentials.parse(config);
  const { script, error } = readScript(prompt);
  if (error) throw Error(error);
  const input = numbered(script);
  const system = instructions();
  // Room for reasoning plus roughly one scene per piece of script.
  const budget = Math.min(32000, 10000 + 350 * script.pieces.length);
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

export function readPlan(provider, result, preset) {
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
  return directorFor(preset).plan.parse(JSON.parse(text));
}

// `config` is an API connection, or { provider: 'claude' | 'codex' } to use the
// assistant installed on this computer. `preset` in it names a way of directing.
export async function generate(config, prompt, send = fetch, consult = ask) {
  const local = Object.hasOwn(assistants, config.provider);
  const { script, error } = readScript(prompt);
  if (error) return { error };
  let request, chosen;
  try {
    chosen = directorFor(config.preset);
  } catch {
    return { error: 'Choose a directing preset from the list.' };
  }
  const { plan, instructions, schema } = chosen;
  try {
    if (!local) request = requestFor(config, prompt);
  } catch {
    return { error: 'Check the provider, key and model name.' };
  }
  let raw;
  try {
    if (local) {
      const text = await consult(config.provider, { system: instructions(), input: numbered(script), schema });
      return finish(plan.parse(JSON.parse(text)), script, chosen);
    }
    const { url, headers, body } = request;
    const r = await send(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(300000),
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { error: 'Provider HTTP ' + r.status + '. Check key, model access and quota.' };
    raw = readPlan(config.provider, await r.json(), config.preset);
  } catch (error) {
    if (error instanceof AssistantError) return { error: error.message };
    return { error: 'No usable answer. Check the network and that the model supports structured output.' };
  }
  return finish(raw, script, chosen);
}
function finish(raw, script, { direct }) {
  try {
    return direct(raw, script);
  } catch (error) {
    // Schema errors are long lists; our own messages are written for people.
    const own = error instanceof Error && error.constructor === Error;
    return { error: own ? error.message : 'The AI returned scenes the engine cannot play. Try again.' };
  }
}
