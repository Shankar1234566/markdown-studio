/**
 * Block level parser.
 *
 * Walks the document line by line, recognising headings, rules, fenced and
 * indented code, blockquotes, lists, tables, raw HTML blocks and paragraphs.
 * Reference definitions are collected in a pre-pass so inline links can resolve
 * `[label][ref]` shorthand.
 *
 * Every block node records the 1-based line it started on; fragments (quote
 * bodies, list item bodies) carry a parallel `lineNumbers` array so nested
 * blocks still report absolute positions.
 */

import * as ast from './ast.js';
import { parseInline } from './inline/parse.js';
import { parseList } from './blocks/list.js';
import { parseTable } from './blocks/table.js';
import {
  isFenceClose,
  isHtmlBlockStart,
  isThematicBreak,
  isLazyContinuationLine,
  scanAtxHeading,
  scanBlockquote,
  scanFenceOpen,
  scanIndentedCode,
  scanListMarker,
  scanReferenceDefinition,
  scanSetextUnderline,
} from './blocks/scan.js';

/**
 * Parse a Markdown document into an AST.
 *
 * @param {string} document Raw Markdown source.
 * @param {object} options Normalised options (see {@link normalizeOptions}).
 * @returns {any} The document node.
 */
export function parse(document, options) {
  const lines = document.replace(/\r\n?/g, '\n').split('\n');
  const ctx = {
    options,
    references: new Map(),
    lineNumbers: lines.map((_, index) => index + 1),
  };
  collectReferences(lines, ctx);
  const children = parseBlocks(lines, ctx);
  return ast.document(children);
}

/**
 * Blank out top-level reference definitions, recording them in `ctx.references`.
 *
 * Lines are replaced with an empty string (instead of removed) so the parallel
 * `lineNumbers` array keeps pointing at the original source positions.
 * Lines inside fenced code blocks are left untouched.
 *
 * @param {string[]} lines Modified in place.
 * @param {{references: Map<string, {url: string, title: string|null}>}} ctx
 */
function collectReferences(lines, ctx) {
  let fence = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (fence) {
      if (isFenceClose(line, fence)) fence = null;
      continue;
    }
    const open = scanFenceOpen(line);
    if (open) {
      fence = open;
      continue;
    }
    const definition = scanReferenceDefinition(line);
    if (definition) {
      const key = definition.label.replace(/\s+/g, ' ').trim().toLowerCase();
      if (!ctx.references.has(key)) {
        ctx.references.set(key, { url: definition.url, title: definition.title });
      }
      lines[index] = '';
    }
  }
}

/**
 * Parse a sequence of lines into block nodes.
 *
 * @param {string[]} lines
 * @param {{options: object, references: Map<string, any>, lineNumbers: number[]}} ctx
 * @returns {any[]}
 */
