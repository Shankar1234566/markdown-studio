/**
 * Markdown document linting.
 *
 * {@link lint} runs a set of rules over a parsed document (or raw source) and
 * returns structured findings, each carrying the 1-based line it was detected
 * on.  The rules target problems a reviewer actually cares about: broken
 * links, empty headings, inconsistent heading levels, long lines, missing
 * alternative text and unsafe URLs that were silently dropped by the renderer.
 *
 * Rules are exported individually so callers can enable a subset.
 */

import { parse } from './parser.js';
import { normalizeOptions, validateDocument, DEFAULT_OPTIONS } from './options.js';
import { toText, BLOCK_TYPES, INLINE_TYPES } from './ast.js';
import { isSafeUrl } from './sanitize/escape.js';
import { MarkdownError } from './errors.js';

/** Severity levels used by the built-in rules. */
export const SEVERITY = Object.freeze({
  error: 'error',
  warning: 'warning',
  info: 'info',
});

/**
 * @typedef {object} LintFinding
 * @property {string} rule Rule identifier, e.g. `no-empty-heading`.
 * @property {'error'|'warning'|'info'} severity
 * @property {number} line 1-based source line.
 * @property {string} message Human readable description.
 * @property {string} [context] The offending source fragment, when known.
 */

/**
 * @typedef {object} LintRule
 * @property {string} id
 * @property {'error'|'warning'|'info'} severity
 * @property {(tree: any, source: string, ctx: object) => LintFinding[]} run
 */

/** Every heading level increment should be at most one deeper than the previous. */
export const headingLevelSkips = {
  id: 'heading-level-skips',
  severity: SEVERITY.warning,
  run(tree) {
    const findings = [];
    let previous = 0;
    walkLines(tree, (node, line) => {
      if (node.type !== BLOCK_TYPES.heading) return;
      if (previous > 0 && node.level > previous + 1) {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line,
          message: `Heading level jumps from h${previous} to h${node.level}`,
          context: toText(node),
        });
      }
      previous = node.level;
    });
    return findings;
  },
};

/** Headings must contain visible text. */
export const noEmptyHeadings = {
  id: 'no-empty-heading',
  severity: SEVERITY.warning,
  run(tree) {
    const findings = [];
    walkLines(tree, (node, line) => {
      if (node.type !== BLOCK_TYPES.heading) return;
      if (toText(node).trim() === '') {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line,
          message: `h${node.level} heading has no text`,
        });
      }
    });
    return findings;
  },
};

/** The document should have exactly one h1 at the top level. */
export const singleTopLevelH1 = {
  id: 'single-top-level-h1',
  severity: SEVERITY.info,
  run(tree) {
    const findings = [];
    const h1s = [];
    walkLines(tree, (node, line) => {
      if (node.type === BLOCK_TYPES.heading && node.level === 1) h1s.push({ node, line });
    });
    if (h1s.length > 1) {
      for (const entry of h1s.slice(1)) {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line: entry.line,
          message: `Additional top-level h1 (document has ${h1s.length})`,
          context: toText(entry.node),
        });
      }
    }
    return findings;
  },
};

/** Images must carry non-empty alternative text. */
export const imagesNeedAltText = {
  id: 'images-need-alt-text',
  severity: SEVERITY.warning,
  run(tree) {
    const findings = [];
    walkLines(tree, (node, line) => {
      if (node.type !== INLINE_TYPES.image) return;
      if (!node.alt || node.alt.trim() === '') {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line,
          message: 'Image is missing alternative text',
          context: node.url,
        });
      }
    });
    return findings;
  },
};

/** Links whose scheme is rejected by the sanitizer will render without an anchor. */
export const noUnsafeUrls = {
  id: 'no-unsafe-url',
  severity: SEVERITY.error,
  run(tree, _source, ctx) {
    const findings = [];
    const options = ctx.options ?? DEFAULT_OPTIONS;
    walkLines(tree, (node, line) => {
      if (node.type !== INLINE_TYPES.link && node.type !== INLINE_TYPES.image) return;
      // Empty destinations are reported by `no-empty-link-destination`.
      if (typeof node.url === 'string' && node.url.trim() === '') return;
      if (!isSafeUrl(node.url, options.sanitize)) {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line,
          message: `Unsafe or unsupported URL scheme in ${node.type}`,
          context: node.url,
        });
      }
    });
    return findings;
  },
};

/** Empty link destinations produce confusing output. */
export const noEmptyLinkDestinations = {
  id: 'no-empty-link-destination',
  severity: SEVERITY.warning,
  run(tree) {
    const findings = [];
    walkLines(tree, (node, line) => {
      if (node.type !== INLINE_TYPES.link) return;
      if (typeof node.url === 'string' && node.url.trim() === '') {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line,
          message: 'Link has an empty destination',
          context: toText(node),
        });
      }
    });
    return findings;
  },
};

