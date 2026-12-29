import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, parseMarkdown, generateToc, normalizeOptions } from '../src/index.js';
import { OptionError } from '../src/errors.js';

test('non-string documents are rejected with OptionError', () => {
  for (const value of [null, undefined, 42, {}, [], true, Symbol('x')]) {
    assert.throws(() => renderMarkdown(value), OptionError, `accepted ${String(value)}`);
  }
});

test('error messages describe the received type', () => {
  try {
    parseMarkdown(123);
    assert.fail('expected OptionError');
  } catch (error) {
    assert.match(error.message, /expects a string document/);
    assert.match(error.message, /number/);
  }
});

test('documents above the size limit are rejected', () => {
  const doc = 'a'.repeat(50);
  assert.throws(() => renderMarkdown(doc, { maxInputLength: 10 }), OptionError);
  assert.doesNotThrow(() => renderMarkdown(doc, { maxInputLength: 100 }));
});

test('the default size limit is generous but finite', () => {
  const limit = normalizeOptions().maxInputLength;
  assert.ok(Number.isInteger(limit));
  assert.ok(limit > 0);
});

test('unknown options fail fast instead of being ignored', () => {
  assert.throws(() => renderMarkdown('# x', { unknown: true }), OptionError);
  assert.throws(() => renderMarkdown('# x', { toc: { unknown: true } }), OptionError);
  assert.throws(() => renderMarkdown('# x', { sanitize: { unknown: true } }), OptionError);
});

test('invalid option types fail fast', () => {
  assert.throws(() => renderMarkdown('# x', { toc: { minLevel: '1' } }), OptionError);
  assert.throws(() => renderMarkdown('# x', { gfm: { tables: 0 } }), OptionError);
  assert.throws(() => renderMarkdown('# x', { code: { highlight: 'always' } }), OptionError);
});

test('generateToc validates its input too', () => {
  assert.throws(() => generateToc(null), OptionError);
  assert.throws(() => generateToc(123), OptionError);
});

test('a document that is only whitespace produces no blocks', () => {
  assert.equal(renderMarkdown(' \t\n \n').html, '');
});

test('very long single-line documents do not throw', () => {
  const line = 'word '.repeat(20000).trim();
  const { html } = renderMarkdown(line);
  assert.ok(html.startsWith('<p>'));
  assert.ok(html.endsWith('</p>'));
});

test('deeply nested blockquotes do not overflow the stack', () => {
  const depth = 40;
  const doc = Array.from({ length: depth }, (_, i) => `${'> '.repeat(i + 1)}level ${i}`).join('\n');
  const { html } = renderMarkdown(doc);
  assert.match(html, /level 0/);
  assert.match(html, new RegExp(`level ${depth - 1}`));
});

test('deeply nested lists render without throwing', () => {
  const depth = 25;
  const doc = Array.from({ length: depth }, (_, i) => `${'  '.repeat(i)}- item ${i}`).join('\n');
  const { html } = renderMarkdown(doc);
  assert.equal((html.match(/<ul>/g) || []).length, depth);
});

test('unterminated constructs do not throw', () => {
  const cases = ['```', '~~~', '> ', '- ', '| a |', '[x](', '![a](', '# ', '<div'];
  for (const doc of cases) {
    assert.doesNotThrow(() => renderMarkdown(doc), `threw for ${JSON.stringify(doc)}`);
  }
});

test('nul bytes in the document do not throw', () => {
  const doc = `before${String.fromCharCode(0)}after`;
  const { html } = renderMarkdown(doc);
  assert.match(html, /before/);
});

test('very large tables are handled', () => {
  const rows = Array.from({ length: 500 }, (_, i) => `| r${i} | v${i} |`).join('\n');
  const doc = `| a | b |\n| - | - |\n${rows}`;
  const { html } = renderMarkdown(doc);
  assert.equal((html.match(/<tr>/g) || []).length, 501);
});
