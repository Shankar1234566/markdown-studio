import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

test('parses a fenced code block with a language', () => {
  const ast = parseMarkdown('```js\nconst a = 1;\n```');
  const block = ast.children[0];
  assert.equal(block.type, 'codeBlock');
  assert.equal(block.language, 'js');
  assert.equal(block.fenced, true);
  assert.equal(block.value, 'const a = 1;');
});

test('renders the language class', () => {
  const html = renderMarkdown('```python\nx = 1\n```').html;
  assert.match(html, /<pre><code class="language-python">/);
});

test('renders no class when the fence has no info string', () => {
  const html = renderMarkdown('```\nplain\n```').html;
  assert.equal(html, '<pre><code>plain</code></pre>');
});

test('supports tilde fences', () => {
  const block = parseMarkdown('~~~\ncontent\n~~~').children[0];
  assert.equal(block.type, 'codeBlock');
  assert.equal(block.value, 'content');
});

test('code content is escaped', () => {
  const html = renderMarkdown('```\n<b>&"\'</b>\n```').html;
  assert.match(html, /&lt;b&gt;&amp;"'&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>/);
});

test('markdown syntax inside a code block is not interpreted', () => {
  const block = parseMarkdown('```\n# not a heading\n- not a list\n```').children[0];
  assert.equal(block.type, 'codeBlock');
  assert.equal(block.value, '# not a heading\n- not a list');
});

test('an unclosed fence swallows the rest of the document', () => {
  const block = parseMarkdown('```\nnever closed').children[0];
  assert.equal(block.type, 'codeBlock');
  assert.equal(block.value, 'never closed');
});

test('a longer closing fence is required for a longer opener', () => {
  const block = parseMarkdown('````\n```\n````').children[0];
  assert.equal(block.value, '```');
});

test('info strings with extra metadata keep only the language', () => {
  const block = parseMarkdown('```js title=example.js\ncode\n```').children[0];
  assert.equal(block.language, 'js');
  assert.equal(block.meta, 'title=example.js');
});

test('indented code blocks are parsed', () => {
  const block = parseMarkdown('    line one\n    line two').children[0];
  assert.equal(block.type, 'codeBlock');
  assert.equal(block.fenced, false);
  assert.equal(block.value, 'line one\nline two');
});

test('indented code blocks keep inner blank lines', () => {
  const block = parseMarkdown('    a\n\n    b').children[0];
  assert.equal(block.value, 'a\n\nb');
});

test('code blocks are not highlighted when disabled', () => {
  const html = renderMarkdown('```js\nconst a = 1;\n```', { code: { highlight: false } }).html;
  assert.equal(html, '<pre><code class="language-js">const a = 1;</code></pre>');
});

test('unknown languages are rendered without highlighting', () => {
  const html = renderMarkdown('```brainfuck\n+++[->+<]\n```').html;
  assert.doesNotMatch(html, /tok-/);
  assert.match(html, /\+\+\+\[-&gt;\+&lt;\]/);
});

test('the language prefix is configurable', () => {
  const html = renderMarkdown('```js\ncode\n```', { code: { languagePrefix: 'lang-' } }).html;
  assert.match(html, /class="lang-js"/);
});

test('unsafe language identifiers cannot inject attributes', () => {
  const html = renderMarkdown('```js" onmouseover="alert(1)\ncode\n```').html;
  assert.doesNotMatch(html, /onmouseover/);
  assert.match(html, /class="language-js"/);
});
