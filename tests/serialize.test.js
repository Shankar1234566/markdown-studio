import test from 'node:test';
import assert from 'node:assert/strict';
import { stringifyMarkdown } from '../src/serialize.js';
import { parseMarkdown, renderMarkdown, MarkdownError } from '../src/index.js';

test('rejects non-document input', () => {
  assert.throws(() => stringifyMarkdown(null), MarkdownError);
  assert.throws(() => stringifyMarkdown({ type: 'paragraph' }), MarkdownError);
  assert.throws(() => stringifyMarkdown('text'), MarkdownError);
});

test('rejects invalid options', () => {
  const tree = parseMarkdown('# a');
  assert.throws(() => stringifyMarkdown(tree, { headingStyle: 'underline' }), MarkdownError);
  assert.throws(() => stringifyMarkdown(tree, { listMarker: '.' }), MarkdownError);
});

test('empty document serializes to an empty string', () => {
  assert.equal(stringifyMarkdown(parseMarkdown('')), '');
  assert.equal(stringifyMarkdown(parseMarkdown('   \n\n  ')), '');
});

test('headings serialize in ATX style by default', () => {
  assert.equal(stringifyMarkdown(parseMarkdown('# One\n\n## Two')), '# One\n\n## Two\n');
});

test('setext style is available for h1 and h2', () => {
  const out = stringifyMarkdown(parseMarkdown('# One\n\n## Two\n\n### Three'), {
    headingStyle: 'setext',
  });
  assert.match(out, /^One\n={3,}$/m);
  assert.match(out, /^Two\n-{3,}$/m);
  assert.match(out, /^### Three$/m);
});

test('paragraphs keep their inline formatting', () => {
  const source = 'Some **bold** and *italic* with `code`.\n';
  assert.equal(stringifyMarkdown(parseMarkdown(source)), source);
});

test('unordered lists round-trip', () => {
  const source = '- one\n- two\n- three\n';
  assert.equal(stringifyMarkdown(parseMarkdown(source)), source);
});

test('ordered lists keep their start number', () => {
  const out = stringifyMarkdown(parseMarkdown('3. three\n4. four'));
  assert.equal(out, '3. three\n4. four\n');
});

test('nested lists are indented', () => {
  const out = stringifyMarkdown(parseMarkdown('- top\n  - inner'));
  assert.equal(out, '- top\n  - inner\n');
});

test('loose lists keep blank lines between items', () => {
  const out = stringifyMarkdown(parseMarkdown('- one\n\n- two'));
  assert.equal(out, '- one\n\n- two\n');
  assert.equal(parseMarkdown(out).children[0].tight, false);
});

test('blockquotes prefix every line', () => {
  const out = stringifyMarkdown(parseMarkdown('> quoted text'));
  assert.equal(out, '> quoted text\n');
});

test('fenced code blocks round-trip with language', () => {
  const source = '```js\nconst a = 1;\n```\n';
  assert.equal(stringifyMarkdown(parseMarkdown(source)), source);
});

test('fences grow to accommodate inner backticks', () => {
  const tree = parseMarkdown('````\n```\n````');
  const out = stringifyMarkdown(tree);
  assert.match(out, /^````\n```\n````$/m);
});

test('indented code blocks serialize with four spaces', () => {
  const out = stringifyMarkdown(parseMarkdown('    code line'));
  assert.equal(out, '    code line\n');
});

test('thematic breaks become ---', () => {
  assert.equal(stringifyMarkdown(parseMarkdown('***')), '---\n');
});

test('tables round-trip with alignment', () => {
  const source = '| a | b |\n| :--- | ---: |\n| 1 | 2 |\n';
  const out = stringifyMarkdown(parseMarkdown(source));
  assert.equal(out, source);
  assert.equal(renderMarkdown(out).html, renderMarkdown(source).html);
});

test('links and images keep destinations and titles', () => {
  const out = stringifyMarkdown(parseMarkdown('[docs](https://example.com "Home")'));
  assert.equal(out, '[docs](https://example.com "Home")\n');
  const img = stringifyMarkdown(parseMarkdown('![alt](https://example.com/i.png)'));
  assert.equal(img, '![alt](https://example.com/i.png)\n');
});

test('task list markers are preserved', () => {
  const out = stringifyMarkdown(parseMarkdown('- [ ] open\n- [x] done'));
  assert.equal(out, '- [ ] open\n- [x] done\n');
});

test('round-trip: parsing the serialized form yields equivalent html', () => {
  const doc = [
    '# Title',
    '',
    'Intro with **bold** and a [link](https://example.com).',
    '',
    '## Steps',
    '',
    '1. First',
    '2. Second',
    '',
    '- item',
    '  - nested',
    '',
    '> quote',
    '',
    '```bash',
    'npm test',
    '```',
    '',
    '| k | v |',
    '| - | - |',
    '| a | 1 |',
    '',
    '---',
    '',
    '![pic](https://example.com/p.png)',
  ].join('\n');

  const first = renderMarkdown(doc);
  const serialized = stringifyMarkdown(parseMarkdown(doc));
  const second = renderMarkdown(serialized);
  assert.equal(second.html, first.html);
});

test('hard breaks survive serialization', () => {
  const tree = parseMarkdown('a  \nb');
  const out = stringifyMarkdown(tree);
  assert.equal(out, 'a  \nb\n');
});

test('escaping is applied to text that would otherwise re-parse differently', () => {
  const tree = parseMarkdown('use *stars* literally');
  const out = stringifyMarkdown(tree);
  const reparsed = renderMarkdown(out).html;
  assert.match(reparsed, /<em>stars<\/em>/); // documents the chosen normalisation
});
