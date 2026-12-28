import test from 'node:test';
import assert from 'node:assert/strict';
import { activeGroup, captionGroups } from '../src/audio/captions.ts';
import { quotedWords, toneText, tonesOf } from '../src/render/captions/tones.ts';
import { covered, fullLine, layout, objectBox, SAFE, shown, wrap } from '../src/render/captions/place.ts';

const say = (text, line = 0, from = 0, step = 0.3) =>
  text.split(' ').map((w, i) => ({ line, w, s: from + i * step, e: from + (i + 0.95) * step }));
const phrases = (words, single) => captionGroups(words, single).map((c) => c.group.map((x) => x.w).join(' '));
const tones = (text, keywords) => {
  const words = say(text);
  return tonesOf(words, words, keywords, quotedWords(words));
};

test('phrases have one to three words and never leave an article behind', () => {
  const story =
    'On Monday I bought a cup of lemonade from the girl next door and the headteacher took it to the ' +
    'extraordinarily tidy office because a man in the corridor said that Mr. Price wanted the last one.';
  const found = phrases(say(story));
  assert.equal(found.join(' '), story);
  for (const p of found) {
    assert.ok(p.split(' ').length <= 3, p);
    assert.doesNotMatch(p, /(^| )(the|a|an|mr\.)$/i);
  }
  assert.equal(phrases(say(story), true).length, story.split(' ').length);
});

test('a phrase never crosses a cut, and the next one shows on its first frame', () => {
  // One sentence over two shots; 8 / 30 seconds is not exact in binary.
  const cut = 8;
  const words = [...say('she ran', 0, 0, 4 / 30), ...say('into the rain', 1, cut / 30 + 1e-9, 4 / 30)];
  const groups = captionGroups(words);
  assert.equal(activeGroup(groups, 0, cut - 1).group[0].w, 'she');
  assert.equal(activeGroup(groups, 1, cut).group[0].w, 'into');
  assert.equal(activeGroup(groups, 0, cut), undefined);
  assert.equal(activeGroup(groups, 1, 500), undefined);
});

test('short silences hold the phrase; long ones clear it', () => {
  const at = (s) => [
    { line: 0, w: 'Stop.', s: 0, e: 0.5 },
    { line: 0, w: 'Listen.', s, e: s + 0.5 },
  ];
  assert.equal(captionGroups(at(1))[0].end, 1);
  assert.equal(captionGroups(at(3))[0].end, 0.75);
});

test('keywords from the project win, in any case, over several words', () => {
  assert.deepEqual(
    tones('Then the Grim Reaper, waved on Monday', [
      { word: 'reaper', tone: 'object' },
      { word: 'grim reaper', tone: 'danger' },
    ]),
    [undefined, undefined, 'danger', 'danger', undefined, undefined, undefined],
  );
  // A keyword the shot never says does not switch the automatic colors off.
  assert.deepEqual(tones('my crush', [{ word: 'balloon', tone: 'object' }]), [undefined, 'romance']);
  // The whole shot is searched, so a phrase can hold half of a keyword.
  const words = say('the grim reaper');
  assert.deepEqual(tonesOf(words.slice(2), words, [{ word: 'grim reaper', tone: 'danger' }], new Set()), ['danger']);
});

test('without keywords, one run of words is colored by simple rules', () => {
  const _ = undefined;
  assert.deepEqual(tones('she said “ask me”'), [_, _, 'quote', 'quote']);
  assert.deepEqual(tones('on Friday 98'), [_, 'time', 'time']);
  assert.deepEqual(tones('ninety-eight times'), ['quote', _]);
  assert.deepEqual(tones('at 3:15'), [_, 'time']);
  assert.deepEqual(tones('No!'), ['danger']);
  assert.deepEqual(tones('no idea'), [_, _]);
  assert.deepEqual(tones('my crush died'), [_, _, 'danger']);
  assert.deepEqual(tones('he was well read'), [_, _, _, _]);
  assert.deepEqual(tones('so “never closed'), [_, _, _]);
  assert.deepEqual(toneText('Is it love?').map((r) => r.text), ['IS', 'IT', 'LOVE?']);
});

test('a quotation can run across shots', () => {
  const words = [...say('"I am', 0), ...say('still here," she', 1, 1)];
  assert.deepEqual([...quotedWords(words)].map((w) => w.w), ['"I', 'am', 'still', 'here,"']);
});

