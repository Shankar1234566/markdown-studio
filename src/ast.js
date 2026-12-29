/**
 * Abstract syntax tree definitions.
 *
 * The parser produces a plain, serialisable tree of nodes; rendering is a
 * separate pass.  Keeping parsing and rendering apart makes it possible to
 * inspect or transform a document (see {@link walk}) before HTML is produced.
 */

/** Block-level node types. */
export const BLOCK_TYPES = Object.freeze({
  document: 'document',
  heading: 'heading',
  paragraph: 'paragraph',
  blockquote: 'blockquote',
  list: 'list',
  listItem: 'listItem',
  codeBlock: 'codeBlock',
  thematicBreak: 'thematicBreak',
  table: 'table',
  tableRow: 'tableRow',
  tableCell: 'tableCell',
  htmlBlock: 'htmlBlock',
});

/** Inline node types. */
export const INLINE_TYPES = Object.freeze({
  text: 'text',
  emphasis: 'emphasis',
  strong: 'strong',
  strikethrough: 'strikethrough',
  inlineCode: 'inlineCode',
  link: 'link',
  image: 'image',
  autolink: 'autolink',
  softbreak: 'softbreak',
  hardbreak: 'hardbreak',
  htmlInline: 'htmlInline',
});

const ALL_TYPES = new Set([...Object.values(BLOCK_TYPES), ...Object.values(INLINE_TYPES)]);

/**
 * @param {string} type
 * @param {Record<string, unknown>} [props]
 * @returns {{type: string} & Record<string, unknown>}
 */
function node(type, props = {}) {
  return { type, ...props };
}

/** @returns {{type: string, children: unknown[]}} */
export function document(children = []) {
  return node(BLOCK_TYPES.document, { children });
}

/**
 * @param {number} level 1-6
 * @param {unknown[]} children
 * @param {string|null} [id]
 * @param {number|null} [line] 1-based source line
 */
export function heading(level, children, id = null, line = null) {
  return node(BLOCK_TYPES.heading, { level, children, id, line });
}

/**
 * @param {unknown[]} children
 * @param {number|null} [line]
 */
export function paragraph(children, line = null) {
  return node(BLOCK_TYPES.paragraph, { children, line });
}

/**
 * @param {unknown[]} children
 * @param {number|null} [line]
 */
export function blockquote(children, line = null) {
  return node(BLOCK_TYPES.blockquote, { children, line });
}

/**
 * @param {{ordered: boolean, start: number, tight: boolean, items: unknown[]}} props
 */
export function list(props) {
  return node(BLOCK_TYPES.list, props);
}

/**
 * @param {unknown[]} children
 * @param {boolean|null} checked `true`/`false` for task items, `null` otherwise
 */
export function listItem(children, checked = null) {
  return node(BLOCK_TYPES.listItem, { children, checked });
}

/**
 * @param {{value: string, language: string|null, fenced: boolean, meta?: string}} props
 */
export function codeBlock(props) {
  return node(BLOCK_TYPES.codeBlock, props);
}

export function thematicBreak(line = null) {
  return node(BLOCK_TYPES.thematicBreak, { line });
}

/**
 * @param {{header: unknown, rows: unknown[], align: (string|null)[], line?: number}} props
 */
export function table(props) {
  return node(BLOCK_TYPES.table, props);
}

/** @param {unknown[]} cells */
export function tableRow(cells) {
  return node(BLOCK_TYPES.tableRow, { cells });
}

/**
 * @param {unknown[]} children
 * @param {'left'|'center'|'right'|null} align
 */
export function tableCell(children, align = null) {
  return node(BLOCK_TYPES.tableCell, { children, align });
}

/**
 * @param {string} value Raw source text of the block.
 * @param {number|null} [line]
 */
export function htmlBlock(value, line = null) {
  return node(BLOCK_TYPES.htmlBlock, { value, line });
}

/** @param {string} value */
export function text(value) {
  return node(INLINE_TYPES.text, { value });
}

/** @param {unknown[]} children */
export function emphasis(children) {
  return node(INLINE_TYPES.emphasis, { children });
}

/** @param {unknown[]} children */
export function strong(children) {
  return node(INLINE_TYPES.strong, { children });
}

/** @param {unknown[]} children */
export function strikethrough(children) {
  return node(INLINE_TYPES.strikethrough, { children });
}

/** @param {string} value */
export function inlineCode(value) {
  return node(INLINE_TYPES.inlineCode, { value });
}

/**
 * @param {{url: string, title: string|null, children: unknown[]}} props
 */
export function link(props) {
  return node(INLINE_TYPES.link, props);
}

/**
 * @param {{url: string, title: string|null, alt: string}} props
 */
export function image(props) {
  return node(INLINE_TYPES.image, props);
}

/** @param {{url: string, text: string}} props */
export function autolink(props) {
  return node(INLINE_TYPES.autolink, props);
}

export function softbreak() {
  return node(INLINE_TYPES.softbreak);
}

export function hardbreak() {
  return node(INLINE_TYPES.hardbreak);
}

/** @param {string} value Raw inline HTML source. */
export function htmlInline(value) {
  return node(INLINE_TYPES.htmlInline, { value });
}

/**
 * @param {string} type
 * @returns {boolean}
 */
export function isBlockType(type) {
  return ALL_TYPES.has(type) && !Object.values(INLINE_TYPES).includes(type);
}

/**
 * @param {string} type
 * @returns {boolean}
 */
export function isInlineType(type) {
  return Object.values(INLINE_TYPES).includes(type);
}

/**
 * Depth-first traversal over every node in a tree.
 *
 * The callback may return `false` to skip a node's children, which is useful
 * when walking only top-level blocks or when a subtree is being rewritten.
 *
 * @param {any} root Node to start from.
 * @param {(current: any, parent: any|null) => boolean|void} visitor
 * @param {any} [parent]
 */
export function walk(root, visitor, parent = null) {
  if (!root || typeof root !== 'object') return;
  const result = visitor(root, parent);
  if (result === false) return;
  if (Array.isArray(root.children)) {
    for (const child of root.children) walk(child, visitor, root);
  }
  if (root.type === BLOCK_TYPES.list && Array.isArray(root.items)) {
    for (const item of root.items) walk(item, visitor, root);
  }
  if (root.type === BLOCK_TYPES.table) {
    walk(root.header, visitor, root);
    for (const row of root.rows) walk(row, visitor, root);
  }
  if (root.type === BLOCK_TYPES.tableRow) {
    for (const cell of root.cells) walk(cell, visitor, root);
  }
}

/**
 * Collect plain text from an inline subtree (used for `alt` text and slugs).
 *
 * @param {any} root
 * @returns {string}
 */
export function toText(root) {
  let out = '';
  walk(root, (current) => {
    if (current.type === INLINE_TYPES.text || current.type === INLINE_TYPES.inlineCode) {
      out += current.value;
    } else if (current.type === INLINE_TYPES.autolink) {
      out += current.text;
    } else if (current.type === BLOCK_TYPES.heading || current.type === BLOCK_TYPES.paragraph) {
      /* keep walking children */
    }
  });
  return out;
}
