/**
 * AST to Markdown serializer.
 *
 * `stringifyMarkdown` turns a tree produced by {@link parseMarkdown} back into
 * Markdown source.  The output is not byte-identical to the input (Markdown
 * has many equivalent spellings) but it is semantically equivalent: parsing
 * the serialized form again yields an equivalent tree.  This powers
 * normalisation ("tidy this document") and makes round-trip testing possible.
 */

import { BLOCK_TYPES, INLINE_TYPES, toText } from './ast.js';
import { MarkdownError } from './errors.js';

const ESCAPABLE = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

/**
 * Serialize a document tree back to Markdown.
 *
 * @param {any} tree Document node produced by `parseMarkdown`.
 * @param {object} [options] Serialisation options:
 *   - `headingStyle`: `'atx'` (default) or `'setext'` for h1/h2
 *   - `listMarker`: `'-'` (default), `'+'` or `'*'`
 *   - `fence`: fence character, default `` ` ``
 *   - `inlineBreaks`: render hard breaks as two trailing spaces (default true)
 * @returns {string} Markdown source ending with a single newline (or '' for an empty document).
 * @throws {MarkdownError} When `tree` is not a document node.
 */
export function stringifyMarkdown(tree, options = {}) {
  if (!tree || tree.type !== BLOCK_TYPES.document) {
    throw new MarkdownError('stringifyMarkdown expects a document node', { code: 'INVALID_OPTION' });
  }
  const config = {
    headingStyle: options.headingStyle ?? 'atx',
    listMarker: options.listMarker ?? '-',
    fence: options.fence ?? '`',
    inlineBreaks: options.inlineBreaks !== false,
    ...(options.indent ? { indent: options.indent } : {}),
  };
  if (config.headingStyle !== 'atx' && config.headingStyle !== 'setext') {
    throw new MarkdownError(`Unknown headingStyle: ${config.headingStyle}`, { code: 'INVALID_OPTION' });
  }
  if (!['-', '+', '*'].includes(config.listMarker)) {
    throw new MarkdownError(`Unknown listMarker: ${config.listMarker}`, { code: 'INVALID_OPTION' });
  }

  const blocks = (tree.children ?? []).map((child) => serializeBlock(child, config, 0));
  const output = blocks.filter((b) => b !== '').join('\n\n');
  return output === '' ? '' : `${output}\n`;
}

/**
 * @param {any} node
 * @param {object} config
 * @param {number} depth Current list nesting depth (drives indentation).
 * @returns {string}
 */
function serializeBlock(node, config, depth) {
  switch (node.type) {
    case BLOCK_TYPES.heading:
      return serializeHeading(node, config);

    case BLOCK_TYPES.paragraph:
      return serializeInline(node.children, config);

    case BLOCK_TYPES.blockquote: {
      const inner = (node.children ?? [])
        .map((child) => serializeBlock(child, config, depth))
        .filter((b) => b !== '')
        .join('\n\n');
      if (inner === '') return '';
      return inner
        .split('\n')
        .map((line) => (line === '' ? '>' : `> ${line}`))
        .join('\n');
    }

    case BLOCK_TYPES.list:
      return serializeList(node, config, depth);

    case BLOCK_TYPES.listItem:
      return serializeListItem(node, config, depth, '-', 1);

    case BLOCK_TYPES.codeBlock:
      return serializeCodeBlock(node, config);

    case BLOCK_TYPES.thematicBreak:
      return '---';

    case BLOCK_TYPES.table:
      return serializeTable(node, config);

    case BLOCK_TYPES.htmlBlock:
      return node.value ?? '';

    default:
      throw new MarkdownError(`Cannot serialize node type: ${String(node.type)}`);
  }
}

/**
 * @param {any} node
 * @param {object} config
 * @returns {string}
 */
function serializeHeading(node, config) {
  const text = serializeInline(node.children, config) || '';
  if (config.headingStyle === 'setext' && node.level <= 2 && text !== '' && !text.includes('\n')) {
    const marker = node.level === 1 ? '=' : '-';
    return `${text}\n${marker.repeat(Math.max(3, text.length))}`;
  }
  const hashes = '#'.repeat(Math.min(6, Math.max(1, node.level)));
  return text === '' ? hashes : `${hashes} ${text}`;
}

/**
 * @param {any} node
 * @param {object} config
 * @returns {string}
 */
function serializeList(node, config, depth) {
  const marker = node.ordered ? '.' : config.listMarker;
  const start = node.ordered && Number.isInteger(node.start) && node.start !== 1 ? node.start : null;
  const lines = [];
  let counter = start ?? 1;
  for (const item of node.items ?? []) {
    const rendered = serializeListItem(item, config, depth, marker, counter, node.tight);
    lines.push(rendered);
    counter += 1;
  }
  // Tight lists use a single newline between items; loose lists need a blank
  // line so the re-parsed document stays loose.
  return lines.join(node.tight ? '\n' : '\n\n');
}

/**
 * @param {any} item
 * @param {object} config
 * @param {number} depth
 * @param {string} marker `-`, `+`, `*` or `.`
 * @param {number} number Current ordered-list number.
 * @param {boolean} [tight]
 * @returns {string}
 */
