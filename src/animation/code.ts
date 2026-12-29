// A small language for animation. The assistant writes moves in it, one assignment per
// line, and this file reads and works them out. It can only do arithmetic on the numbers
// it is given: there is no way from here to files, the network or the page, so a script
// from anywhere can be staged safely. The same time always gives the same picture.
//
//   down = smooth(0.2, 0.9, t) - smooth(1.6, 2.4, t)   # a helper
//   claw.y = -1.1 * down                               # an output has a dot in its name
export type Values = Record<string, number>;
type Node = (v: Values) => number;
export type Program = { run: (inputs: Values) => Values; outputs: string[] };
export class CodeError extends Error {}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const eased = (x: number) => x * x * (3 - 2 * x);
const hash = (i: number) => {
  const n = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return n - Math.floor(n);
};
// Each with how many numbers it takes.
const functions: Record<string, [count: number, (...x: number[]) => number]> = {
  sin: [1, Math.sin], cos: [1, Math.cos], abs: [1, Math.abs], sqrt: [1, (x) => Math.sqrt(Math.max(0, x))], floor: [1, Math.floor], round: [1, Math.round], sign: [1, Math.sign],
  min: [2, Math.min], max: [2, Math.max], pow: [2, (a, b) => Math.pow(a, b)], mod: [2, (a, b) => (b ? a - b * Math.floor(a / b) : 0)], atan2: [2, Math.atan2],
  clamp: [3, (x, a, b) => clamp(x, a, b)],
  mix: [3, (a, b, w) => a + (b - a) * w],
  step: [2, (a, x) => (x >= a ? 1 : 0)],
  smooth: [3, (a, b, x) => (b === a ? Number(x >= a) : eased(clamp((x - a) / (b - a))))], // 0 before a, 1 after b
  bump: [3, (a, b, x) => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a)))], // up and down again
  back: [3, (a, b, x) => { const u = clamp((x - a) / (b - a)) - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; }], // arrives with an overshoot
  spring: [3, (a, speed, x) => (x <= a ? 0 : 1 - Math.exp(-4 * (x - a)) * Math.cos(speed * (x - a)))], // arrives and wobbles
  bounce: [3, (a, b, x) => { // falls to 1 and bounces
    let u = clamp((x - a) / (b - a));
    if (u < 0.36) return 7.5625 * u * u;
    if (u < 0.73) return 7.5625 * (u -= 0.545) * u + 0.75;
    if (u < 0.91) return 7.5625 * (u -= 0.818) * u + 0.9375;
    return 7.5625 * (u -= 0.9545) * u + 0.984375;
  }],
  noise: [1, (x) => { const i = Math.floor(x); return 2 * (hash(i) + (hash(i + 1) - hash(i)) * eased(x - i)) - 1; }], // smooth, -1 to 1
};
export const functionNames = Object.keys(functions);
const MAX = { text: 4000, lines: 80, depth: 40 };
const constants: Values = { pi: Math.PI };

