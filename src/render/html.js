/**
 * AST to HTML renderer.
 *
 * Rendering is a pure function of the tree plus the resolved options.  Every
 * string that originated in the document is escaped here (defence in depth:
 * the parser already sanitised URLs and dropped unsafe markup).
 */

import { escapeAttribute, escapeCode, escapeHtml, isSafeUrl, normalizeLanguage, sanitizeUrl } from '../sanitize/escape.js';
import { highlight } from '../highlight.js';
import { BLOCK_TYPES, INLINE_TYPES } from '../ast.js';

/**
 * Render a document node to an HTML string.
 *
 * @param {any} root Document AST (heading ids must already be assigned).
 * @param {object} options Normalised options.
 * @returns {string} HTML source.
 */
export function renderHtml(root, options) {
  const parts = renderChildren(root, options);
  return parts.join('\n');
}

/**
 * @param {{children?: any[]}} parent
 * @param {object} options
 * @returns {string[]}
 */
function renderChildren(parent, options) {
  if (!Array.isArray(parent.children)) return [];
  return parent.children.map((child) => renderNode(child, options)).filter((s) => s !== '');
}

/**
 * @param {any} node
 * @param {object} options
 * @returns {string}
 */
function renderNode(node, options) {
  switch (node.type) {
    case BLOCK_TYPES.document:
      return renderChildren(node, options).join('\n');

    case BLOCK_TYPES.heading: {
      const level = node.level;
      const id = node.id && options.headingIds ? ` id="${escapeAttribute(node.id)}"` : '';
      return `<h${level}${id}>${renderChildren(node, options).join('')}</h${level}>`;
    }

    case BLOCK_TYPES.paragraph:
      return `<p>${renderChildren(node, options).join('')}</p>`;

    case BLOCK_TYPES.blockquote: {
      const inner = renderChildren(node, options).join('\n');
      return inner ? `<blockquote>\n${inner}\n</blockquote>` : '<blockquote></blockquote>';
    }

    case BLOCK_TYPES.list:
      return renderList(node, options);

    case BLOCK_TYPES.listItem:
      return renderListItem(node, options);

    case BLOCK_TYPES.codeBlock:
      return renderCodeBlock(node, options);

    case BLOCK_TYPES.thematicBreak:
      return '<hr />';

    case BLOCK_TYPES.table:
      return renderTable(node, options);

    case BLOCK_TYPES.htmlBlock:
      return node.value;

    case INLINE_TYPES.text:
      return escapeHtml(node.value);

    case INLINE_TYPES.emphasis:
      return `<em>${renderChildren(node, options).join('')}</em>`;

    case INLINE_TYPES.strong:
      return `<strong>${renderChildren(node, options).join('')}</strong>`;

    case INLINE_TYPES.strikethrough:
      return `<del>${renderChildren(node, options).join('')}</del>`;

    case INLINE_TYPES.inlineCode:
      return `<code>${escapeCode(node.value)}</code>`;

    case INLINE_TYPES.link: {
      // Empty destinations are legal CommonMark (`[text]()`); unsafe schemes
      // are dropped here so the anchor never renders.
      const rawUrl = typeof node.url === 'string' ? node.url : '';
      const safe = rawUrl === '' || isSafeUrl(rawUrl, options.sanitize);
      if (!safe) return renderChildren(node, options).join('');
      const href = rawUrl === '' ? '' : sanitizeUrl(rawUrl, options.sanitize);
      const title = node.title ? ` title="${escapeAttribute(node.title)}"` : '';
      return `<a href="${escapeAttribute(href)}"${title}>${renderChildren(node, options).join('')}</a>`;
    }

    case INLINE_TYPES.image: {
      const rawUrl = typeof node.url === 'string' ? node.url : '';
      const safe = rawUrl === '' || isSafeUrl(rawUrl, options.sanitize);
      if (!safe) return escapeHtml(node.alt);
      const src = rawUrl === '' ? '' : sanitizeUrl(rawUrl, options.sanitize);
      const title = node.title ? ` title="${escapeAttribute(node.title)}"` : '';
      return `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(node.alt)}"${title} />`;
    }

    case INLINE_TYPES.autolink: {
      const href = sanitizeUrl(node.url, options.sanitize);
      if (!href) return escapeHtml(node.text);
      return `<a href="${escapeAttribute(href)}">${escapeHtml(node.text)}</a>`;
    }

    case INLINE_TYPES.softbreak:
      return options.breaks ? '<br />\n' : '\n';

    case INLINE_TYPES.hardbreak:
      return '<br />\n';

    case INLINE_TYPES.htmlInline:
      return node.value;

    default:
      throw new TypeError(`Unknown node type: ${String(node.type)}`);
  }
}

/**
 * @param {any} node List node.
 * @param {object} options
 * @returns {string}
 */
function renderList(node, options) {
  const tag = node.ordered ? 'ol' : 'ul';
  const start = node.ordered && Number.isInteger(node.start) && node.start !== 1 ? ` start="${node.start}"` : '';
  const items = node.items.map((item) => renderListItem(item, options, node.tight)).join('\n');
  return `<${tag}${start}>\n${items}\n</${tag}>`;
}

/**
 * @param {any} node List item node.
 * @param {object} options
 * @param {boolean} [tight] Items of a tight list drop their paragraph wrapper.
 * @returns {string}
 */
function renderListItem(node, options, tight = false) {
  const checkbox =
    node.checked === null || node.checked === undefined
      ? ''
      : `<input type="checkbox" disabled${node.checked ? ' checked' : ''} /> `;

  let inner;
  if (tight) {
    inner = node.children
      .map((child) =>
        child.type === BLOCK_TYPES.paragraph
          ? renderChildren(child, options).join('')
          : renderNode(child, options),
      )
      .join('\n');
  } else {
    inner = renderChildren(node, options).join('\n');
  }

  if (checkbox) {
    const stripped = inner.startsWith('<p>') && inner.endsWith('</p>')
      ? inner.slice(3, -4)
      : inner;
    return `<li class="task-list-item">${checkbox}${stripped}</li>`;
  }
  return `<li>${inner}</li>`;
}

/**
 * @param {any} node Code block node.
 * @param {object} options
 * @returns {string}
 */
function renderCodeBlock(node, options) {
  const language = normalizeLanguage(node.language);
  const className = language ? ` class="${escapeAttribute(options.code.languagePrefix + language)}"` : '';
  let body;
  if (options.code.highlight && language) {
    body = highlight(node.value, language);
  } else {
    body = escapeCode(node.value);
  }
  return `<pre><code${className}>${body}</code></pre>`;
}

/**
 * @param {any} node Table node.
 * @param {object} options
 * @returns {string}
 */
function renderTable(node, options) {
  const headerCells = node.header.cells
    .map((cell) => `<th${alignAttribute(cell)}>${renderChildren(cell, options).join('')}</th>`)
    .join('');
  const bodyRows = node.rows
    .map((row) => {
      const cells = row.cells
        .map((cell) => `<td${alignAttribute(cell)}>${renderChildren(cell, options).join('')}</td>`)
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');
  return `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

/**
 * @param {{align: string|null}} cell
 * @returns {string}
 */
function alignAttribute(cell) {
  return cell.align ? ` style="text-align: ${cell.align}"` : '';
}
