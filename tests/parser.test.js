import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown } from '../src/parser.js';

test('parses headings and toc', () => {
  const res = parseMarkdown('# Hello World\n## Details');
  assert.equal(res.toc.length, 2);
  assert.equal(res.toc[0].slug, 'hello-world');
});
test('escapes html', () => {
  const res = parseMarkdown('<script>alert(1)</script>');
  assert.doesNotMatch(res.html, /<script>/);
});