type Token = { kind: 'number' | 'name' | 'sign'; text: string };
function tokensOf(text: string): Token[] {
  const out: Token[] = [];
  const pattern = /\s*(?:(\d+\.?\d*|\.\d+)|([a-z_][\w-]*(?:\.[a-z_][\w-]*)*)|(<=|>=|==|!=|&&|\|\||[-+*/%()<>?:,!]))/iy;
  while (pattern.lastIndex < text.length) {
    if (/^\s*$/.test(text.slice(pattern.lastIndex))) break;
    const from = pattern.lastIndex;
    const m = pattern.exec(text);
    if (!m) throw new CodeError('cannot read "' + text.slice(from, from + 12).trim() + '"');
    out.push(m[1] !== undefined ? { kind: 'number', text: m[1] } : m[2] !== undefined ? { kind: 'name', text: m[2] } : { kind: 'sign', text: m[3] });
  }
  return out;
}
const levels: Record<string, (a: number, b: number) => number>[] = [
  { '||': (a, b) => Number(Boolean(a || b)) },
  { '&&': (a, b) => Number(Boolean(a && b)) },
  { '<': (a, b) => Number(a < b), '>': (a, b) => Number(a > b), '<=': (a, b) => Number(a <= b), '>=': (a, b) => Number(a >= b), '==': (a, b) => Number(a === b), '!=': (a, b) => Number(a !== b) },
  { '+': (a, b) => a + b, '-': (a, b) => a - b },
  { '*': (a, b) => a * b, '/': (a, b) => (b ? a / b : 0), '%': (a, b) => (b ? a % b : 0) },
];
function expression(text: string, known: Set<string>): Node {
  // `a-b` is a subtraction: names inside a formula have no dashes unless they are known.
  const tokens = tokensOf(text).flatMap((t): Token[] => {
    if (t.kind !== 'name' || !t.text.includes('-') || known.has(t.text)) return [t];
    return tokensOf(t.text.replaceAll('-', ' - '));
  });
  let at = 0,
    depth = 0;
  const is = (s: string) => tokens[at]?.kind === 'sign' && tokens[at].text === s;
  const expect = (s: string) => {
    if (!is(s)) throw new CodeError('expected "' + s + '"' + (tokens[at] ? ' before "' + tokens[at].text + '"' : ' at the end'));
    at++;
  };
  function choice(): Node {
    if (++depth > MAX.depth) throw new CodeError('too deeply nested');
    const test = level(0);
    let node = test;
    if (is('?')) {
      at++;
      const yes = choice();
      expect(':');
      const no = choice();
      node = (v) => (test(v) ? yes(v) : no(v));
    }
    depth--;
    return node;
  }
  function level(n: number): Node {
    if (n === levels.length) return unary();
    let left = level(n + 1);
    while (tokens[at]?.kind === 'sign' && Object.hasOwn(levels[n], tokens[at].text)) {
      const [a, op] = [left, levels[n][tokens[at++].text]];
      const b = level(n + 1);
      left = (v) => op(a(v), b(v));
    }
    return left;
  }
  function unary(): Node {
    if (++depth > MAX.depth) throw new CodeError('too deeply nested');
    let node: Node;
    const t = tokens[at++];
    if (!t) throw new CodeError('the formula is not finished');
    if (t.text === '-' || t.text === '+' || t.text === '!') {
      const x = unary();
      node = t.text === '-' ? (v) => -x(v) : t.text === '!' ? (v) => Number(!x(v)) : x;
    } else if (t.text === '(') {
      node = choice();
      expect(')');
    } else if (t.kind === 'number') {
      const x = Number(t.text);
      node = () => x;
    } else if (t.kind === 'name' && is('(')) {
      if (!Object.hasOwn(functions, t.text)) throw new CodeError('there is no function ' + t.text);
      const [count, use] = functions[t.text];
      at++;
      const args: Node[] = [];
      while (!is(')')) {
        args.push(choice());
        if (!is(')')) expect(',');
      }
      at++;
      if (args.length !== count) throw new CodeError(t.text + ' takes ' + count + ' numbers, not ' + args.length);
      node = (v) => use(...args.map((a) => a(v)));
    } else if (t.kind === 'name') {
      if (!known.has(t.text)) throw new CodeError(t.text + ' is not known here');
      node = (v) => v[t.text] ?? 0;
    } else throw new CodeError('unexpected "' + t.text + '"');
    depth--;
    return node;
  }
  const node = choice();
  if (at < tokens.length) throw new CodeError('unexpected "' + tokens[at].text + '"');
  return node;
}

// `allowed` says which outputs exist. Problems name the line they are on.
export function program(text: string, inputs: readonly string[], allowed: (output: string) => boolean): Program {
  if (text.length > MAX.text) throw new CodeError('The code is longer than ' + MAX.text + ' characters.');
  const lines = text.split(/[\n;]/).map((l) => l.replace(/#.*|\/\/.*/, '').trim());
  if (lines.length > MAX.lines) throw new CodeError('The code is longer than ' + MAX.lines + ' lines.');
  const known = new Set([...inputs, ...Object.keys(constants)]);
  const steps: [string, Node][] = [];
  const outputs = new Set<string>();
  lines.forEach((line, i) => {
    if (!line) return;
    try {
      const m = /^([a-z_][\w-]*(?:\.[a-z_][\w-]*)*)\s*=(?!=)\s*(.+)$/i.exec(line);
      if (!m) throw new CodeError('write name = formula');
      const [, name, formula] = m;
      if (inputs.includes(name) || Object.hasOwn(constants, name)) throw new CodeError(name + ' is given and cannot be set');
      if (name.includes('.')) {
        if (!allowed(name)) throw new CodeError('there is nothing called ' + name + ' to move');
        outputs.add(name);
      }
      steps.push([name, expression(formula, known)]);
      known.add(name);
    } catch (e) {
      if (!(e instanceof CodeError)) throw e;
      throw new CodeError('Line ' + (i + 1) + ': ' + e.message + '.');
    }
  });
  if (!outputs.size) throw new CodeError('The code moves nothing.');
  return {
    outputs: [...outputs],
    run(given) {
      const v: Values = Object.assign(Object.create(null), constants, given);
      for (const [name, node] of steps) {
        const x = node(v);
        v[name] = Number.isFinite(x) ? clamp(x, -1e6, 1e6) : 0;
      }
      return v;
    },
  };
}
