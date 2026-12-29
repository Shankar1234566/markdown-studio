import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

test('parses an unordered list', () => {
  const ast = parseMarkdown('- one\n- two\n- three');
  const list = ast.children[0];
  assert.equal(list.type, 'list');
  assert.equal(list.ordered, false);
  assert.equal(list.items.length, 3);
  assert.equal(list.tight, true);
});

test('parses an ordered list and preserves the start number', () => {
  const ast = parseMarkdown('3. three\n4. four');
  const list = ast.children[0];
  assert.equal(list.ordered, true);
  assert.equal(list.start, 3);
  const html = renderMarkdown('3. three\n4. four').html;
  assert.match(html, /<ol start="3">/);
});

test('ordered lists starting at one omit the start attribute', () => {
  const html = renderMarkdown('1. one\n2. two').html;
  assert.ok(html.startsWith('<ol>'));
});

test('renders unordered and ordered markers correctly', () => {
  assert.match(renderMarkdown('- a').html, /<ul>/);
  assert.match(renderMarkdown('1. a').html, /<ol>/);
});

test('supports + and * markers', () => {
  assert.equal(parseMarkdown('+ a\n+ b').children[0].items.length, 2);
  assert.equal(parseMarkdown('* a\n* b').children[0].items.length, 2);
});

test('nested lists render inside their parent item', () => {
  const html = renderMarkdown('- top\n  - inner').html;
  assert.match(html, /<li>top\n<ul>\s*<li>inner<\/li>\s*<\/ul>\s*<\/li>/);
});

test('deeply nested lists are preserved', () => {
  const html = renderMarkdown('- a\n  - b\n    - c\n      - d').html;
  assert.equal((html.match(/<ul>/g) || []).length, 4);
  assert.equal((html.match(/<\/ul>/g) || []).length, 4);
});

test('an item may contain several blocks', () => {
  const html = renderMarkdown('- first paragraph\n\n  second paragraph').html;
  assert.match(html, /<li><p>first paragraph<\/p>\n<p>second paragraph<\/p><\/li>/);
});

test('a list interrupted by a paragraph starts a new block', () => {
  const ast = parseMarkdown('- one\n- two\n\nA paragraph');
  assert.equal(ast.children.length, 2);
  assert.equal(ast.children[1].type, 'paragraph');
});

test('a blank line between items makes the list loose', () => {
  const ast = parseMarkdown('- one\n\n- two');
  const list = ast.children[0];
  assert.equal(list.tight, false);
  assert.match(renderMarkdown('- one\n\n- two').html, /<li><p>one<\/p>/);
});

test('lazy continuation attaches to the previous item', () => {
  const html = renderMarkdown('- one\ncontinued').html;
  assert.match(html, /<li>one\ncontinued<\/li>/);
});

test('different list types do not merge', () => {
  const ast = parseMarkdown('- a\n\n1. b');
  assert.equal(ast.children.length, 2);
  assert.equal(ast.children[0].ordered, false);
  assert.equal(ast.children[1].ordered, true);
});

test('a thematic break is not a list', () => {
  const ast = parseMarkdown('---');
  assert.equal(ast.children[0].type, 'thematicBreak');
});

test('empty items are supported', () => {
  const ast = parseMarkdown('- \n- b');
  assert.equal(ast.children[0].items.length, 2);
});

test('markers with no spacing end the list', () => {
  const ast = parseMarkdown('-no space here');
  assert.equal(ast.children[0].type, 'paragraph');
});

test('lists nested inside blockquotes', () => {
  const html = renderMarkdown('> - quoted item').html;
  assert.match(html, /<blockquote>[\s\S]*<ul>/);
});