function serializeListItem(item, config, depth, marker, number, tight = true) {
  const indent = config.indent ?? '  ';
  const pad = indent.repeat(depth);
  const bullet = marker === '.' || marker === ')' ? `${number}${marker} ` : `${marker} `;

  const children = item.children ?? [];
  if (children.length === 0) {
    return `${pad}${bullet}`.trimEnd();
  }

  const checkbox =
    item.checked === null || item.checked === undefined
      ? ''
      : item.checked
        ? '[x] '
        : '[ ] ';

  const parts = children.map((child) => serializeBlock(child, config, depth + 1));
  const first = parts[0] ?? '';
  const expectedIndent = indent.repeat(depth + 1);
  const subsequent = parts
    .slice(1)
    .map((part) =>
      part
        .split('\n')
        .map((line) => {
          if (line === '') return '';
          // Nested lists already carry their own indentation; paragraphs do not.
          return line.startsWith(expectedIndent) ? line : `${expectedIndent}${line}`;
        })
        .join('\n'),
    )
    .join('\n\n');

  const head = `${pad}${bullet}${checkbox}${first}`;
  const separator = tight ? '\n' : '\n\n';
  return subsequent === '' ? head : `${head}${separator}${subsequent}`;
}

/**
 * @param {any} node
 * @param {object} config
 * @returns {string}
 */
function serializeCodeBlock(node, config) {
  const fenceChar = config.fence;
  const fenceLength = Math.max(3, longestRun(node.value ?? '', fenceChar) + 1);
  const fence = fenceChar.repeat(fenceLength);
  const language = node.language ?? '';
  if (!node.fenced) {
    // Indented style: four spaces per line.
    return (node.value ?? '')
      .split('\n')
      .map((line) => (line === '' ? '' : `    ${line}`))
      .join('\n');
  }
  return `${fence}${language}\n${node.value ?? ''}\n${fence}`;
}

/**
 * @param {any} node
 * @param {object} config
 * @returns {string}
 */
function serializeTable(node, config) {
  const header = node.header?.cells ?? [];
  const rows = (node.rows ?? []).map((row) => row.cells ?? []);
  const columnCount = Math.max(header.length, ...rows.map((r) => r.length), 0);
  if (columnCount === 0) return '';

  const cellText = (cells) =>
    Array.from({ length: columnCount }, (_, i) => escapePipes(serializeInline(cells[i]?.children ?? [], config)));

  const alignments = node.align ?? [];
  const delimiter = Array.from({ length: columnCount }, (_, i) => {
    const align = alignments[i];
    if (align === 'left') return ':---';
    if (align === 'right') return '---:';
    if (align === 'center') return ':---:';
    return '---';
  });

  const lines = [`| ${cellText(header).join(' | ')} |`, `| ${delimiter.join(' | ')} |`];
  for (const row of rows) lines.push(`| ${cellText(row).join(' | ')} |`);
  return lines.join('\n');
}

/**
 * Serialize an inline children array.
 *
 * @param {any[]} children
 * @param {object} config
 * @returns {string}
 */
function serializeInline(children, config) {
  if (!Array.isArray(children)) return '';
  return children.map((child) => serializeInlineNode(child, config)).join('');
}

/**
 * @param {any} node
 * @param {object} config
 * @returns {string}
 */
function serializeInlineNode(node, config) {
  switch (node.type) {
    case INLINE_TYPES.text:
      return escapeText(node.value ?? '');

    case INLINE_TYPES.emphasis:
      return `*${serializeInline(node.children, config)}*`;

    case INLINE_TYPES.strong:
      return `**${serializeInline(node.children, config)}**`;

    case INLINE_TYPES.strikethrough:
      return `~~${serializeInline(node.children, config)}~~`;

    case INLINE_TYPES.inlineCode:
      return wrapCodeSpan(node.value ?? '');

    case INLINE_TYPES.link: {
      const inner = serializeInline(node.children, config);
      const title = node.title ? ` "${node.title.replace(/"/g, '\\"')}"` : '';
      return `[${inner}](${node.url}${title})`;
    }

    case INLINE_TYPES.image: {
      const title = node.title ? ` "${node.title.replace(/"/g, '\\"')}"` : '';
      return `![${node.alt ?? ''}](${node.url}${title})`;
    }

    case INLINE_TYPES.autolink:
      return node.url === node.text ? `<${node.url}>` : `[${node.text}](${node.url})`;

    case INLINE_TYPES.softbreak:
      return '\n';

    case INLINE_TYPES.hardbreak:
      return config.inlineBreaks ? '  \n' : '\\\n';

    case INLINE_TYPES.htmlInline:
      return node.value ?? '';

    default:
      throw new MarkdownError(`Cannot serialize inline node type: ${String(node.type)}`);
  }
}

/**
 * Escape characters that would otherwise start inline syntax.
 *
 * @param {string} text
 * @returns {string}
 */
function escapeText(text) {
  return text.replace(/([\\`*_[\]<>])/g, (ch) => `\\${ch}`).replace(/(?<=[^\s])!(?=\[)/g, '\\!');
}

/**
 * Wrap inline code, choosing a fence longer than any run inside the content.
 *
 * @param {string} code
 * @returns {string}
 */
function wrapCodeSpan(code) {
  const runs = code.match(/`+/g) ?? [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  const fence = '`'.repeat(longest + 1);
  const padded = code.startsWith('`') || code.endsWith('`') || code === '' ? ` ${code} ` : code;
  return `${fence}${padded}${fence}`;
}

/**
 * Escape pipes inside table cells.
 *
 * @param {string} text
 * @returns {string}
 */
function escapePipes(text) {
  return text.replace(/\|/g, '\\|');
}

/**
 * @param {string} value
 * @param {string} char
 * @returns {number} Length of the longest run of `char` in `value`.
 */
function longestRun(value, char) {
  let max = 0;
  let current = 0;
  for (const ch of value) {
    if (ch === char) {
      current += 1;
      max = Math.max(max, current);
    } else {
      current = 0;
    }
  }
  return max;
}

/** Re-exported so callers can detect what they are serializing. */
export { toText };
