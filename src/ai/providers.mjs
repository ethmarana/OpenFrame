import { z } from 'zod';
import { plan, instructions, compile, settings, countFor } from './director.mjs';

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

export function requestFor(config, prompt, options) {
  const { provider, key, model } = credentials.parse(config);
  const input = z.string().trim().min(1).max(1600).parse(prompt);
  const system = instructions(settings.parse(options));
  const budget = 2000 + 130 * countFor(options.seconds);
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
  if (!text || text.length > 48000) throw new Error('No plan');
  return plan.parse(JSON.parse(text));
}

export async function generate(config, prompt, options, send = fetch) {
  try {
    const { url, headers, body } = requestFor(config, prompt, options);
    const r = await send(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(150000),
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { error: 'Provider HTTP ' + r.status + '. Check key, model access and quota.' };
    const raw = readPlan(config.provider, await r.json());
    return { episode: compile(raw, options) };
  } catch {
    return { error: 'No valid plan. Check model support, network, shot count and caption limits.' };
  }
}
