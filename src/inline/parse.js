/**
 * Inline (span level) parser.
 *
 * The parser first flattens the source into a list of nodes and delimiter
 * markers, then runs a delimiter-stack pass that turns `*`, `_` and `~~` runs
 * into emphasis/strong/strikethrough nodes.  Links and images are resolved
 * while scanning because their destinations must be sanitised before any
 * child content is emitted.
 */

import * as ast from '../ast.js';
import { sanitizeUrl } from '../sanitize/escape.js';
import {
  scanAutolink,
  scanBacktickRun,
  scanBareAutolink,
  scanCodeSpan,
  scanDelimiter,
  scanDestination,
  scanHtmlInline,
  scanTitle,
  resolveEscapes,
} from './scan.js';

const DELIMITER_CHARS = ['*', '_', '~'];

/**
 * Parse a block's inline content.
 *
 * @param {string} source Text with line breaks already normalised to `\n`.
 * @param {{options: object, references?: Map<string, {url: string, title: string|null}>}} ctx
 * @returns {unknown[]} Inline nodes.
 */
export function parseInline(source, ctx) {
  if (typeof source !== 'string' || source === '') return [];
  const options = ctx.options;
  const references = ctx.references ?? new Map();

  /** @type {any[]} */
  const nodes = [];
  let buffer = '';
  let index = 0;

  const flush = () => {
    if (buffer !== '') {
      nodes.push(ast.text(buffer));
      buffer = '';
    }
  };

  while (index < source.length) {
    const ch = source[index];

    // --- backslash escapes and hard breaks ------------------------------
    if (ch === '\\') {
      const next = source[index + 1];
      if (next === '\n') {
        flush();
        nodes.push(ast.hardbreak());
        index += 2;
        continue;
      }
      if (next !== undefined && /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/.test(next)) {
        buffer += next;
        index += 2;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    // --- line breaks ----------------------------------------------------
    if (ch === '\n') {
      const before = source.slice(0, index);
      const trailingSpaces = /\ {2,}$/.test(before);
      buffer = buffer.replace(/[ \t]+$/, '');
      if (trailingSpaces) {
        flush();
        nodes.push(ast.hardbreak());
      } else {
        flush();
        nodes.push(options.breaks ? ast.hardbreak() : ast.softbreak());
      }
      index += 1;
      // Skip the indentation of the following line inside a paragraph.
      while (index < source.length && (source[index] === ' ' || source[index] === '\t')) index += 1;
      continue;
    }

    // --- code spans -----------------------------------------------------
    if (ch === '`') {
      const run = scanBacktickRun(source, index);
      const span = scanCodeSpan(source, run.end, run.length);
      if (span) {
        flush();
        nodes.push(ast.inlineCode(span.value));
        index = span.end;
        continue;
      }
      buffer += source.slice(index, run.end);
      index = run.end;
      continue;
    }

    // --- images and links ----------------------------------------------
    if (ch === '!' && source[index + 1] === '[') {
      const linkNode = scanLink(source, index + 1, ctx, references, true);
      if (linkNode) {
        flush();
        nodes.push(linkNode.node);
        index = linkNode.end;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }
    if (ch === '[') {
      const linkNode = scanLink(source, index, ctx, references, false);
      if (linkNode) {
        flush();
        nodes.push(linkNode.node);
        index = linkNode.end;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    // --- autolinks and inline HTML --------------------------------------
    if (ch === '<') {
      const autolink = scanAutolink(source, index);
      if (autolink) {
        const safe = sanitizeUrl(autolink.url, options.sanitize);
        flush();
        if (safe) {
          nodes.push(ast.autolink({ url: safe, text: autolink.text }));
        } else {
          nodes.push(ast.text(autolink.text));
        }
        index = autolink.end;
        continue;
      }
      if (options.sanitize.allowUnsafeHtml) {
        const html = scanHtmlInline(source, index);
        if (html) {
          flush();
          nodes.push(ast.htmlInline(html.value));
          index = html.end;
          continue;
        }
      }
      buffer += ch;
      index += 1;
      continue;
    }

    // --- GFM bare autolinks ---------------------------------------------
    if (options.gfm.autolinks && (ch === 'h' || ch === 'H' || ch === 'w' || ch === 'W')) {
      const previous = index > 0 ? source[index - 1] : '';
      if (previous === '' || /[^\w]/.test(previous)) {
        const bare = scanBareAutolink(source, index);
        if (bare) {
          const safe = sanitizeUrl(bare.url, options.sanitize);
          if (safe) {
            flush();
            nodes.push(ast.autolink({ url: safe, text: bare.url }));
            index = bare.end;
            continue;
          }
        }
      }
    }

    // --- emphasis / strikethrough delimiters -----------------------------
    if (DELIMITER_CHARS.includes(ch)) {
      if (ch === '~' && !options.gfm.strikethrough) {
        buffer += ch;
        index += 1;
        continue;
      }
      const delimiter = scanDelimiter(source, index, DELIMITER_CHARS);
      if (delimiter) {
        flush();
        nodes.push({
          type: 'delim',
          char: delimiter.char,
          length: delimiter.length,
          canOpen: delimiter.canOpen,
          canClose: delimiter.canClose,
        });
        index = delimiter.end;
        continue;
      }
      buffer += ch;
      index += 1;
      continue;
    }

    buffer += ch;
    index += 1;
  }

  flush();
  return processDelimiters(nodes);
}

/**
 * Attempt to scan an inline link or image starting at the `[` index.
 *
 * @param {string} source
 * @param {number} start Index of `[`.
 * @param {{options: object}} ctx
 * @param {Map<string, {url: string, title: string|null}>} references
 * @param {boolean} isImage
 * @returns {{node: any, end: number}|null}
 */
function scanLink(source, start, ctx, references, isImage) {
  const options = ctx.options;
  const closeBracket = findClosingBracket(source, start);
  if (closeBracket === -1) return null;

  const rawLabel = source.slice(start + 1, closeBracket);
  const after = closeBracket + 1;

  // Links may not nest: when the label already contains a complete inline
  // link (an image, `![alt](url)`, is not a link and stays allowed), the
  // inner link wins and this bracket stays literal text.
  if (/(?<!!)\[[^\]\n]*\]\s*\(/.test(rawLabel)) return null;

  let url = '';
  let title = null;
  let end = -1;

  if (source[after] === '(') {
    const destination = scanDestination(source, after + 1);
    if (destination) {
      let cursor = destination.end;
      while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
      const titleScan = cursor < source.length ? scanTitle(source, cursor) : null;
      if (titleScan) {
        cursor = titleScan.end;
        while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
        title = resolveEscapes(titleScan.title);
      }
      if (source[cursor] === ')') {
        url = resolveEscapes(destination.url);
        end = cursor + 1;
      }
    }
    if (end === -1) {
      // Malformed inline destination: treat the brackets as literal text.
      return null;
    }
  } else if (source[after] === '[' || (source[after] === undefined && false)) {
    const refClose = findClosingBracket(source, after);
    if (refClose === -1) return null;
    const explicit = source.slice(after + 1, refClose).trim();
    const key = (explicit || rawLabel).replace(/\s+/g, ' ').toLowerCase();
    const reference = references.get(key);
    if (!reference) return null;
    url = reference.url;
    title = reference.title;
    end = refClose + 1;
  } else {
    const key = rawLabel.replace(/\s+/g, ' ').toLowerCase();
    const reference = references.get(key);
    if (!reference) return null;
    url = reference.url;
    title = reference.title;
    end = after;
  }

  // The raw destination is kept in the tree so linters can report unsafe
  // schemes; the renderer re-checks every URL before emitting it.
  const rawUrl = url;
  const children = isImage ? [] : parseInline(rawLabel, { ...ctx, insideLink: true });

  if (isImage) {
    const alt = extractText(rawLabel);
    return { node: ast.image({ url: rawUrl, title, alt }), end };
  }
  if (ctx.insideLink) return { node: ast.text(source.slice(start, end)), end };
  return { node: ast.link({ url: rawUrl, title, children }), end };
}

/**
 * Find the index of the `]` that closes the bracket opened at `start`,
 * skipping nested brackets of equal type.
 *
 * @param {string} source
 * @param {number} start
 * @returns {number} Index of `]` or `-1`.
 */
function findClosingBracket(source, start) {
  let depth = 0;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[') depth += 1;
    if (ch === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Walk the delimiter list and build emphasis nodes.
 *
 * @param {any[]} nodes Flat list produced by {@link parseInline}.
 * @returns {any[]} Nodes with every resolvable delimiter replaced.
 */
function processDelimiters(nodes) {
  /** @type {any[]} */
  const openStack = [];
  let index = 0;

  while (index < nodes.length) {
    const current = nodes[index];
    if (current.type !== 'delim') {
      index += 1;
      continue;
    }

    if (current.canClose && current.length > 0) {
      let matchAt = openStack.length - 1;
      while (matchAt >= 0) {
        const candidate = openStack[matchAt];
        const usable =
          candidate.char === current.char &&
          candidate.canOpen &&
          candidate.length > 0 &&
          nodes.includes(candidate);
        if (usable) break;
        matchAt -= 1;
      }

      if (matchAt >= 0) {
        const opener = openStack[matchAt];
        const use = current.char === '~' ? 2 : opener.length >= 2 && current.length >= 2 ? 2 : 1;
        wrapEmphasis(nodes, opener, current, use);
        opener.length -= use;
        current.length -= use;

        if (opener.length === 0) {
          const openerIndex = nodes.indexOf(opener);
          if (openerIndex !== -1) nodes.splice(openerIndex, 1);
          openStack.splice(matchAt, 1);
        }
        if (current.length === 0) {
          const closerIndex = nodes.indexOf(current);
          if (closerIndex !== -1) nodes.splice(closerIndex, 1);
          continue; // re-evaluate position; another opener may still match
        }
        // Removing a consumed opener shifts the closer one slot to the left.
        index = nodes.indexOf(current);
        continue;
      }
    }

    if (current.canOpen && current.length > 0) {
      openStack.push(current);
    } else if (current.length > 0) {
      nodes.splice(index, 1, ...literalDelimiterNodes(current));
      continue;
    } else {
      nodes.splice(index, 1);
      continue;
    }
    index += 1;
  }

  // Anything left unconsumed is emitted verbatim.
  const result = [];
  for (const node of nodes) {
    if (node.type === 'delim') result.push(...literalDelimiterNodes(node));
    else result.push(node);
  }
  return result;
}

/**
 * Replace the span between `opener` and `closer` with a single emphasis node.
 *
 * @param {any[]} nodes
 * @param {any} opener
 * @param {any} closer
 * @param {number} use Number of delimiter characters consumed (1 or 2).
 */
function wrapEmphasis(nodes, opener, closer, use) {
  const openerIndex = nodes.indexOf(opener);
  const closerIndex = nodes.indexOf(closer);
  if (openerIndex === -1 || closerIndex === -1 || closerIndex <= openerIndex) return;

  const inner = nodes.slice(openerIndex + 1, closerIndex);
  let wrapped;
  if (opener.char === '~') {
    wrapped = ast.strikethrough(inner);
  } else if (use === 2) {
    wrapped = ast.strong(inner);
  } else {
    wrapped = ast.emphasis(inner);
  }
  nodes.splice(openerIndex + 1, closerIndex - openerIndex - 1, wrapped);
}

/**
 * @param {{char: string, length: number}} delimiter
 * @returns {any[]}
 */
function literalDelimiterNodes(delimiter) {
  const literal = delimiter.char.repeat(delimiter.length);
  return delimiter.length > 0 ? [ast.text(literal)] : [];
}

/**
 * Render inline source to plain text (image alt text, link labels).
 *
 * @param {string} source
 * @returns {string}
 */
function extractText(source) {
  return source
    .replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, '$1')
    .replace(/[*_~`]/g, '');
}
