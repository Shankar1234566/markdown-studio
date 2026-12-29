# Markdown Studio

A zero-dependency Markdown engine for Node.js: parse Markdown into a documented AST, render safe HTML, generate a table of contents whose anchors always match the headings, highlight code, lint documents and round-trip documents back to normalised Markdown. Ships with a CLI.

- **Zero runtime dependencies** — only the Node.js standard library.
- **Secure by default** — every string is escaped, every URL is checked against a scheme allow-list, raw HTML is escaped unless explicitly opted in.
- **Tested** — 338 tests across 23 test files, 87–100% line coverage on every production file.

## Overview

Markdown Studio turns untrusted Markdown (README files, issue comments, user notes) into HTML you can safely embed in a page. Parsing, rendering, sanitisation and TOC generation are separate modules, so each stage can be used, tested and replaced on its own.

```
source ──▶ parser (blocks → inline) ──▶ AST ──┬─▶ heading ids ──▶ TOC
                                              ├─▶ HTML renderer
                                              ├─▶ linter
                                              └─▶ Markdown serializer
```

## Key Features

- **Block parsing**: ATX (`#`) and setext (`===` / `---`) headings h1–h6, paragraphs with correct multiline grouping, ordered/unordered/nested lists, task lists, fenced and indented code blocks, blockquotes (including nested and lazy continuation), thematic breaks, GFM tables, reference definitions.
- **Inline parsing**: bold, italic, strikethrough, inline code, links (inline, reference, shortcut), images, `<autolink>` and GFM bare autolinks, hard/soft line breaks, backslash escapes.
- **Heading & TOC system**: unique slugs for duplicate headings, Unicode-aware slugs (`Café`, `中文标题`, `Привет`), safe fallback for empty slugs, configurable level window, ordered/unordered output, wrapper element, TOC anchors that always match heading `id`s.
- **Security**: HTML escaping of text/attributes/code, URL scheme allow-list (`http`, `https`, `mailto` + relative by default), rejection of `javascript:`, `data:`, `vbscript:` and control-character obfuscation, raw HTML off by default.
- **Syntax highlighting**: dependency-free tokenizer for JavaScript/TypeScript, Python, JSON, shell, CSS and HTML; unknown languages fall back to escaped plain text.
- **Linting**: nine built-in rules (unsafe URLs, empty headings, heading level skips, missing alt text, duplicate headings, long lines, …) with source line numbers.
- **Serialization**: AST → Markdown for normalisation and round-trip testing.
- **CLI**: `render`, `toc`, `lint`, `fmt` with meaningful exit codes.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/index.js` | Public API surface (`renderMarkdown`, `parseMarkdown`, `renderAst`, `generateToc`, `lint`, `stringifyMarkdown`, helpers). |
| `src/options.js` | Option schema, defaults, validation; rejects unknown keys and bad types with `OptionError`. |
| `src/errors.js` | `MarkdownError` → `OptionError` / `ParseError` hierarchy. |
| `src/parser.js` | Block-level parsing; assigns 1-based line numbers to blocks. |
| `src/blocks/scan.js` | Pure line scanners (headings, fences, list markers, table delimiters…). |
| `src/blocks/list.js` | Nested/tight/loose list construction, task markers, lazy continuation. |
| `src/blocks/table.js` | GFM table parsing with alignment and column padding. |
| `src/inline/scan.js` | Character-level scanners (code spans, destinations, autolinks, delimiters). |
| `src/inline/parse.js` | Inline parsing plus the delimiter-stack pass for emphasis. |
| `src/ast.js` | Node constructors, type constants, `walk`, `toText`. |
| `src/sanitize/escape.js` | `escapeHtml`, `escapeCode`, `isSafeUrl`, `sanitizeUrl`, `normalizeLanguage`. |
| `src/slug.js` | `slugify` and the uniqueness-tracking `createSlugger`. |
| `src/render/html.js` | AST → HTML (re-checks every URL at render time). |
| `src/render/toc.js` | Heading id assignment, TOC tree building and rendering. |
| `src/highlight.js` | Tokenizer-based syntax highlighter. |
| `src/lint.js` | Lint rules, `lint`, `summarize`, `formatFindings`. |
| `src/serialize.js` | AST → Markdown. |
| `bin/cli.js` | Command line interface. |

Parsing never executes document content, and sanitisation happens twice: unsafe schemes are rejected while parsing *and* re-checked in the renderer.

## Installation

```bash
git clone https://github.com/Shankar1234566/markdown-studio.git
cd markdown-studio
npm install          # nothing to install: there are no dependencies
npm test
```

Requires Node.js ≥ 18.17 (developed and tested on Node 22).

## Quick Start

```js
// Local checkout (no install needed):
import { renderMarkdown } from './src/index.js';
// After `npm install markdown-studio`:
// import { renderMarkdown } from 'markdown-studio';

const { html, toc, headings } = renderMarkdown('# Guide\n\nSome **text**.');

console.log(html);
// <h1 id="guide">Guide</h1>
// <p>Some <strong>text</strong>.</p>

console.log(toc);
// <nav class="markdown-toc">
// <ul>
// <li><a href="#guide">Guide</a></li>
// </ul>
// </nav>

