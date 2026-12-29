import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

test('parses ATX headings from h1 to h6', () => {
  const ast = parseMarkdown('# a\n## b\n### c\n#### d\n##### e\n###### f');
  assert.equal(ast.children.length, 6);
  assert.deepEqual(ast.children.map((h) => h.level), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(ast.children.map((h) => h.children[0].value), ['a', 'b', 'c', 'd', 'e', 'f']);
});

test('seven hashes are not a heading', () => {
  const ast = parseMarkdown('####### not a heading');
  assert.equal(ast.children[0].type, 'paragraph');
});

test('a hash without a space is not a heading', () => {
  const ast = parseMarkdown('#not a heading');
  assert.equal(ast.children[0].type, 'paragraph');
});

test('a bare hash renders an empty heading', () => {
  const ast = parseMarkdown('#');
  assert.equal(ast.children[0].type, 'heading');
  assert.deepEqual(ast.children[0].children, []);
});

test('strips the optional closing sequence', () => {
  const ast = parseMarkdown('## Title ##');
  assert.equal(ast.children[0].children[0].value, 'Title');
});

test('allows up to three leading spaces before a heading', () => {
  const ast = parseMarkdown('   ## Indented');
  assert.equal(ast.children[0].type, 'heading');
  assert.equal(ast.children[0].level, 2);
});

test('four spaces make an indented code block instead', () => {
  const ast = parseMarkdown('    ## Not a heading');
  assert.equal(ast.children[0].type, 'codeBlock');
});

test('parses setext headings', () => {
  const ast = parseMarkdown('Title\n=====\n\nSubtitle\n---');
  assert.equal(ast.children[0].type, 'heading');
  assert.equal(ast.children[0].level, 1);
  assert.equal(ast.children[1].type, 'heading');
  assert.equal(ast.children[1].level, 2);
});

test('assigns unique ids to duplicate headings', () => {
  const { headings } = renderMarkdown('# Setup\n\n## Setup\n\n### Setup');
  assert.deepEqual(headings.map((h) => h.slug), ['setup', 'setup-2', 'setup-3']);
});

test('renders heading ids only when enabled', () => {
  const html = renderMarkdown('# Title', { headingIds: false }).html;
  assert.equal(html, '<h1>Title</h1>');
});

test('supports a heading id prefix', () => {
  const html = renderMarkdown('# Title', { headingIdPrefix: 'doc_' }).html;
  assert.match(html, /<h1 id="doc_title">/);
});

test('heading levels inside blockquotes are still headings', () => {
  const ast = parseMarkdown('> # Quoted');
  assert.equal(ast.children[0].type, 'blockquote');
  assert.equal(ast.children[0].children[0].type, 'heading');
});

test('heading text keeps inline formatting', () => {
  const html = renderMarkdown('# Use `code` here').html;
  assert.equal(html, '<h1 id="use-code-here">Use <code>code</code> here</h1>');
});
