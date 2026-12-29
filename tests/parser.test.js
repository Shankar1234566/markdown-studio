import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

// Regression: the two tests that shipped with the original repository, kept
// green against the refactored public API.
test('parses headings and toc', () => {
  const res = parseMarkdown('# Hello World\n## Details');
  assert.equal(res.children.length, 2);
  assert.equal(res.children[0].type, 'heading');
  assert.equal(res.children[0].level, 1);
  assert.equal(res.children[1].level, 2);
});

test('escapes html', () => {
  const res = renderMarkdown('<script>alert(1)</script>');
  assert.doesNotMatch(res.html, /<script>/);
  assert.match(res.html, /&lt;script&gt;/);
});

test('reports absolute line numbers for blocks', () => {
  const ast = parseMarkdown('# One\n\ntext\n\n- a\n- b');
  const [h, p, list] = ast.children;
  assert.equal(h.line, 1);
  assert.equal(p.line, 3);
  assert.equal(list.line, 5);
});

test('normalises CRLF line endings', () => {
  const ast = parseMarkdown('# Title\r\n\r\nbody');
  assert.equal(ast.children.length, 2);
  assert.equal(ast.children[1].type, 'paragraph');
});

test('parses an empty document to an empty tree', () => {
  const ast = parseMarkdown('');
  assert.equal(ast.type, 'document');
  assert.deepEqual(ast.children, []);
});

test('keeps blank documents and whitespace-only input separate', () => {
  assert.equal(parseMarkdown('   \n\n  \n').children.length, 0);
});