const head = (x, y, r) => ({ left: x - r / 0.5625, right: x + r / 0.5625, top: y - r, bottom: y + r });
const safe = (b) => b.top >= SAFE.top - 1e-9 && b.bottom <= SAFE.bottom + 1e-9;
test('captions sit just below the middle and step aside for faces', () => {
  const at = (heads) => layout(heads, [], '').caption;
  const normal = at([head(0.3, 0.4, 0.06), head(0.7, 0.4, 0.06)]);
  assert.ok(normal.top > 0.6 && normal.bottom < 0.7);
  assert.ok(at([head(0.5, 0.5, 0.18)]).top > normal.top, 'lower for a close-up');
  assert.ok(at([head(0.5, 0.62, 0.2)]).bottom < 0.3, 'at the top for a low head');
  // Walking through the usual place at any time in the shot moves it for the whole shot.
  const walk = [0.3, 0.45, 0.6].map((y) => head(0.5, y, 0.07));
  assert.ok(walk.every((h) => covered(at(walk), h) === 0));
  for (const y of [0.1, 0.3, 0.5, 0.7, 0.9]) assert.ok(safe(at([head(0.5, y, 0.2)])));
});

test('text and graphics keep to separate places inside the safe area', () => {
  const g = (kind, text = 'Hello', detail = '7') => ({ kind, text, detail, at: 0 });
  const sets = [
    [g('counter'), g('sound-word')],
    [g('rewind'), g('counter')],
    [g('comment'), g('comment', 'x '.repeat(30).trim()), g('comment')],
  ];
  const casts = [[], [head(0.25, 0.4, 0.07), head(0.75, 0.4, 0.07)], [head(0.5, 0.44, 0.16)]];
  for (const set of sets)
    for (const heads of casts) {
      const { caption, label, graphics } = layout(heads, set, 'MONDAY');
      const boxes = [caption, label, ...new Set(graphics)];
      boxes.forEach((a, i) => {
        assert.ok(safe(a));
        boxes.slice(i + 1).forEach((b) => assert.equal(covered(a, b), 0, JSON.stringify([a, b])));
      });
      assert.ok(heads.every((h) => covered(caption, h) === 0));
    }
});

test('wrapping balances lines and keeps every word', () => {
  assert.deepEqual(wrap('Do I drink the cursed lemonade?', 15), ['Do I drink', 'the cursed', 'lemonade?']);
  assert.deepEqual(wrap('', 10), []);
  assert.deepEqual(wrap('unbreakablelongword', 5), ['unbreakablelongword']);
});

test('the full line shrinks into the space below the lowest head', () => {
  const long =
    'I walked the long way home because nobody had told me that the bridge was closed, and by the time I ' +
    'arrived the soup was cold, the lights were off, and my sister had already eaten my share of the cake.';
  const boxOf = (f) => ({ left: 0.12, right: 0.88, top: f.top, bottom: f.top + f.height });
  const close = head(0.5, 0.48, 0.16);
  for (const heads of [[], [close], [head(0.2, 0.38, 0.08), head(0.7, 0.58, 0.04)]])
    for (const text of ['Short.', long]) {
      const f = fullLine(text, heads);
      assert.equal(f.lines.join(' '), text);
      assert.ok(heads.every((h) => f.top >= h.bottom), JSON.stringify(f));
      assert.ok(safe(boxOf(f)));
    }
  assert.ok(fullLine(long, [close]).size < fullLine(long, []).size);
  // No room below: it goes above the head. Nor below other text.
  const low = head(0.5, 0.68, 0.18);
  assert.ok(boxOf(fullLine(long, [low])).bottom <= low.top);
  const cards = { left: 0.07, right: 0.86, top: 0.5, bottom: 0.78 };
  assert.equal(covered(boxOf(fullLine('Short.', [cards])), cards), 0);
});

test('an end card clears the other graphics when it starts', () => {
  const kinds = ['counter', 'end-card', 'comment'].map((kind) => ({ kind, text: '', detail: '', at: 0 }));
  assert.deepEqual(shown(kinds, [0, 30, 40], 29), [true, false, false]);
  assert.deepEqual(shown(kinds, [0, 30, 40], 50), [false, true, false]);
});

test('captions treat the object of an insert like a face, held or not', () => {
  const at = [1, 1.5, 0.8];
  const cup = { id: 'cup', at, scale: 1, town: false, running: false, object: { size: [0.4, 0.5, 0.4], holder: 'dino' } };
  // Aimed at the middle of the object, so its box is centered.
  const camera = { position: [1, 1.75, 3], target: [1, 1.75, 0.8] };
  const [box] = objectBox(camera, cup);
  assert.ok(Math.abs(box.left + box.right - 1) < 1e-6 && Math.abs(box.top + box.bottom - 1) < 1e-6);
  assert.deepEqual(objectBox(camera, { ...cup, object: undefined }), []);
  const [big] = objectBox(camera, { ...cup, object: { size: [1, 1.2, 1] } });
  assert.equal(covered(layout([big], [], '').caption, big), 0);
});
