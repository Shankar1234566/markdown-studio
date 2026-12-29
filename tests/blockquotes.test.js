import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

test('parses a simple blockquote', () => {
  const ast = parseMarkdown('> quoted text');
  assert.equal(ast.children[0].type, 'blockquote');
  assert.equal(ast.children[0].children[0].type, 'paragraph');
});

test('multiple quoted lines form one paragraph', () => {
  const ast = parseMarkdown('> one\n> two');
  assert.equal(ast.children[0].children.length, 1);
  const html = renderMarkdown('> one\n> two').html;
  assert.match(html, /<p>one\ntwo<\/p>/);
});

test('blank lines inside a quote split its blocks', () => {
  const ast = parseMarkdown('> one\n>\n> two');
  assert.equal(ast.children[0].children.length, 2);
});

test('lazy continuation joins unmarked lines', () => {
  const ast = parseMarkdown('> quoted\ncontinued here');
  assert.equal(ast.children[0].children.length, 1);
});

test('nested blockquotes', () => {
  const ast = parseMarkdown('> level one\n> > level two');
  const outer = ast.children[0];
  assert.equal(outer.type, 'blockquote');
  assert.equal(outer.children[0].type, 'paragraph');
  const inner = outer.children[1];
  assert.equal(inner.type, 'blockquote');
  assert.equal(inner.children[0].type, 'paragraph');
});

test('a quote may contain lists and code', () => {
  const ast = parseMarkdown('> - item\n>\n> ```\n> code\n> ```');
  const blocks = ast.children[0].children;
  assert.deepEqual(blocks.map((b) => b.type), ['list', 'codeBlock']);
});

test('a quote ends at a non-lazy block', () => {
  const ast = parseMarkdown('> quote\n# heading');
  assert.deepEqual(ast.children.map((c) => c.type), ['blockquote', 'heading']);
});

test('empty quotes render an empty blockquote', () => {
  const html = renderMarkdown('>').html;
  assert.equal(html, '<blockquote></blockquote>');
});

test('quotes escape their content', () => {
  const html = renderMarkdown('> <script>x</script>').html;
  assert.doesNotMatch(html, /<script>/);
});

test('thematic breaks are recognised', () => {
  for (const rule of ['---', '***', '___', '- - -', '* * *']) {
    const ast = parseMarkdown(rule);
    assert.equal(ast.children[0].type, 'thematicBreak', `failed for ${rule}`);
  }
});

test('a rule does not swallow following content', () => {
  const ast = parseMarkdown('***\ntext');
  assert.deepEqual(ast.children.map((c) => c.type), ['thematicBreak', 'paragraph']);
});

test('fewer than three dashes is not a rule', () => {
  const ast = parseMarkdown('--');
  assert.equal(ast.children[0].type, 'paragraph');
});

test('setext h2 underline is not confused with a rule after text', () => {
  const ast = parseMarkdown('title\n---');
  assert.equal(ast.children[0].type, 'heading');
  assert.equal(ast.children[0].level, 2);
});
