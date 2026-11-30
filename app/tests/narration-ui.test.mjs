import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, wrap, render, attach } from '../../shared/narration.ts';
const context = { StoryNarration: { parse, wrap, render, attach } };
const clean = (value) => JSON.parse(JSON.stringify(value));
test('limited narration syntax preserves paragraphs, literals and untrusted markup safely', () => {
  assert.deepEqual(clean(parse('Hello. *She opens\nthe gate.* Yes.')), [
    { text: 'Hello. ', narration: false },
    { text: 'She opens\nthe gate.', narration: true },
    { text: ' Yes.', narration: false },
  ]);
  for (const text of ['unmatched *scene', '**bold**', '***', '* *', '2 * 3'])
    assert.equal(
      parse(text)
        .map((p) => p.text)
        .join(''),
      text,
    );
  assert.equal(
    parse('a \\*star\\*')
      .map((p) => p.text)
      .join(''),
    'a *star*',
  );
  const nodes = [];
  const element = {
    ownerDocument: { createElement: () => ({}) },
    replaceChildren() {
      nodes.length = 0;
    },
    append(node) {
      nodes.push(node);
    },
  };
  render(element, '*<img src=x onerror=evil()>*');
  assert.equal(nodes[0].textContent, '<img src=x onerror=evil()>');
  assert.equal(nodes[0].className, 'narration-span narration-block');
  assert.equal(nodes[0].innerHTML, undefined);
});
test('selection wrapping preserves raw text, Unicode, multiline selection and exact length limit', () => {
  assert.deepEqual(clean(wrap('Hi there', 3, 8)), { text: 'Hi *there*', start: 4, end: 9 });
  assert.deepEqual(clean(wrap('Hi', 1, 1)), { text: 'H**i', start: 2, end: 2 });
  assert.equal(wrap('1234', 0, 4, 5), null);
  assert.equal(wrap('1234', 0, 4, 6).text, '*1234*');
  assert.equal(wrap('😀 test', 1, 1).text, '*😀* test');
  assert.equal(wrap('a\nb', 0, 3).text, '*a\nb*');
  assert.throws(() => wrap('a', 2, 2), /Invalid selection/);
});
test('toolbar restores selection and draft events without submitting and refuses overflow', () => {
  const events = {},
    buttons = {},
    emitted = [];
  let limited = 0;
  const textarea = {
    value: 'Hello scene',
    selectionStart: 6,
    selectionEnd: 11,
    maxLength: 13,
    addEventListener: (name, fn) => (events[name] = fn),
    focus() {},
    setRangeText(value, start, end) {
      this.value = this.value.slice(0, start) + value + this.value.slice(end);
    },
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
    dispatchEvent(event) {
      emitted.push(event.type);
    },
  };
  const button = { addEventListener: (name, fn) => (buttons[name] = fn) };
  globalThis.document = { activeElement: textarea };
  globalThis.Event = class {
    constructor(type) {
      this.type = type;
    }
  };
  context.StoryNarration.attach(textarea, button, () => limited++);
  events.select();
  buttons.pointerdown({ pointerType: 'mouse', preventDefault() {} });
  buttons.click();
  assert.equal(textarea.value, 'Hello *scene*');
  assert.equal(textarea.selectionStart, 7);
  assert.equal(textarea.selectionEnd, 12);
  assert.deepEqual(emitted, ['input']);
  buttons.click();
  assert.equal(limited, 1);
  assert.equal(textarea.value, 'Hello *scene*');
  textarea.disabled = true;
  buttons.click();
  assert.equal(limited, 1);
});

test('inline narrative separates speech safely without empty paragraph boundaries', () => {
  const nodes = [],
    element = {
      ownerDocument: { createElement: () => ({}) },
      replaceChildren() {
        nodes.length = 0;
      },
      append(n) {
        nodes.push(n);
      },
    };
  const raw = 'Hallo. *Sie stellt die Tasse ab.* Wie geht es dir?';
  render(element, raw);
  assert.deepEqual(
    nodes.map((n) => n.className),
    ['speech-block', 'narration-span narration-block', 'speech-block'],
  );
  assert.deepEqual(
    nodes.map((n) => n.textContent),
    ['Hallo. ', 'Sie stellt die Tasse ab.', ' Wie geht es dir?'],
  );
  render(element, '*Erster\nGedanke.*\n\n*Zweiter.*');
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].textContent, 'Erster\nGedanke.');
  assert.equal(raw, 'Hallo. *Sie stellt die Tasse ab.* Wie geht es dir?');
});
