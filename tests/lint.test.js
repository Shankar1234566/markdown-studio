import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lint,
  summarize,
  formatFindings,
  DEFAULT_RULES,
  SEVERITY,
  noUnsafeUrls,
  maxLineLength,
} from '../src/lint.js';
import { MarkdownError } from '../src/errors.js';

test('a clean document produces no findings', () => {
  const findings = lint('# Title\n\nSome **text** with a [link](https://example.com).\n\n```js\ncode();\n```');
  assert.deepEqual(findings, []);
});

test('lint reports empty headings with their line number', () => {
  const findings = lint('intro\n\n#');
  const finding = findings.find((f) => f.rule === 'no-empty-heading');
  assert.ok(finding, 'expected no-empty-heading');
  assert.equal(finding.line, 3);
  assert.equal(finding.severity, SEVERITY.warning);
});

test('lint detects heading level skips', () => {
  const findings = lint('# One\n\n### Three');
  const finding = findings.find((f) => f.rule === 'heading-level-skips');
  assert.ok(finding);
  assert.match(finding.message, /h1 to h3/);
  assert.equal(finding.line, 3);
});

test('lint flags additional top-level h1s', () => {
  const findings = lint('# One\n\n# Two');
  const finding = findings.find((f) => f.rule === 'single-top-level-h1');
  assert.ok(finding);
  assert.equal(finding.severity, SEVERITY.info);
});

test('lint flags images without alt text', () => {
  const findings = lint('![](https://example.com/i.png)');
  const finding = findings.find((f) => f.rule === 'images-need-alt-text');
  assert.ok(finding);
  assert.equal(finding.line, 1);
});

test('lint errors on unsafe urls', () => {
  const findings = lint('[x](javascript:alert(1))');
  const finding = findings.find((f) => f.rule === 'no-unsafe-url');
  assert.ok(finding);
  assert.equal(finding.severity, SEVERITY.error);
  assert.match(finding.context, /javascript:/);
});

test('lint flags duplicate heading text', () => {
  const findings = lint('# Setup\n\nbody\n\n## Setup');
  const finding = findings.find((f) => f.rule === 'duplicate-heading');
  assert.ok(finding);
  assert.equal(finding.line, 5);
});

test('lint flags long lines using the configured limit', () => {
  const long = 'x'.repeat(150);
  const findings = lint(`# T\n\n${long}`);
  const finding = findings.find((f) => f.rule === 'max-line-length');
  assert.ok(finding);
  assert.equal(finding.line, 3);

  const strict = lint(`# T\n\n${long}`, { lineLimit: 1000 });
  assert.equal(strict.find((f) => f.rule === 'max-line-length'), undefined);
});

test('lint flags code blocks without a language', () => {
  const findings = lint('```\nplain\n```');
  assert.ok(findings.some((f) => f.rule === 'code-block-needs-language'));
  assert.ok(!lint('```js\nx\n```').some((f) => f.rule === 'code-block-needs-language'));
});

test('lint flags empty link destinations', () => {
  const findings = lint('[empty]()');
  assert.ok(findings.some((f) => f.rule === 'no-empty-link-destination'));
});

test('findings are sorted by line then rule', () => {
  const findings = lint('# A\n\n![](x.png)\n\n# B\n\n[bad](javascript:x)');
  const lines = findings.map((f) => f.line);
  assert.deepEqual(lines, [...lines].sort((a, b) => a - b));
});

test('rules can be restricted to a subset', () => {
  const findings = lint('# A\n\n# B\n\n![](x.png)', { rules: [noUnsafeUrls] });
  assert.deepEqual(findings, []);
});

test('a custom rule receives an error when malformed', () => {
  assert.throws(() => lint('# A', { rules: [{ id: 'broken' }] }), MarkdownError);
  assert.throws(() => lint('# A', { rules: 'all' }), MarkdownError);
});

test('maxLineLength as a standalone rule honours lineLimit', () => {
  const source = `${'y'.repeat(50)}\n`;
  const findings = maxLineLength.run(null, source, { lineLimit: 40 });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].rule, 'max-line-length');
  assert.deepEqual(maxLineLength.run(null, source, { lineLimit: 100 }), []);
});

test('summarize counts severities', () => {
  const findings = lint('# A\n\n# B\n\n![](x)\n\n[bad](javascript:x)');
  const summary = summarize(findings);
  assert.equal(summary.total, findings.length);
  assert.ok(summary.error >= 1);
  assert.ok(summary.warning >= 1);
  assert.ok(summary.info >= 1);
  assert.equal(summary.error + summary.warning + summary.info, summary.total);
});

test('formatFindings renders editor friendly lines', () => {
  const text = formatFindings([
    { rule: 'r', severity: 'error', line: 3, message: 'boom' },
  ]);
  assert.equal(text, '3: error: boom [r]');
});

test('lint rejects non-string documents', () => {
  assert.throws(() => lint(null), MarkdownError);
  assert.throws(() => lint(42), MarkdownError);
});

test('every default rule has a stable id and severity', () => {
  const ids = new Set();
  for (const rule of DEFAULT_RULES) {
    assert.equal(typeof rule.id, 'string');
    assert.equal(typeof rule.run, 'function');
    assert.ok(Object.values(SEVERITY).includes(rule.severity));
    assert.ok(!ids.has(rule.id), `duplicate rule id ${rule.id}`);
    ids.add(rule.id);
  }
  assert.ok(DEFAULT_RULES.length >= 8);
});

test('lint runs on a document with many issues without throwing', () => {
  const messy = [
    '#',
    '',
    '# Another',
    '',
    '# Another',
    '',
    '![](i.png)',
    '',
    '[x](javascript:alert(1))',
    '',
    '```',
    'no language',
    '```',
    '',
    'x'.repeat(300),
  ].join('\n');
  const findings = lint(messy);
  const summary = summarize(findings);
  assert.ok(summary.total >= 6);
  assert.ok(summary.error >= 1);
});
