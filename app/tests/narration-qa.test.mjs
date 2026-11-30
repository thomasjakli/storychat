import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, wrap, render, attach } from '../../shared/narration.ts';
const context = { StoryNarration: { parse, wrap, render, attach } };
test('QA narration rendering stays inert across hostile mixed content and degenerate long markers', () => {
  const nodes = [];
  const element = {
    ownerDocument: {
      createElement: (tag) => {
        assert.equal(tag, 'span');
        return {};
      },
    },
    replaceChildren() {
      nodes.length = 0;
    },
    append(node) {
      nodes.push(node);
    },
  };
  const payload =
    'Before *<script>fetch("https://invalid.example")</script>* after \\*literal\\* **bold**';
  render(element, payload);
  assert.ok(nodes.some((n) => n.className?.split(' ').includes('narration-span')));
  assert.ok(nodes.every((n) => !Object.hasOwn(n, 'innerHTML')));
  assert.equal(
    nodes.map((n) => n.textContent).join(''),
    'Before <script>fetch("https://invalid.example")</script> after *literal* **bold**',
  );
  for (const value of ['*'.repeat(8000), '\\*'.repeat(4000), '*\n\n*', '😀 *one*\n*two*']) {
    const parts = parse(value);
    assert.ok(parts.length <= value.length);
    assert.ok(parts.every((p) => !p.narration || p.text.trim().length > 0));
  }
});
test('QA wrapping does not rewrite surrounding text or invent context structure', () => {
  const raw = 'Hello 😀\nscene <tag> stays';
  const start = raw.indexOf('scene'),
    end = start + 5;
  const result = wrap(raw, start, end);
  assert.equal(result.text.slice(0, start), raw.slice(0, start));
  assert.equal(result.text.slice(end + 2), raw.slice(end));
  assert.equal(result.text.slice(result.start, result.end), 'scene');
  assert.equal(wrap('x'.repeat(7999), 0, 1), null);
  assert.equal(wrap('x'.repeat(7998), 0, 1).text.length, 8000);
});
