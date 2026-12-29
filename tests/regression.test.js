import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, parseMarkdown } from '../src/index.js';

// Regression suite: cases that previously produced wrong output, plus
// combinations that exercise several subsystems at once.

test('regression: fenced code inside a list item', () => {
  const html = renderMarkdown('- run it:\n\n  ```js\n  a();\n  ```').html;
  assert.match(html, /<ul>[\s\S]*<pre><code class="language-js">[\s\S]*<\/code><\/pre>[\s\S]*<\/ul>/);
});

test('regression: heading directly after a list', () => {
  const ast = parseMarkdown('- item\n# Heading');
  assert.deepEqual(ast.children.map((c) => c.type), ['list', 'heading']);
});

test('regression: setext heading does not swallow a list', () => {
  const ast = parseMarkdown('Title\n---\n- a\n- b');
  assert.deepEqual(ast.children.map((c) => c.type), ['heading', 'list']);
});

test('regression: table inside a blockquote', () => {
  const html = renderMarkdown('> | a | b |\n> | - | - |\n> | 1 | 2 |').html;
  assert.match(html, /<blockquote>[\s\S]*<table>/);
});

test('regression: reference definition directly above its use', () => {
  const html = renderMarkdown('[a]: https://example.com\n\n[a]').html;
  assert.match(html, /<a href="https:\/\/example\.com">a<\/a>/);
});

test('regression: emphasis spanning code spans is not applied', () => {
  const html = renderMarkdown('*a `b` c*').html;
  assert.equal(html, '<p><em>a <code>b</code> c</em></p>');
});

test('regression: html comment is escaped by default', () => {
  const { html } = renderMarkdown('<!-- hidden -->');
  assert.doesNotMatch(html, /<!--/);
  assert.match(html, /&lt;!-- hidden --&gt;/);
});

test('regression: multiple code blocks in one document', () => {
  const doc = '```a\n1\n```\n\ntext\n\n```b\n2\n```';
  const ast = parseMarkdown(doc);
  assert.deepEqual(ast.children.map((c) => c.type), ['codeBlock', 'paragraph', 'codeBlock']);
});

test('regression: ordered list restarting mid document', () => {
  // A blank line between two ordered items of the same marker style keeps
  // them in one (now loose) list, per CommonMark.
  const ast = parseMarkdown('1. one\n\n1. fresh\n2. two');
  assert.equal(ast.children.length, 1);
  assert.equal(ast.children[0].ordered, true);
  assert.equal(ast.children[0].tight, false);
  assert.equal(ast.children[0].items.length, 3);
  const html = renderMarkdown('1. one\n\n1. fresh\n2. two').html;
  assert.equal((html.match(/<ol/g) || []).length, 1);
});

test('regression: consecutive blockquotes are separate', () => {
  const ast = parseMarkdown('> a\n\n> b');
  assert.equal(ast.children.length, 2);
});

test('regression: trailing newline does not create an empty block', () => {
  assert.equal(parseMarkdown('# a\n').children.length, 1);
});

test('regression: only blank lines after content', () => {
  assert.equal(parseMarkdown('text\n\n\n\n').children.length, 1);
});

test('regression: unicode content round trips through escaping', () => {
  const { html } = renderMarkdown('# 日本語テスト\n\nemoji 🎉 and ñ');
  assert.match(html, /日本語テスト/);
  assert.match(html, /🎉/);
  assert.match(html, /ñ/);
});

test('regression: emoji-only heading gets a fallback slug', () => {
  const { headings } = renderMarkdown('# 🎉🎉');
  assert.ok(headings[0].slug.length > 0);
});

test('regression: mixed inline constructs in one paragraph', () => {
  const { html } = renderMarkdown('**bold** *em* ~~del~~ `code` [link](https://example.com) <https://x.example>');
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>em<\/em>/);
  assert.match(html, /<del>del<\/del>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com">link<\/a>/);
  assert.match(html, /<a href="https:\/\/x\.example">https:\/\/x\.example<\/a>/);
});

test('regression: blockquote containing a nested list and code', () => {
  const doc = '> 1. first\n>\n> ```\n> code\n> ```';
  const { html } = renderMarkdown(doc);
  assert.match(html, /<ol>/);
  assert.match(html, /<pre><code>code<\/code><\/pre>/);
});

test('regression: heading ids survive inline formatting', () => {
  const { headings } = renderMarkdown('## Use **care** here');
  assert.equal(headings[0].slug, 'use-care-here');
});

test('regression: paragraph starting with a bracket is literal', () => {
  assert.equal(renderMarkdown('[not a link').html, '<p>[not a link</p>');
});

test('regression: image inside a link is allowed', () => {
  const html = renderMarkdown('[![alt](https://example.com/i.png)](https://example.com/page)').html;
  assert.match(html, /<a href="https:\/\/example\.com\/page"><img src="https:\/\/example\.com\/i\.png" alt="alt" \/><\/a>/);
});

test('regression: long documents keep line numbers accurate', () => {
  const filler = Array.from({ length: 30 }, (_, i) => `filler ${i}`).join('\n');
  const doc = `${filler}\n\n# Target\n\ntail`;
  const ast = parseMarkdown(doc);
  const heading = ast.children.find((c) => c.type === 'heading');
  assert.equal(heading.line, 32);
});
