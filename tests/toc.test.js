import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, generateToc } from '../src/index.js';

const DOC = '# Guide\n\n## Install\n\n### Windows\n\n### Linux\n\n## Usage';

test('toc entries mirror the headings in document order', () => {
  const { headings } = renderMarkdown(DOC);
  assert.deepEqual(
    headings.map((h) => `${h.level}:${h.slug}`),
    ['1:guide', '2:install', '3:windows', '3:linux', '2:usage'],
  );
});

test('toc anchors match heading ids', () => {
  const { html, toc } = renderMarkdown(DOC);
  const ids = [...html.matchAll(/<h[1-6] id="([^"]+)"/g)].map((m) => m[1]);
  const hrefs = [...toc.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length > 0);
  assert.deepEqual(hrefs.sort(), [...ids].sort());
});

test('toc nests children under their parent headings', () => {
  const { toc } = renderMarkdown(DOC);
  assert.match(toc, /<nav class="markdown-toc">/);
  assert.match(toc, /<li><a href="#guide">Guide<\/a>\n<ul>/);
  assert.match(toc, /<li><a href="#install">Install<\/a>\n<ul>/);
  assert.doesNotMatch(toc, /<li><a href="#windows">Windows<\/a>\n<ul>/);
});

test('toc respects the level window', () => {
  const { toc } = renderMarkdown(DOC, { toc: { minLevel: 2, maxLevel: 2 } });
  assert.match(toc, /#install/);
  assert.doesNotMatch(toc, /#guide/);
  assert.doesNotMatch(toc, /#windows/);
});

test('toc can be disabled', () => {
  const { toc } = renderMarkdown(DOC, { toc: { enabled: false } });
  assert.equal(toc, '');
});

test('toc wrapper can be a div or removed entirely', () => {
  assert.match(renderMarkdown(DOC, { toc: { wrapper: 'div' } }).toc, /^<div class=/);
  assert.ok(renderMarkdown(DOC, { toc: { wrapper: 'none' } }).toc.startsWith('<ul>'));
});

test('toc can be rendered as an ordered list', () => {
  assert.match(renderMarkdown(DOC, { toc: { ordered: true } }).toc, /<ol>/);
});

test('toc class is configurable', () => {
  assert.match(renderMarkdown(DOC, { toc: { class: 'side' } }).toc, /class="side"/);
});

test('documents without headings produce an empty toc', () => {
  const { toc, headings } = renderMarkdown('just text');
  assert.equal(toc, '');
  assert.deepEqual(headings, []);
});

test('generateToc works independently of rendering', () => {
  const { items, html } = generateToc('# One\n\n## Two');
  // Items are the roots of a nested tree (children hold deeper headings).
  assert.equal(items.length, 1);
  assert.equal(items[0].slug, 'one');
  assert.equal(items[0].children.length, 1);
  assert.equal(items[0].children[0].slug, 'two');
  assert.equal(items[0].children[0].level, 2);
  assert.match(html, /href="#two"/);
});

test('duplicate headings get distinct toc entries', () => {
  const { toc, headings } = renderMarkdown('# A\n\n# A');
  assert.deepEqual(headings.map((h) => h.slug), ['a', 'a-2']);
  assert.equal((toc.match(/href="#a-?2?"/g) || []).length, 2);
});

test('headings inside quotes and lists are included', () => {
  const { headings } = renderMarkdown('> # Quoted\n\n- # Listed');
  assert.equal(headings.length, 2);
});

test('toc text keeps inline markup stripped to plain text', () => {
  const { toc } = renderMarkdown('# Use `code` and **bold**');
  assert.match(toc, />Use code and bold</);
});

test('toc escapes markup in heading text', () => {
  const { toc } = renderMarkdown('# <script>x</script>');
  assert.doesNotMatch(toc, /<script>/);
  assert.match(toc, /&lt;script&gt;/);
});