console.log(headings);
// [ { level: 1, text: 'Guide', slug: 'guide' } ]
```

## API

### `renderMarkdown(document, options?)`

Returns `{ html, toc, headings, ast }`. Throws `OptionError` for non-string input, unknown options or values outside their allowed range.

### `parseMarkdown(document, options?)`

Returns the document AST without rendering. Useful when you want to inspect or transform the tree first.

### `renderAst(tree, options?)`

Renders a previously parsed tree (assigns heading ids, builds the TOC).

### `generateToc(document, options?)`

Returns `{ items, html }` — a nested TOC tree and its markup.

### `lint(document, options?)`

Returns findings sorted by line: `{ rule, severity, line, message, context? }`. Pass `rules: [rule]` to run a subset, `lineLimit: 100` to change the line-length limit. `summarize(findings)` counts severities; `formatFindings(findings)` prints `line: severity: message [rule]`.

### `stringifyMarkdown(tree, options?)`

Serializes a document AST back to Markdown (`headingStyle: 'atx' | 'setext'`, `listMarker`, `fence`, `inlineBreaks`).

### Options

| Option | Default | Description |
| --- | --- | --- |
| `headingIds` | `true` | Emit `id` attributes on headings. |
| `headingIdPrefix` | `''` | Prefix for every generated id. |
| `toc.enabled` | `true` | Build the table of contents. |
| `toc.minLevel` / `toc.maxLevel` | `1` / `3` | Heading levels included in the TOC. |
| `toc.ordered` | `false` | Render the TOC as `<ol>`. |
| `toc.class` | `'markdown-toc'` | Class on the wrapper element. |
| `toc.wrapper` | `'nav'` | `'nav'`, `'div'` or `'none'`. |
| `sanitize.allowUnsafeHtml` | `false` | Pass raw HTML through unchanged (unsafe). |
| `sanitize.allowedSchemes` | `['http','https','mailto']` | Schemes permitted in links/images. |
| `gfm.tables` / `strikethrough` / `taskLists` / `autolinks` | `true` | Toggle GFM extensions. |
| `code.highlight` | `true` | Run the built-in syntax highlighter. |
| `code.languagePrefix` | `'language-'` | Class prefix for code blocks. |
| `breaks` | `false` | Render soft line breaks as `<br />`. |
| `maxInputLength` | `2000000` | Reject documents larger than this. |

Unknown options are rejected — a typo fails fast instead of silently doing nothing.

## CLI

```bash
node bin/cli.js render README.md        # HTML (TOC first) to stdout
node bin/cli.js render --no-toc doc.md  # HTML without the TOC
node bin/cli.js toc doc.md              # table of contents only
node bin/cli.js lint doc.md             # findings + summary
node bin/cli.js lint --json --strict doc.md
node bin/cli.js fmt doc.md              # normalised Markdown
cat doc.md | node bin/cli.js render -   # read from stdin
```

Exit codes: `0` success (lint: no errors), `1` lint reported error-severity findings (or warnings with `--strict`), `2` usage or input error.

## Examples

### Custom TOC window and ordered list

```js
const { toc } = renderMarkdown(doc, {
  toc: { minLevel: 2, maxLevel: 4, ordered: true, wrapper: 'div' },
});
```

### Restrict link schemes

```js
renderMarkdown('[site](ftp://host/file)', {
  sanitize: { allowedSchemes: ['ftp'] },
});
```

### Lint a document in CI

```js
import { lint, summarize, formatFindings } from 'markdown-studio/lint';

const findings = lint(source);
const summary = summarize(findings);
if (summary.error > 0) {
  console.error(formatFindings(findings));
  process.exit(1);
}
```

### Inspect or transform the AST

```js
import { parseMarkdown, ast } from 'markdown-studio';

const tree = parseMarkdown('# Hello');
ast.walk(tree, (node) => {
  if (node.type === 'heading') node.level = Math.min(6, node.level + 1);
});
```

## Security Notes

- Text, attribute values and code content are always HTML-escaped (`& < > " ' `` ` ``).
- Link and image URLs must use an allow-listed scheme (`http`, `https`, `mailto`) or be scheme-less relative references. `javascript:`, `data:`, `vbscript:` and `file:` are rejected, including case and control-character obfuscation (`java\tscript:`).
- Language identifiers on code fences are stripped to `[a-z0-9+#_-]`, so a hostile info string cannot inject attributes.
- Raw HTML is escaped by default. `sanitize.allowUnsafeHtml: true` opts in and is **not** a sanitiser — do not enable it for untrusted input.
- The parser does not execute anything; it only produces data.
- An input size limit (`maxInputLength`) bounds pathological documents.

Adversarial cases (script tags, event handlers, attribute breakouts, mixed-case schemes, payloads spanning several constructs) are covered in `tests/security.test.js`.

## Testing

```bash
npm test                        # 338 tests (node:test, zero dependencies)
npm run test:coverage           # per-file line/branch/function coverage
npm run check                   # syntax check + tests
```

Tests are organised per feature (`parser`, `lists`, `tables`, `inline`, `links`, `toc`, `security`, `lint`, `serialize`, `cli`, …) plus regression suites for previously fixed defects.

Measured coverage (Node's built-in coverage, `npm run test:coverage`): every production file between **87% and 100% line coverage** (most ≥ 96%), branches 66–100%.

## Limitations

- Not a full CommonMark implementation: no HTML entities (`&amp;` is rendered literally), no link reference *titles* inside `<angle>` destinations beyond the common cases, no footnotes, no definition lists, no setext headings inside block quotes, no `~~~`-info metadata beyond a single info string.
- Emphasis parsing uses a delimiter-stack approach compatible with common cases but not certified against the full CommonMark conformance suite.
- The syntax highlighter recognises common constructs, not full grammars; it never fails — unknown constructs are emitted as plain text.
- The serializer produces semantically equivalent Markdown, not byte-identical input (alignment rows are normalised to `:---` / `---:`).
- Very deep nesting (hundreds of levels) is bounded by the JavaScript call stack.

## Contributing

1. Fork and create a feature branch.
2. Keep the module boundaries above; add tests for every behaviour change.
3. `npm run check` must pass before opening a pull request.
4. Never commit generated files, dependencies or editor state (see `.gitignore`).

## License

[MIT](LICENSE) © 2026 Dasari Bhavani Shankar.
