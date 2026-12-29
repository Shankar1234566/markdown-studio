import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight, SUPPORTED_LANGUAGES } from '../src/highlight.js';

test('highlights javascript keywords, strings and numbers', () => {
  const html = highlight('const answer = 42;', 'javascript');
  assert.match(html, /tok-keyword">const</);
  assert.match(html, /tok-number">42</);
  assert.match(html, /tok-operator">=/);
});

test('highlights javascript comments', () => {
  const html = highlight('// note\n/* block */', 'js');
  assert.match(html, /tok-comment">\/\/ note</);
  assert.match(html, /tok-comment">\/\* block \*\//);
});

test('highlights python constructs', () => {
  const html = highlight('def f(x):\n    return x + 1  # ok', 'python');
  assert.match(html, /tok-keyword">def</);
  assert.match(html, /tok-keyword">return</);
  assert.match(html, /tok-comment"># ok</);
  assert.match(html, /tok-number">1</);
});

test('highlights python strings including triple quotes', () => {
  const html = highlight('s = """multi\nline"""', 'py');
  assert.match(html, /tok-string">"""multi\nline"""/);
});

test('highlights json keys and literals', () => {
  const html = highlight('{"a": true, "b": null, "c": 1.5}', 'json');
  assert.match(html, /tok-key">"a"/);
  assert.match(html, /tok-literal">true</);
  assert.match(html, /tok-number">1\.5</);
});

test('highlights shell keywords and variables', () => {
  const html = highlight('if [ -f "$HOME/x" ]; then echo ${HOME}; fi', 'bash');
  assert.match(html, /tok-keyword">if</);
  assert.match(html, /tok-keyword">then</);
  assert.match(html, /tok-string">"\$HOME\/x"/);
  assert.match(html, /tok-variable">\$\{HOME\}/);
});

test('highlights css properties and at-rules', () => {
  const html = highlight('@media (max-width: 100px) { body { color: red; } }', 'css');
  assert.match(html, /tok-keyword">@media/);
  assert.match(html, /tok-attribute">color/);
});

test('highlights markup tags and attributes', () => {
  const html = highlight('<div class="x">hi</div>', 'html');
  assert.match(html, /tok-tag">&lt;div/);
  assert.match(html, /tok-attribute">class/);
});

test('aliases resolve to the same rules', () => {
  const a = highlight('const x = 1;', 'js');
  const b = highlight('const x = 1;', 'typescript');
  assert.equal(a, b);
});

test('unknown languages fall back to escaped plain text', () => {
  assert.equal(highlight('<b>&</b>', 'brainfuck'), '&lt;b&gt;&amp;&lt;/b&gt;');
  assert.equal(highlight('<b>', undefined), '&lt;b&gt;');
  assert.equal(highlight('<b>', ''), '&lt;b&gt;');
});

test('highlighted output escapes code before wrapping it', () => {
  const html = highlight('<script>x</script>', 'html');
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script/);
});

test('highlight never drops or reorders content', () => {
  const source = 'let a = "x"; // c\nreturn 1;';
  const html = highlight(source, 'javascript');
  const text = html
    .replace(/<span class="tok tok-[a-z]+">/g, '')
    .replace(/<\/span>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  assert.equal(text, source);
});

test('highlight handles empty input', () => {
  assert.equal(highlight('', 'js'), '');
  assert.equal(highlight(null, 'js'), '');
});

test('SUPPORTED_LANGUAGES lists the built-in families', () => {
  assert.ok(SUPPORTED_LANGUAGES.includes('javascript'));
  assert.ok(SUPPORTED_LANGUAGES.includes('python'));
  assert.ok(SUPPORTED_LANGUAGES.includes('json'));
  assert.ok(SUPPORTED_LANGUAGES.includes('bash'));
  assert.ok(Object.isFrozen(SUPPORTED_LANGUAGES));
});

test('a long document highlights without pathological slowdown', () => {
  const source = Array.from({ length: 500 }, (_, i) => `const v${i} = ${i}; // item`).join('\n');
  const started = Date.now();
  const html = highlight(source, 'javascript');
  const elapsed = Date.now() - started;
  assert.ok(html.includes('tok-keyword'));
  assert.ok(elapsed < 2000, `took ${elapsed}ms`);
});
