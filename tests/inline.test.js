import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, parseMarkdown } from '../src/index.js';

test('bold with asterisks', () => {
  assert.equal(renderMarkdown('**bold**').html, '<p><strong>bold</strong></p>');
  assert.equal(renderMarkdown('__bold__').html, '<p><strong>bold</strong></p>');
});

test('italic with asterisks', () => {
  assert.equal(renderMarkdown('*italic*').html, '<p><em>italic</em></p>');
  assert.equal(renderMarkdown('_italic_').html, '<p><em>italic</em></p>');
});

test('bold and italic combined', () => {
  assert.equal(renderMarkdown('***both***').html, '<p><em><strong>both</strong></em></p>');
  assert.equal(renderMarkdown('**bold *and* italic**').html, '<p><strong>bold <em>and</em> italic</strong></p>');
});

test('strikethrough requires double tildes', () => {
  assert.equal(renderMarkdown('~~gone~~').html, '<p><del>gone</del></p>');
  assert.equal(renderMarkdown('~single~').html, '<p>~single~</p>');
});

test('strikethrough can be disabled', () => {
  assert.equal(renderMarkdown('~~gone~~', { gfm: { strikethrough: false } }).html, '<p>~~gone~~</p>');
});

test('unmatched delimiters stay literal', () => {
  assert.equal(renderMarkdown('**unclosed').html, '<p>**unclosed</p>');
  assert.equal(renderMarkdown('a * b * c').html, '<p>a * b * c</p>');
});

test('intraword underscores do not emphasise', () => {
  assert.equal(renderMarkdown('foo_bar_baz').html, '<p>foo_bar_baz</p>');
});

test('intraword asterisks may emphasise', () => {
  const html = renderMarkdown('foo*bar*baz').html;
  assert.match(html, /foo<em>bar<\/em>baz/);
});

test('emphasis around punctuation', () => {
  assert.equal(renderMarkdown('(*x*)').html, '<p>(<em>x</em>)</p>');
});

test('inline code wins over emphasis markers', () => {
  const html = renderMarkdown('`a * b * c`').html;
  assert.equal(html, '<p><code>a * b * c</code></p>');
});

test('code spans strip one surrounding space when both sides have one', () => {
  const ast = parseMarkdown('` x `');
  assert.equal(ast.children[0].children[0].value, 'x');
});

test('code spans keep a single leading space', () => {
  const ast = parseMarkdown('` x`');
  assert.equal(ast.children[0].children[0].value, ' x');
});

test('code spans may contain backticks of a shorter run', () => {
  const ast = parseMarkdown('`` a ` b ``');
  assert.equal(ast.children[0].children[0].value, 'a ` b');
});

test('backslash escapes punctuation', () => {
  assert.equal(renderMarkdown('\\*not emphasis\\*').html, '<p>*not emphasis*</p>');
  assert.equal(renderMarkdown('a \\# b').html, '<p>a # b</p>');
});

test('backslash before a non-punctuation is literal', () => {
  assert.equal(renderMarkdown('\\a').html, '<p>\\a</p>');
});

test('nested emphasis inside links', () => {
  const html = renderMarkdown('[**bold link**](https://example.com)').html;
  assert.equal(html, '<p><a href="https://example.com"><strong>bold link</strong></a></p>');
});

test('links cannot nest', () => {
  const html = renderMarkdown('[a [b](https://x.example) c](https://y.example)').html;
  // The inner link wins; the outer brackets stay literal text.
  assert.match(html, /\[a <a href="https:\/\/x\.example">b<\/a> c\]/);
});

test('emphasis spanning a soft break', () => {
  const html = renderMarkdown('*a\nb*').html;
  assert.equal(html, '<p><em>a\nb</em></p>');
});

test('multiple emphasis runs in one paragraph', () => {
  const html = renderMarkdown('**a** and *b* and `c`').html;
  assert.equal(html, '<p><strong>a</strong> and <em>b</em> and <code>c</code></p>');
});

test('adjacent runs are parsed independently', () => {
  const html = renderMarkdown('*a***b*').html;
  assert.match(html, /<em>a<\/em>/);
  assert.match(html, /<em>b<\/em>/);
});
