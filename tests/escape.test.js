import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  escapeAttribute,
  escapeCode,
  isSafeUrl,
  sanitizeUrl,
  normalizeLanguage,
  DEFAULT_SAFE_SCHEMES,
} from '../src/sanitize/escape.js';

test('escapeHtml escapes markup metacharacters', () => {
  assert.equal(escapeHtml('<b>&"\'`</b>'), '&lt;b&gt;&amp;&quot;&#39;&#96;&lt;/b&gt;');
});

test('escapeHtml is idempotent for already escaped text', () => {
  const once = escapeHtml('<x>');
  assert.equal(escapeHtml(once), '&amp;lt;x&amp;gt;');
});

test('escapeHtml rejects non-string input', () => {
  assert.throws(() => escapeHtml(null), TypeError);
  assert.throws(() => escapeHtml(42), TypeError);
  assert.throws(() => escapeHtml(undefined), TypeError);
});

test('escapeAttribute matches escapeHtml output', () => {
  assert.equal(escapeAttribute('a"b'), 'a&quot;b');
});

test('escapeCode leaves quotes alone but escapes angle brackets', () => {
  assert.equal(escapeCode('if (a < b && c > d) "x"'), 'if (a &lt; b &amp;&amp; c &gt; d) "x"');
  assert.throws(() => escapeCode(7), TypeError);
});

test('isSafeUrl accepts http, https, mailto and relative targets', () => {
  assert.equal(isSafeUrl('https://example.com/a?b=1#c'), true);
  assert.equal(isSafeUrl('http://example.com'), true);
  assert.equal(isSafeUrl('mailto:a@example.com'), true);
  assert.equal(isSafeUrl('/absolute/path'), true);
  assert.equal(isSafeUrl('#anchor'), true);
  assert.equal(isSafeUrl('./relative.md'), true);
  assert.equal(isSafeUrl('../up.md'), true);
});

test('isSafeUrl rejects script-bearing schemes', () => {
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('JaVaScRiPt:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafeUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeUrl('file:///etc/passwd'), false);
  assert.equal(isSafeUrl('javascript\t:alert(1)'), false);
});

test('isSafeUrl rejects control characters and empty input', () => {
  assert.equal(isSafeUrl(''), false);
  assert.equal(isSafeUrl('   '), false);
  assert.equal(isSafeUrl(null), false);
  assert.equal(isSafeUrl(undefined), false);
  assert.equal(isSafeUrl(123), false);
});

test('sanitizeUrl returns an empty string for unsafe targets', () => {
  assert.equal(sanitizeUrl('javascript:x'), '');
  assert.equal(sanitizeUrl('https://ok.example'), 'https://ok.example');
  assert.equal(sanitizeUrl('  https://ok.example  '), 'https://ok.example');
});

test('allowed schemes are configurable', () => {
  const options = { allowedSchemes: ['ftp'] };
  assert.equal(isSafeUrl('ftp://host/file', options), true);
  assert.equal(isSafeUrl('https://host/file', options), false);
});

test('DEFAULT_SAFE_SCHEMES is frozen', () => {
  assert.ok(Object.isFrozen(DEFAULT_SAFE_SCHEMES));
  assert.deepEqual([...DEFAULT_SAFE_SCHEMES], ['http', 'https', 'mailto']);
});

test('normalizeLanguage strips unsafe characters', () => {
  assert.equal(normalizeLanguage('JavaScript'), 'javascript');
  assert.equal(normalizeLanguage('c++'), 'c++');
  assert.equal(normalizeLanguage('py" onclick="evil'), 'pyonclickevil');
  assert.equal(normalizeLanguage('  ts  '), 'ts');
  assert.equal(normalizeLanguage(null), '');
  assert.equal(normalizeLanguage(42), '');
});
