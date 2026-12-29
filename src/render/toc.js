/**
 * Heading id assignment and table of contents generation.
 *
 * Ids are assigned in a single pass over the tree using a {@link Slugger}, so
 * every `href` in the TOC is guaranteed to match the `id` it points at - even
 * when a document repeats the same heading text.
 */

import { BLOCK_TYPES, toText, walk } from '../ast.js';
import { createSlugger } from '../slug.js';
import { escapeAttribute, escapeHtml } from '../sanitize/escape.js';

/**
 * Assign a unique `id` to every heading in the tree.
 *
 * @param {any} root Document AST.
 * @param {{headingIds: boolean, headingIdPrefix: string}} options
 * @returns {any} The same tree, mutated in place.
 */
export function assignHeadingIds(root, options) {
  if (!options.headingIds) return root;
  const slugger = createSlugger({ prefix: options.headingIdPrefix });
  walk(root, (node) => {
    if (node.type === BLOCK_TYPES.heading) node.id = slugger.slugify(toText(node));
  });
  return root;
}

/**
 * @typedef {{level: number, text: string, slug: string, children: TocItem[]}} TocItem
 */

/**
 * Build the table of contents for a document.
 *
 * @param {any} root Document AST (ids must already be assigned).
 * @param {{toc: {minLevel: number, maxLevel: number}}} options
 * @returns {TocItem[]} Flat list of headings that fall inside the level window.
 */
export function buildToc(root, options) {
  /** @type {TocItem[]} */
  const items = [];
  const { minLevel, maxLevel } = options.toc;

  walk(root, (node) => {
    if (node.type !== BLOCK_TYPES.heading) return;
    if (node.level < minLevel || node.level > maxLevel) return;
    items.push({
      level: node.level,
      text: toText(node),
      slug: node.id ?? '',
      children: [],
    });
  });

  return nest(items);
}

/**
 * Nest a flat heading list according to its levels.
 *
 * @param {TocItem[]} items
 * @returns {TocItem[]} Roots of the nested tree.
 */
function nest(items) {
  /** @type {TocItem[]} */
  const roots = [];
  const stack = [];
  for (const item of items) {
    const entry = { ...item, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].level >= entry.level) stack.pop();
    if (stack.length === 0) roots.push(entry);
    else stack[stack.length - 1].children.push(entry);
    stack.push(entry);
  }
  return roots;
}

/**
 * Render a table of contents tree to HTML.
 *
 * @param {TocItem[]} items Nested TOC entries.
 * @param {{toc: {class: string, ordered: boolean, wrapper: string}}} options
 * @returns {string} HTML (empty string when there is nothing to list).
 */
export function renderToc(items, options) {
  if (!Array.isArray(items) || items.length === 0) return '';
  const list = renderList(items, options.toc.ordered, options);
  if (options.toc.wrapper === 'none') return list;
  const tag = options.toc.wrapper === 'div' ? 'div' : 'nav';
  return `<${tag} class="${escapeAttribute(options.toc.class)}">\n${list}\n</${tag}>`;
}

/**
 * @param {TocItem[]} items
 * @param {boolean} ordered
 * @param {object} options
 * @returns {string}
 */
function renderList(items, ordered, options) {
  const tag = ordered ? 'ol' : 'ul';
  const entries = items
    .map((item) => {
      const children = item.children.length > 0 ? `\n${renderList(item.children, ordered, options)}` : '';
      const href = `#${escapeAttribute(item.slug)}`;
      return `<li><a href="${href}">${escapeHtml(item.text)}</a>${children}</li>`;
    })
    .join('\n');
  return `<${tag}>\n${entries}\n</${tag}>`;
}
