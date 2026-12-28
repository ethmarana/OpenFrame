import { z } from 'zod';
import { plan, instructions, direct, MAX_SCRIPT } from './director.mjs';
import { ask, assistants, AssistantError } from './assistants.mjs';
import { splitScript, numbered } from './script.mjs';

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
const { $schema, ...schema } = z.toJSONSchema(plan, { target: 'draft-7' });

const readScript = (prompt) => splitScript(z.string().trim().min(1).max(MAX_SCRIPT).parse(prompt));

export function requestFor(config, prompt) {
  const { provider, key, model } = credentials.parse(config);
  const script = readScript(prompt);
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

export function readPlan(provider, result) {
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
  return plan.parse(JSON.parse(text));
}

// `config` is an API connection, or { provider: 'claude' | 'codex' } to use the
// assistant installed on this computer.
export async function generate(config, prompt, send = fetch, consult = ask) {
  const local = Object.hasOwn(assistants, config.provider);
  let request, script;
  try {
    script = readScript(prompt);
    if (!local) request = requestFor(config, prompt);
  } catch {
    return { error: 'Use a script of up to ' + MAX_SCRIPT.toLocaleString('en-US') + ' characters.' };
  }
  let raw;
  try {
    if (local) {
      const text = await consult(config.provider, { system: instructions(), input: numbered(script), schema });
      return finish(plan.parse(JSON.parse(text)), script);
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
    raw = readPlan(config.provider, await r.json());
  } catch (error) {
    if (error instanceof AssistantError) return { error: error.message };
    return { error: 'No usable answer. Check the network and that the model supports structured output.' };
  }
  return finish(raw, script);
}
function finish(raw, script) {
  try {
    return direct(raw, script);
  } catch (error) {
    // Schema errors are long lists; our own messages are written for people.
    const own = error instanceof Error && error.constructor === Error;
    return { error: own ? error.message : 'The AI returned scenes the engine cannot play. Try again.' };
  }
}
