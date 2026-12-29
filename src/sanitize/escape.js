/**
 * Output encoding and URL sanitisation helpers.
 *
 * Markdown is frequently fed untrusted input (README files, issue comments,
 * user supplied notes).  Every string that reaches the generated HTML goes
 * through one of the escapers below, and every URL is checked against an
 * allow-list of schemes before it is emitted into an `href`/`src` attribute.
 */

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

const HTML_ENTITY_RE = /[&<>"'`]/g;

/** C0 controls, DEL, NEL, LS and PS - never valid inside a URL. */
const UNSAFE_URL_RE = new RegExp(
  `[${String.fromCharCode(0)}-${String.fromCharCode(31)}${String.fromCharCode(127)}-  ]`,
);

/** Schemes that are always considered safe to emit in a link. */
export const DEFAULT_SAFE_SCHEMES = Object.freeze(['http', 'https', 'mailto']);

/**
 * Escape a string for safe use as HTML character data (element text).
 *
 * Ampersand is escaped first so existing entities are not double processed
 * beyond a single pass, and `<`, `>`, quotes and backticks are escaped so the
 * result cannot break out of a surrounding attribute either.
 *
 * @param {unknown} value
 * @returns {string}
 * @throws {TypeError} When `value` is not a string.
 */
export function escapeHtml(value) {
  if (typeof value !== 'string') {
    throw new TypeError(`escapeHtml expects a string, received ${typeName(value)}`);
  }
  return value.replace(HTML_ENTITY_RE, (ch) => HTML_ESCAPES[ch]);
}

/**
 * Escape a value for use inside a double quoted HTML attribute.
 *
 * @param {unknown} value
 * @returns {string}
 * @throws {TypeError} When `value` is not a string.
 */
export function escapeAttribute(value) {
  return escapeHtml(value);
}

/**
 * Escape the contents of a code span or code block.
 *
 * Only the three characters that would terminate or open markup are replaced;
 * quotes are left intact because code content is emitted as character data.
 *
 * @param {unknown} value
 * @returns {string}
 * @throws {TypeError} When `value` is not a string.
 */
export function escapeCode(value) {
  if (typeof value !== 'string') {
    throw new TypeError(`escapeCode expects a string, received ${typeName(value)}`);
  }
  return value.replace(/[&<>]/g, (ch) => HTML_ESCAPES[ch]);
}

/**
 * Determine whether a URL is safe to emit.
 *
 * Relative references are allowed.  Absolute references are only allowed when
 * their scheme is present in `allowedSchemes`.  `javascript:`, `data:` and
 * `vbscript:` are rejected.  Control characters are rejected as well because
 * they can be used to smuggle a scheme past a naive prefix check.
 *
 * @param {unknown} url Raw URL from the document.
 * @param {{allowedSchemes?: readonly string[]}} [options]
 * @returns {boolean}
 */
export function isSafeUrl(url, options = {}) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed === '') return false;
  if (UNSAFE_URL_RE.test(trimmed)) return false;

  const schemeMatch = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(trimmed);
  // No scheme means a relative reference (`guide.md`, `./a`, `/a`, `#frag`);
  // those are always safe to emit.
  if (!schemeMatch) return true;

  const scheme = schemeMatch[1].toLowerCase();
  const allowed = options.allowedSchemes ?? DEFAULT_SAFE_SCHEMES;
  return allowed.includes(scheme);
}

/**
 * Sanitise a URL, returning an empty string when it is not safe.
 *
 * @param {unknown} url
 * @param {{allowedSchemes?: readonly string[]}} [options]
 * @returns {string}
 */
export function sanitizeUrl(url, options = {}) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  return isSafeUrl(trimmed, options) ? trimmed : '';
}

/**
 * Normalise a language identifier used for code block classes.
 *
 * Only `[a-z0-9+#_-]` survives; anything else is dropped so a hostile
 * `language` string cannot inject attributes.
 *
 * @param {unknown} language
 * @returns {string} Lower-cased language or an empty string.
 */
export function normalizeLanguage(language) {
  if (typeof language !== 'string') return '';
  return language.trim().toLowerCase().replace(/[^a-z0-9+#_-]/g, '').slice(0, 40);
}

/**
 * @param {unknown} value
 * @returns {string} Human readable type name used in error messages.
 */
function typeName(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  return Array.isArray(value) ? 'array' : typeof value;
}
