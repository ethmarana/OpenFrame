// Use the coding assistant already signed in on this computer. No API key is
// read or stored: the official command-line tool handles its own login.
import { spawn } from 'node:child_process';
import { access, constants, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

export class AssistantError extends Error {}
export const assistants = {
  claude: { name: 'Claude Code', login: 'claude' },
  codex: { name: 'Codex', login: 'codex login' },
};
const LIMIT = 12 * 60 * 1000;

// Apps opened from the Finder get a short PATH, so check the usual folders too.
export async function locate(tool) {
  const home = homedir();
  const folders = [
    ...(process.env.PATH ?? '').split(delimiter),
    join(home, '.local/bin'),
    join(home, '.claude/local'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ];
  for (const folder of folders.filter(Boolean)) {
    const path = join(folder, tool);
    if (await access(path, constants.X_OK).then(() => true, () => false)) return path;
  }
  return null;
}
export async function installed() {
  const found = {};
  for (const tool of Object.keys(assistants)) found[tool] = (await locate(tool)) !== null;
  return found;
}

// Leave out API keys, which would bill separately, and settings of any
// assistant session this app was itself started from.
export function cleanEnv(env) {
  const keep = new Set(['CLAUDE_CONFIG_DIR', 'CODEX_HOME']);
  return Object.fromEntries(
    Object.entries(env).filter(([k]) => keep.has(k) || !/^(ANTHROPIC|CLAUDE|OPENAI|CODEX)/.test(k)),
  );
}

const running = new Set();
process.on('exit', () => running.forEach((child) => child.kill()));
function run(path, args, input, cwd) {
  return new Promise((resolve, reject) => {
    const env = cleanEnv(process.env);
    // An npm-installed tool needs to find the node beside it.
    env.PATH = [join(path, '..'), env.PATH].filter(Boolean).join(delimiter);
    const child = spawn(path, args, { cwd, env, timeout: LIMIT, stdio: ['pipe', 'pipe', 'pipe'] });
    running.add(child);
    let out = '',
      err = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    child.stderr.setEncoding('utf8').on('data', (d) => (err = (err + d).slice(-4000)));
    child.on('error', reject);
    child.on('close', (code, signal) => {
      running.delete(child);
      resolve({ code, signal, out, err });
    });
    child.stdin.on('error', () => {}); // it may exit before reading everything
    child.stdin.end(input);
  });
}

// Neither tool gets project access: both run in an empty folder. Claude Code has
// no tools at all and Codex is read-only. `pictures` are PNG files as buffers.
export async function ask(tool, { system, input, schema, pictures = [] }, exec = run, find = locate) {
  const { name, login } = assistants[tool];
  const path = await find(tool);
  if (!path) throw new AssistantError(name + ' is not installed on this computer.');
  const folder = await mkdtemp(join(tmpdir(), 'openframe-'));
  try {
    let result, text;
    if (tool === 'claude') {
      // Pictures need the streaming format, whose last line is the same reply.
      const formats = pictures.length ? ['--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'] : ['--output-format', 'json'];
      const args = ['-p', ...formats, '--json-schema', JSON.stringify(schema), '--tools', ''];
      args.push('--safe-mode', '--no-session-persistence', '--system-prompt', system);
      args.push('--model', 'opus', '--fallback-model', 'sonnet', '--effort', 'medium');
      const images = pictures.map((p) => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: p.toString('base64') } }));
      const message = { type: 'user', message: { role: 'user', content: [{ type: 'text', text: input }, ...images] } };
      result = await exec(path, args, pictures.length ? JSON.stringify(message) + '\n' : input, folder);
      let reply;
      try {
        reply = JSON.parse(pictures.length ? result.out.trim().split('\n').at(-1) : result.out);
      } catch {
        reply = {};
      }
      if (!reply.is_error && reply.structured_output) text = JSON.stringify(reply.structured_output);
      else result.err += ' ' + (reply.result ?? '');
    } else {
      const shape = join(folder, 'schema.json'),
        answer = join(folder, 'answer.json');
      await writeFile(shape, JSON.stringify(schema));
      const args = ['exec', '--ephemeral', '--ignore-user-config', '--skip-git-repo-check', '--sandbox', 'read-only'];
      args.push('--web-search', 'disabled', '--color', 'never', '--output-schema', shape, '-o', answer, '-C', folder);
      for (const [i, picture] of pictures.entries()) {
        const file = join(folder, 'picture' + i + '.png');
        await writeFile(file, picture);
        args.push('--image=' + file);
      }
      args.push('-');
      const message = system + '\nAnswer directly without running commands.\n\nTHE INPUT\n' + input;
      result = await exec(path, args, message, folder);
      if (result.code === 0) text = await readFile(answer, 'utf8').catch(() => undefined);
    }
    if (text) return text;
    const { err, signal } = result;
    if (signal) throw new AssistantError(name + ' took too long. Try a shorter script.');
    if (/log ?in|logged out|unauthori[sz]ed|authenticat|\b401\b/i.test(err))
      throw new AssistantError(name + ' is signed out. Run "' + login + '" in Terminal, sign in, then try again.');
    if (/limit|quota|\b429\b/i.test(err))
      throw new AssistantError('Your ' + name + ' usage limit is reached. Wait for it to reset or switch assistant.');
    throw new AssistantError(name + ' could not finish. Update it, then try again.');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
