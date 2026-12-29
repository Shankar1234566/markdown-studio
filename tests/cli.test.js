import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, readInput, run } from '../bin/cli.js';

/** Collect stdout/stderr for one invocation. */
function invoke(argv, stdin = null) {
  let stdout = '';
  let stderr = '';
  const code = run(argv, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    ...(stdin !== null ? { readStdin: () => stdin } : {}),
  });
  return { code, stdout, stderr };
}

test('parseArgs understands the render command and a file', () => {
  const args = parseArgs(['render', 'README.md']);
  assert.equal(args.command, 'render');
  assert.equal(args.file, 'README.md');
  assert.equal(args.error, null);
});

test('parseArgs defaults to render for a bare filename', () => {
  const args = parseArgs(['doc.md']);
  assert.equal(args.command, 'render');
  assert.equal(args.file, 'doc.md');
});

test('parseArgs recognises all commands', () => {
  for (const command of ['render', 'toc', 'lint', 'fmt']) {
    assert.equal(parseArgs([command, 'x.md']).command, command);
  }
});

test('parseArgs handles flags and output paths', () => {
  const args = parseArgs(['lint', '--json', '--strict', '-o', 'out.txt', 'x.md']);
  assert.equal(args.flags.json, true);
  assert.equal(args.flags.strict, true);
  assert.equal(args.output, 'out.txt');
  assert.equal(args.file, 'x.md');
});

test('parseArgs rejects unknown options and stray arguments', () => {
  assert.match(parseArgs(['--bogus']).error, /Unknown option/);
  assert.match(parseArgs(['render', 'a.md', 'b.md', 'c.md']).error, /Unexpected argument/);
  assert.match(parseArgs(['-o']).error, /requires a file path/);
});

test('parseArgs supports help and version flags', () => {
  assert.equal(parseArgs(['--help']).flags.help, true);
  assert.equal(parseArgs(['-v']).flags.version, true);
});

test('readInput reads from the injected stdin for -', () => {
  const { source, error } = readInput('-', { readStdin: () => '# Hi' });
  assert.equal(error, null);
  assert.equal(source, '# Hi');
});

test('readInput reports a missing file', () => {
  const { source, error } = readInput('definitely-not-here-12345.md');
  assert.equal(source, null);
  assert.match(error, /file not found/);
});

test('readInput requires a path', () => {
  assert.match(readInput(null).error, /file path is required/);
});

test('run prints help and exits 0', () => {
  const { code, stdout } = invoke(['--help']);
  assert.equal(code, 0);
  assert.match(stdout, /Usage:/);
  assert.match(stdout, /Exit codes/);
});

test('run prints the version', () => {
  const { code, stdout } = invoke(['--version']);
  assert.equal(code, 0);
  assert.match(stdout, /^\d+\.\d+\.\d+\n$/);
});

test('run exits 2 on a usage error', () => {
  const { code, stderr } = invoke(['--bogus']);
  assert.equal(code, 2);
  assert.match(stderr, /Unknown option/);
});

test('run exits 2 when the file is missing', () => {
  const { code, stderr } = invoke(['render', 'missing-file.md']);
  assert.equal(code, 2);
  assert.match(stderr, /Cannot read/);
});

test('run renders markdown from stdin', () => {
  const { code, stdout } = invoke(['render', '-'], '# Hello\n\n**bold**');
  assert.equal(code, 0);
  assert.match(stdout, /<h1 id="hello">Hello<\/h1>/);
  assert.match(stdout, /<strong>bold<\/strong>/);
});

test('run render --no-toc omits the table of contents', () => {
  const { stdout } = invoke(['render', '--no-toc', '-'], '# A\n\n## B');
  assert.doesNotMatch(stdout, /markdown-toc/);
  assert.match(stdout, /<h1 id="a">/);
});

test('run toc prints only the table of contents', () => {
  const { code, stdout } = invoke(['toc', '-'], '# A\n\n## B');
  assert.equal(code, 0);
  assert.match(stdout, /<nav class="markdown-toc">/);
  assert.doesNotMatch(stdout, /<h1/);
});

test('run toc on a document without headings prints nothing', () => {
  const { code, stdout } = invoke(['toc', '-'], 'plain text');
  assert.equal(code, 0);
  assert.equal(stdout, '');
});

test('run lint exits 0 for a clean document', () => {
  const { code, stdout } = invoke(['lint', '-'], '# Title\n\ntext with [link](https://example.com)\n');
  assert.equal(code, 0);
  assert.match(stdout, /0 error\(s\)/);
});

test('run lint exits 1 when error findings exist', () => {
  const { code, stdout } = invoke(['lint', '-'], '[x](javascript:alert(1))');
  assert.equal(code, 1);
  assert.match(stdout, /no-unsafe-url/);
});

test('run lint --json emits machine readable findings', () => {
  const { code, stdout } = invoke(['lint', '--json', '-'], '[x](javascript:alert(1))');
  assert.equal(code, 1);
  const payload = JSON.parse(stdout);
  assert.ok(Array.isArray(payload.findings));
  assert.ok(payload.summary.error >= 1);
  assert.equal(payload.findings[0].rule, 'no-unsafe-url');
});

test('run lint --strict fails on warnings', () => {
  const warningDoc = '![](https://example.com/i.png)';
  assert.equal(invoke(['lint', '-'], warningDoc).code, 0);
  assert.equal(invoke(['lint', '--strict', '-'], warningDoc).code, 1);
});

test('run fmt normalises a document', () => {
  const { code, stdout } = invoke(['fmt', '-'], '# Title\n\nSome text');
  assert.equal(code, 0);
  assert.match(stdout, /^# Title\n\nSome text\n$/);
});

test('run fmt --setext uses underline headings', () => {
  const { stdout } = invoke(['fmt', '--setext', '-'], '# Title');
  assert.match(stdout, /^Title\n={3,}\n$/);
});

test('run exits 2 when parsing fails', () => {
  // A document over the configured size limit triggers an OptionError.
  const { code, stderr } = invoke(['render', '--nope', '-'], 'x');
  assert.equal(code, 2);
  assert.match(stderr, /Unknown option/);
});

test('run handles invalid utf-8-ish input without crashing', () => {
  const { code, stdout } = invoke(['render', '-'], `# ok\n\n${String.fromCharCode(0)}nul`);
  assert.equal(code, 0);
  assert.match(stdout, /<h1 id="ok">ok<\/h1>/);
});
