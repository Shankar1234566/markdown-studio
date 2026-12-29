import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

test('groups consecutive lines into one paragraph', () => {
  const ast = parseMarkdown('line one\nline two\nline three');
  assert.equal(ast.children.length, 1);
  assert.equal(ast.children[0].type, 'paragraph');
  assert.equal(ast.children[0].children.filter((c) => c.type === 'text').length > 0, true);
});

test('a blank line starts a new paragraph', () => {
  const ast = parseMarkdown('first\n\nsecond');
  assert.equal(ast.children.length, 2);
  assert.deepEqual(ast.children.map((c) => c.type), ['paragraph', 'paragraph']);
});

test('soft breaks render as a newline by default', () => {
  const html = renderMarkdown('a\nb').html;
  assert.equal(html, '<p>a\nb</p>');
});

test('soft breaks render as br when breaks is enabled', () => {
  const html = renderMarkdown('a\nb', { breaks: true }).html;
  assert.equal(html, '<p>a<br />\nb</p>');
});

test('two trailing spaces produce a hard break', () => {
  const html = renderMarkdown('a  \nb').html;
  assert.equal(html, '<p>a<br />\nb</p>');
});

test('a backslash at end of line produces a hard break', () => {
  const html = renderMarkdown('a\\\nb').html;
  assert.equal(html, '<p>a<br />\nb</p>');
});

test('a single trailing space is insignificant', () => {
  const html = renderMarkdown('a \nb').html;
  assert.equal(html, '<p>a\nb</p>');
});

test('paragraph text is trimmed', () => {
  const html = renderMarkdown('   spaced   ').html;
  assert.equal(html, '<p>spaced</p>');
});

test('paragraphs survive windows line endings', () => {
  const ast = parseMarkdown('one\r\ntwo\r\n\r\nthree');
  assert.equal(ast.children.length, 2);
  assert.equal(ast.children[0].children[0].value, 'one');
});

test('multiple blank lines collapse', () => {
  const ast = parseMarkdown('a\n\n\n\n\nb');
  assert.equal(ast.children.length, 2);
});

test('a paragraph cannot be interrupted by a blank-only marker line', () => {
  const ast = parseMarkdown('text\n   \nmore');
  assert.equal(ast.children.length, 2);
});
