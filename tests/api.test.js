import test from 'node:test';
import assert from 'node:assert/strict';
import markdownStudio, {
  VERSION,
  renderMarkdown,
  parseMarkdown,
  renderAst,
  generateToc,
  escapeHtml,
  escapeAttribute,
  escapeCode,
  isSafeUrl,
  sanitizeUrl,
  slugify,
  createSlugger,
  highlight,
  SUPPORTED_LANGUAGES,
  normalizeOptions,
  DEFAULT_OPTIONS,
  ast,
  MarkdownError,
  OptionError,
  ParseError,
} from '../src/index.js';

test('the default export exposes the documented API', () => {
  assert.equal(markdownStudio.VERSION, VERSION);
  assert.equal(markdownStudio.renderMarkdown, renderMarkdown);
  assert.equal(markdownStudio.parseMarkdown, parseMarkdown);
  assert.equal(markdownStudio.renderAst, renderAst);
  assert.equal(markdownStudio.generateToc, generateToc);
});

test('VERSION follows semver', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});

test('renderMarkdown returns html, toc, headings and ast', () => {
  const result = renderMarkdown('# Title');
  assert.equal(typeof result.html, 'string');
  assert.equal(typeof result.toc, 'string');
  assert.ok(Array.isArray(result.headings));
  assert.equal(result.ast.type, 'document');
});

test('renderAst accepts a previously parsed document', () => {
  const tree = parseMarkdown('# One\n\n## Two');
  const { html, headings } = renderAst(tree);
  assert.match(html, /<h1 id="one">/);
  assert.equal(headings.length, 2);
});

test('renderAst rejects non-document input', () => {
  assert.throws(() => renderAst(null), OptionError);
  assert.throws(() => renderAst({ type: 'paragraph' }), OptionError);
  assert.throws(() => renderAst('not a tree'), OptionError);
});

test('renderAst does not duplicate ids when called twice', () => {
  const tree = parseMarkdown('# One');
  const first = renderAst(tree);
  const second = renderAst(tree);
  assert.equal(first.html, second.html);
  assert.match(second.html, /<h1 id="one">/);
});

test('the error hierarchy is catchable through the base class', () => {
  assert.ok(new OptionError('x') instanceof MarkdownError);
  assert.ok(new ParseError('x') instanceof MarkdownError);
  assert.ok(new OptionError('x') instanceof Error);
  assert.equal(new OptionError('x').name, 'OptionError');
  assert.equal(new ParseError('x').name, 'ParseError');
});

test('ParseError carries positional context', () => {
  const error = new ParseError('bad', { line: 4, column: 9 });
  assert.equal(error.line, 4);
  assert.equal(error.column, 9);
  assert.equal(error.code, 'PARSE_ERROR');
});

test('rendering is deterministic for the same input', () => {
  const doc = '# A\n\n- x\n- y\n\n| a |\n| - |\n| 1 |';
  assert.equal(renderMarkdown(doc).html, renderMarkdown(doc).html);
});

test('rendering an empty document yields an empty body', () => {
  const { html, toc, headings } = renderMarkdown('');
  assert.equal(html, '');
  assert.equal(toc, '');
  assert.deepEqual(headings, []);
});

test('all re-exported helpers are functions', () => {
  for (const fn of [
    escapeHtml,
    escapeAttribute,
    escapeCode,
    isSafeUrl,
    sanitizeUrl,
    slugify,
    highlight,
    normalizeOptions,
  ]) {
    assert.equal(typeof fn, 'function');
  }
  assert.equal(typeof createSlugger, 'function');
  assert.ok(Array.isArray(SUPPORTED_LANGUAGES));
  assert.equal(DEFAULT_OPTIONS.headingIds, true);
  assert.equal(typeof ast.walk, 'function');
});

test('a realistic document renders a complete page', () => {
  const doc = [
    '# Project',
    '',
    'Intro with [a link](https://example.com).',
    '',
    '## Steps',
    '',
    '1. First',
    '2. Second',
    '',
    '```bash',
    'npm test',
    '```',
    '',
    '> Note',
    '',
    '| k | v |',
    '| - | - |',
    '| a | 1 |',
  ].join('\n');
  const { html, headings } = renderMarkdown(doc);
  assert.match(html, /<h1 id="project">/);
  assert.match(html, /<ol>/);
  assert.match(html, /class="language-bash"/);
  assert.match(html, /<blockquote>/);
  assert.match(html, /<table>/);
  assert.equal(headings.length, 2);
});
