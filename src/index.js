/**
 * Markdown Studio - public API.
 *
 * ```js
 * import { renderMarkdown } from 'markdown-studio';
 *
 * const { html, toc } = renderMarkdown('# Hello\n\nSome **text**.');
 * ```
 *
 * The library has no runtime dependencies and never executes document content.
 * Raw HTML is escaped unless `sanitize.allowUnsafeHtml` is explicitly enabled,
 * and links are restricted to an allow-list of URL schemes.
 */

import { parse } from './parser.js';
import { normalizeOptions, validateDocument, DEFAULT_OPTIONS } from './options.js';
import { renderHtml } from './render/html.js';
import { assignHeadingIds, buildToc, renderToc } from './render/toc.js';
import { escapeHtml, escapeAttribute, escapeCode, isSafeUrl, sanitizeUrl } from './sanitize/escape.js';
import { createSlugger, slugify } from './slug.js';
import { MarkdownError, OptionError, ParseError } from './errors.js';
import { highlight, SUPPORTED_LANGUAGES } from './highlight.js';
import { lint, summarize, formatFindings, DEFAULT_RULES, SEVERITY } from './lint.js';
import { stringifyMarkdown } from './serialize.js';
import * as ast from './ast.js';

/** Library version (kept in sync with package.json). */
export const VERSION = '1.0.0';

/**
 * Parse a Markdown document into an AST.
 *
 * @param {unknown} document Markdown source.
 * @param {object} [options] Rendering options (see {@link DEFAULT_OPTIONS}).
 * @returns {any} Document node.
 * @throws {OptionError} When the input or options are invalid.
 */
export function parseMarkdown(document, options) {
  const resolved = normalizeOptions(options);
  validateDocument(document, resolved);
  return parse(document, resolved);
}

/**
 * Render a Markdown document to HTML.
 *
 * @param {unknown} document Markdown source.
 * @param {object} [options] Rendering options.
 * @returns {{html: string, toc: string, headings: {level: number, text: string, slug: string}[], ast: any}}
 *   `html` is the full document, `toc` is the table of contents markup
 *   (empty when the document has no headings in the configured range).
 * @throws {OptionError} When the input or options are invalid.
 */
export function renderMarkdown(document, options) {
  const resolved = normalizeOptions(options);
  validateDocument(document, resolved);

  const tree = parse(document, resolved);
  assignHeadingIds(tree, resolved);

  const tocItems = resolved.toc.enabled ? buildToc(tree, resolved) : [];
  const html = renderHtml(tree, resolved);

  return {
    html,
    toc: renderToc(tocItems, resolved),
    headings: flattenToc(tocItems),
    ast: tree,
  };
}

/**
 * Render a previously parsed document (ids are assigned here).
 *
 * @param {any} tree Document AST produced by {@link parseMarkdown}.
 * @param {object} [options] Rendering options.
 * @returns {{html: string, toc: string, headings: object[]}}
 * @throws {OptionError} When `tree` is not a document node.
 */
export function renderAst(tree, options) {
  const resolved = normalizeOptions(options);
  if (!tree || tree.type !== 'document') {
    throw new OptionError('renderAst expects a document node produced by parseMarkdown', { path: 'tree' });
  }
  assignHeadingIds(tree, resolved);
  const tocItems = resolved.toc.enabled ? buildToc(tree, resolved) : [];
  return {
    html: renderHtml(tree, resolved),
    toc: renderToc(tocItems, resolved),
    headings: flattenToc(tocItems),
  };
}

/**
 * Generate only the table of contents for a document.
 *
 * @param {unknown} document Markdown source.
 * @param {object} [options] Rendering options.
 * @returns {{items: object[], html: string}}
 */
export function generateToc(document, options) {
  const resolved = normalizeOptions(options);
  validateDocument(document, resolved);
  const tree = parse(document, resolved);
  assignHeadingIds(tree, resolved);
  const items = buildToc(tree, resolved);
  return { items, html: renderToc(items, resolved) };
}

/**
 * @param {any[]} items
 * @param {any[]} [acc]
 * @returns {{level: number, text: string, slug: string}[]}
 */
function flattenToc(items, acc = []) {
  for (const item of items) {
    acc.push({ level: item.level, text: item.text, slug: item.slug });
    if (item.children.length > 0) flattenToc(item.children, acc);
  }
  return acc;
}

export {
  // options
  DEFAULT_OPTIONS,
  normalizeOptions,
  // escaping / sanitisation
  escapeHtml,
  escapeAttribute,
  escapeCode,
  isSafeUrl,
  sanitizeUrl,
  // slugs
  slugify,
  createSlugger,
  // highlighting
  highlight,
  SUPPORTED_LANGUAGES,
  // linting
  lint,
  summarize,
  formatFindings,
  DEFAULT_RULES,
  SEVERITY,
  // serialisation
  stringifyMarkdown,
  // AST helpers
  ast,
  // errors
  MarkdownError,
  OptionError,
  ParseError,
};

export default {
  VERSION,
  renderMarkdown,
  parseMarkdown,
  renderAst,
  generateToc,
  lint,
  stringifyMarkdown,
  normalizeOptions,
  DEFAULT_OPTIONS,
};