/** Duplicate heading slugs are normal (they get -2 suffixes) but worth noting. */
export const duplicateHeadings = {
  id: 'duplicate-heading',
  severity: SEVERITY.info,
  run(tree) {
    const findings = [];
    const seen = new Map();
    walkLines(tree, (node, line) => {
      if (node.type !== BLOCK_TYPES.heading) return;
      const text = toText(node).trim();
      if (text === '') return;
      const key = text.toLowerCase();
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      if (count === 2) {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line,
          message: `Duplicate heading text appears more than once: "${text}"`,
        });
      }
    });
    return findings;
  },
};

/** Lines longer than the configured width hurt reviewability. */
export const maxLineLength = {
  id: 'max-line-length',
  severity: SEVERITY.info,
  run(_tree, source, ctx) {
    const findings = [];
    const limit = ctx.lineLimit ?? 120;
    const lines = source.split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      if (lines[index].length > limit) {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line: index + 1,
          message: `Line is ${lines[index].length} characters (limit ${limit})`,
          context: `${lines[index].slice(0, 60)}...`,
        });
      }
    }
    return findings;
  },
};

/** Fenced code blocks should declare a language so highlighting works. */
export const codeBlocksNeedLanguage = {
  id: 'code-block-needs-language',
  severity: SEVERITY.info,
  run(tree) {
    const findings = [];
    walkLines(tree, (node, line) => {
      if (node.type !== BLOCK_TYPES.codeBlock) return;
      if (!node.language) {
        findings.push({
          rule: this.id,
          severity: this.severity,
          line,
          message: 'Fenced code block has no language on its info string',
        });
      }
    });
    return findings;
  },
};

/** Every built-in rule, in the order they run. */
export const DEFAULT_RULES = Object.freeze([
  headingLevelSkips,
  noEmptyHeadings,
  singleTopLevelH1,
  imagesNeedAltText,
  noUnsafeUrls,
  noEmptyLinkDestinations,
  duplicateHeadings,
  maxLineLength,
  codeBlocksNeedLanguage,
]);

/**
 * Lint a Markdown document.
 *
 * @param {unknown} document Raw Markdown source (or pass `tree` to skip parsing).
 * @param {object} [options] Options: standard render options plus
 *   `rules` (array of rules to run) and `lineLimit` (for `max-line-length`).
 * @returns {LintFinding[]} Findings sorted by line, then rule id.
 * @throws {OptionError} When the document or options are invalid.
 */
export function lint(document, options = {}) {
  const { rules, lineLimit, ...renderOptions } = options ?? {};
  if (rules !== undefined && !Array.isArray(rules)) {
    throw new MarkdownError('lint option "rules" must be an array of rule objects', {
      code: 'INVALID_OPTION',
    });
  }
  const resolved = normalizeOptions(renderOptions);
  validateDocument(document, resolved);

  const selected = rules && rules.length > 0 ? rules : DEFAULT_RULES;
  for (const rule of selected) {
    if (!rule || typeof rule.id !== 'string' || typeof rule.run !== 'function') {
      throw new MarkdownError('Each lint rule needs an id and a run() function', {
        code: 'INVALID_OPTION',
      });
    }
  }

  const tree = parse(document, resolved);
  const ctx = { options: resolved, lineLimit };

  const findings = [];
  for (const rule of selected) {
    findings.push(...rule.run(tree, document, ctx));
  }

  findings.sort((a, b) => (a.line - b.line) || a.rule.localeCompare(b.rule));
  return findings;
}

/**
 * Count findings by severity.
 *
 * @param {LintFinding[]} findings
 * @returns {{error: number, warning: number, info: number, total: number}}
 */
export function summarize(findings) {
  const summary = { error: 0, warning: 0, info: 0, total: findings.length };
  for (const finding of findings) {
    if (summary[finding.severity] !== undefined) summary[finding.severity] += 1;
  }
  return summary;
}

/**
 * Render findings as `line: severity: message` lines (editor friendly).
 *
 * @param {LintFinding[]} findings
 * @returns {string}
 */
export function formatFindings(findings) {
  return findings
    .map((finding) => `${finding.line}: ${finding.severity}: ${finding.message} [${finding.rule}]`)
    .join('\n');
}

/**
 * Depth-first walk that also reports the nearest known source line.
 *
 * Inline nodes do not carry their own line, so they inherit the line of the
 * block that contains them - which is what an editor gutter would show.
 *
 * @param {any} root
 * @param {(node: any, line: number) => void} visitor
 * @param {number} [currentLine] Line inherited from the enclosing block.
 */
function walkLines(root, visitor, currentLine = 1) {
  if (!root || typeof root !== 'object') return;
  const line = Number.isInteger(root.line) ? root.line : currentLine;
  visitor(root, line);
  if (Array.isArray(root.children)) {
    for (const child of root.children) walkLines(child, visitor, line);
  }
  if (root.type === BLOCK_TYPES.list && Array.isArray(root.items)) {
    for (const item of root.items) walkLines(item, visitor, line);
  }
  if (root.type === BLOCK_TYPES.table) {
    walkLines(root.header, visitor, line);
    for (const row of root.rows) walkLines(row, visitor, line);
  }
  if (root.type === BLOCK_TYPES.tableRow) {
    for (const cell of root.cells) walkLines(cell, visitor, line);
  }
}