function parseBlocks(lines, ctx) {
  /** @type {any[]} */
  const nodes = [];
  const numbers = ctx.lineNumbers;
  let index = 0;

  const at = (position) => numbers[position] ?? position + 1;

  while (index < lines.length) {
    const line = lines[index];

    if (line.trim() === '') {
      index += 1;
      continue;
    }

    // --- ATX heading ----------------------------------------------------
    const headingMatch = scanAtxHeading(line);
    if (headingMatch) {
      nodes.push(ast.heading(headingMatch.level, parseInline(headingMatch.text, ctx), null, at(index)));
      index += 1;
      continue;
    }

    // --- thematic break --------------------------------------------------
    if (isThematicBreak(line)) {
      nodes.push(ast.thematicBreak(at(index)));
      index += 1;
      continue;
    }

    // --- fenced code block ----------------------------------------------
    const fence = scanFenceOpen(line);
    if (fence) {
      const startLine = at(index);
      const collected = [];
      index += 1;
      while (index < lines.length && !isFenceClose(lines[index], fence)) {
        collected.push(stripIndent(lines[index], fence.indent));
        index += 1;
      }
      if (index < lines.length) index += 1; // consume the closing fence
      const info = fence.info.split(/\s+/)[0] ?? '';
      nodes.push(
        ast.codeBlock({
          value: collected.join('\n'),
          language: info || null,
          fenced: true,
          meta: fence.info.slice(info.length).trim(),
          line: startLine,
        }),
      );
      continue;
    }

    // --- blockquote -------------------------------------------------------
    if (scanBlockquote(line) !== null) {
      const startLine = at(index);
      const quoted = [];
      const quotedNumbers = [];
      while (index < lines.length) {
        const current = lines[index];
        const content = scanBlockquote(current);
        if (content !== null) {
          quoted.push(content);
          quotedNumbers.push(at(index));
          index += 1;
          continue;
        }
        if (current.trim() !== '' && isLazyContinuationLine(current) && quoted.length > 0) {
          quoted.push(current);
          quotedNumbers.push(at(index));
          index += 1;
          continue;
        }
        break;
      }
      const fragment = { ...ctx, lineNumbers: quotedNumbers };
      nodes.push(ast.blockquote(parseBlocks(quoted, fragment), startLine));
      continue;
    }

    // --- lists -------------------------------------------------------------
    const listScan = parseList(lines, numbers, index, ctx, parseBlocks);
    if (listScan) {
      nodes.push(listScan.list);
      index = listScan.next;
      continue;
    }

    // --- tables ------------------------------------------------------------
    if (line.includes('|')) {
      const tableScan = parseTable(lines, numbers, index, ctx, parseInline);
      if (tableScan) {
        nodes.push(tableScan.table);
        index = tableScan.next;
        continue;
      }
    }

    // --- raw HTML block (opt-in) ------------------------------------------
    if (ctx.options.sanitize.allowUnsafeHtml && isHtmlBlockStart(line)) {
      const startLine = at(index);
      const raw = [];
      while (index < lines.length && lines[index].trim() !== '') {
        raw.push(lines[index]);
        index += 1;
      }
      nodes.push(ast.htmlBlock(raw.join('\n'), startLine));
      continue;
    }

    // --- indented code block -----------------------------------------------
    const indented = scanIndentedCode(line);
    if (indented !== null && !startsParagraphContinuation(lines, index)) {
      const startLine = at(index);
      const collected = [indented];
      index += 1;
      while (index < lines.length) {
        const next = lines[index];
        if (next.trim() === '') {
          const lookahead = index + 1;
          if (lookahead < lines.length && scanIndentedCode(lines[lookahead]) !== null) {
            collected.push('');
            index += 1;
            continue;
          }
          break;
        }
        const content = scanIndentedCode(next);
        if (content === null) break;
        collected.push(content);
        index += 1;
      }
      while (collected.length > 0 && collected[collected.length - 1] === '') collected.pop();
      nodes.push(
        ast.codeBlock({ value: collected.join('\n'), language: null, fenced: false, meta: '', line: startLine }),
      );
      continue;
    }

    // --- paragraph (with setext heading support) -----------------------------
    const startLine = at(index);
    const paragraphLines = [];
    let setextLevel = null;
    while (index < lines.length) {
      const current = lines[index];
      if (current.trim() === '') break;

      if (paragraphLines.length > 0) {
        const underline = scanSetextUnderline(current);
        if (underline) {
          setextLevel = underline === 'level1' ? 1 : 2;
          index += 1;
          break;
        }
        if (isThematicBreak(current)) break;
        if (scanAtxHeading(current)) break;
        if (scanFenceOpen(current)) break;
        if (scanBlockquote(current) !== null) break;
        if (scanListMarker(current)) break;
        if (current.includes('|') && parseTable(lines, numbers, index, ctx, parseInline)) break;
        if (ctx.options.sanitize.allowUnsafeHtml && isHtmlBlockStart(current)) break;
      }

      paragraphLines.push(current);
      index += 1;
    }

    if (paragraphLines.length === 0) {
      index += 1;
      continue;
    }

    const text = paragraphLines.join('\n').trim();
    if (setextLevel) {
      nodes.push(ast.heading(setextLevel, parseInline(text, ctx), null, startLine));
    } else if (text !== '') {
      nodes.push(ast.paragraph(parseInline(text, ctx), startLine));
    }
  }

  return nodes;
}

/**
 * Indented code only starts a block when the previous line is not a paragraph;
 * otherwise the indentation is a paragraph continuation.
 *
 * @param {string[]} lines
 * @param {number} index
 * @returns {boolean}
 */
function startsParagraphContinuation(lines, index) {
  if (index === 0) return false;
  const previous = lines[index - 1];
  return previous.trim() !== '' && !isThematicBreak(previous) && scanAtxHeading(previous) === null;
}

/**
 * Remove up to `width` leading spaces from a line.
 *
 * @param {string} line
 * @param {number} width
 * @returns {string}
 */
function stripIndent(line, width) {
  let count = 0;
  let cursor = 0;
  while (cursor < line.length && count < width && line[cursor] === ' ') {
    cursor += 1;
    count += 1;
  }
  return line.slice(cursor);
}
