/**
 * Option schema, defaults and validation.
 *
 * All public entry points run their options through {@link normalizeOptions}
 * so that invalid configuration fails fast with a precise message instead of
 * surfacing as a `TypeError` deep inside the parser.
 */

import { OptionError } from './errors.js';

/** Options applied when the caller passes nothing (or an empty object). */
export const DEFAULT_OPTIONS = Object.freeze({
  /** Emit `id` attributes on headings so the TOC can link to them. */
  headingIds: true,
  /** Prefix added to every generated heading id. */
  headingIdPrefix: '',
  /** Table of contents generation. */
  toc: Object.freeze({
    enabled: true,
    minLevel: 1,
    maxLevel: 3,
    ordered: false,
    class: 'markdown-toc',
    /** `none` renders an unstyled list, otherwise a wrapper element is added. */
    wrapper: 'nav',
  }),
  /** Output sanitisation behaviour. */
  sanitize: Object.freeze({
    /** Allow raw HTML blocks through unchanged (dangerous - off by default). */
    allowUnsafeHtml: false,
    /** Schemes accepted in links and images. */
    allowedSchemes: Object.freeze(['http', 'https', 'mailto']),
  }),
  /** GitHub Flavoured Markdown extensions. */
  gfm: Object.freeze({
    tables: true,
    strikethrough: true,
    taskLists: true,
    autolinks: true,
  }),
  /** Code block rendering. */
  code: Object.freeze({
    /** Run the built-in syntax highlighter (`false` disables it). */
    highlight: true,
    /** Class prefix used for language classes, e.g. `language-`. */
    languagePrefix: 'language-',
  }),
  /** Render soft line breaks inside paragraphs as `<br />`. */
  breaks: false,
  /** Maximum accepted document size in characters (guards against DoS). */
  maxInputLength: 2_000_000,
});

/** Recursive freeze keeps nested defaults immutable without external deps. */
Object.freeze(DEFAULT_OPTIONS.toc);
Object.freeze(DEFAULT_OPTIONS.sanitize);
Object.freeze(DEFAULT_OPTIONS.gfm);
Object.freeze(DEFAULT_OPTIONS.code);

/**
 * @param {unknown} value
 * @param {string} path Dotted option path used in error messages.
 * @returns {boolean}
 */
function expectBoolean(value, path) {
  if (typeof value !== 'boolean') {
    throw new OptionError(`Option "${path}" must be a boolean, received ${describe(value)}`, { path });
  }
  return value;
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function expectIntegerInRange(value, path, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new OptionError(
      `Option "${path}" must be an integer between ${min} and ${max}, received ${describe(value)}`,
      { path },
    );
  }
  return value;
}

/**
 * @param {unknown} value
 * @param {string} path
 * @returns {string}
 */
function expectNonEmptyString(value, path) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new OptionError(`Option "${path}" must be a non-empty string, received ${describe(value)}`, { path });
  }
  return value;
}

/**
 * @param {unknown} value
 * @param {string} path
 * @param {readonly string[]} allowed
 * @returns {string}
 */
function expectEnum(value, path, allowed) {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new OptionError(
      `Option "${path}" must be one of ${allowed.map((v) => JSON.stringify(v)).join(', ')}, received ${describe(value)}`,
      { path },
    );
  }
  return value;
}

/**
 * Merge caller options over the defaults and validate every field.
 *
 * Unknown keys are rejected: a typo such as `tocs: true` should not silently
 * disable table of contents generation.
 *
 * @param {unknown} [input] Raw options object supplied by the caller.
 * @returns {typeof DEFAULT_OPTIONS} A fully populated, deeply frozen options object.
 * @throws {OptionError} When the input is not an object or a value is invalid.
 */
export function normalizeOptions(input) {
  if (input === undefined || input === null) return DEFAULT_OPTIONS;
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new OptionError(`Options must be an object, received ${describe(input)}`, { path: 'options' });
  }

  const allowedTopLevel = Object.keys(DEFAULT_OPTIONS);
  for (const key of Object.keys(input)) {
    if (!allowedTopLevel.includes(key)) {
      throw new OptionError(`Unknown option "${key}". Supported options: ${allowedTopLevel.join(', ')}`, {
        path: key,
      });
    }
  }

  const raw = /** @type {Record<string, unknown>} */ (input);
  const base = DEFAULT_OPTIONS;

  const tocInput = mergeSection(raw.toc, base.toc, 'toc', {
    enabled: (v, p) => expectBoolean(v, p),
    minLevel: (v, p) => expectIntegerInRange(v, p, 1, 6),
    maxLevel: (v, p) => expectIntegerInRange(v, p, 1, 6),
    ordered: (v, p) => expectBoolean(v, p),
    class: (v, p) => expectNonEmptyString(v, p),
    wrapper: (v, p) => expectEnum(v, p, ['nav', 'div', 'none']),
  });
  if (tocInput.minLevel > tocInput.maxLevel) {
    throw new OptionError(
      `Option "toc.minLevel" (${tocInput.minLevel}) must not exceed "toc.maxLevel" (${tocInput.maxLevel})`,
      { path: 'toc.minLevel' },
    );
  }

  const sanitizeInput = mergeSection(raw.sanitize, base.sanitize, 'sanitize', {
    allowUnsafeHtml: (v, p) => expectBoolean(v, p),
    allowedSchemes: (v, p) => {
      if (!Array.isArray(v) || v.length === 0 || v.some((s) => typeof s !== 'string' || !/^[a-z][a-z0-9+.-]*$/i.test(s))) {
        throw new OptionError(
          `Option "${p}" must be a non-empty array of URL schemes (e.g. "https")`,
          { path: p },
        );
      }
      return Object.freeze([...new Set(v.map((s) => s.toLowerCase()))]);
    },
  });

  const gfmInput = mergeSection(raw.gfm, base.gfm, 'gfm', {
    tables: (v, p) => expectBoolean(v, p),
    strikethrough: (v, p) => expectBoolean(v, p),
    taskLists: (v, p) => expectBoolean(v, p),
    autolinks: (v, p) => expectBoolean(v, p),
  });

  const codeInput = mergeSection(raw.code, base.code, 'code', {
    highlight: (v, p) => {
      if (typeof v !== 'boolean') {
        throw new OptionError(`Option "${p}" must be a boolean, received ${describe(v)}`, { path: p });
      }
      return v;
    },
    languagePrefix: (v, p) => {
      if (typeof v !== 'string' || !/^[a-z0-9_-]*$/i.test(v)) {
        throw new OptionError(`Option "${p}" must contain only letters, digits, "_" or "-"`, { path: p });
      }
      return v;
    },
  });

  const headingIds = raw.headingIds === undefined ? base.headingIds : expectBoolean(raw.headingIds, 'headingIds');
  const headingIdPrefix =
    raw.headingIdPrefix === undefined
      ? base.headingIdPrefix
      : typeof raw.headingIdPrefix === 'string' && /^[a-zA-Z0-9_-]*$/.test(raw.headingIdPrefix)
        ? raw.headingIdPrefix
        : (() => {
            throw new OptionError('Option "headingIdPrefix" must contain only letters, digits, "_" or "-"', {
              path: 'headingIdPrefix',
            });
          })();
  const breaks = raw.breaks === undefined ? base.breaks : expectBoolean(raw.breaks, 'breaks');
  const maxInputLength =
    raw.maxInputLength === undefined
      ? base.maxInputLength
      : expectIntegerInRange(raw.maxInputLength, 'maxInputLength', 1, 50_000_000);

  return Object.freeze({
    headingIds,
    headingIdPrefix,
    toc: Object.freeze(tocInput),
    sanitize: Object.freeze(sanitizeInput),
    gfm: Object.freeze(gfmInput),
    code: Object.freeze(codeInput),
    breaks,
    maxInputLength,
  });
}

/**
 * Merge one nested options section, validating each provided key.
 *
 * @param {unknown} input Section supplied by the caller (may be undefined).
 * @param {Record<string, unknown>} defaults Corresponding defaults.
 * @param {string} section Dotted path prefix for error messages.
 * @param {Record<string, (value: unknown, path: string) => unknown>} validators
 * @returns {Record<string, unknown>}
 */
function mergeSection(input, defaults, section, validators) {
  if (input === undefined) return { ...defaults };
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new OptionError(`Option "${section}" must be an object, received ${describe(input)}`, { path: section });
  }
  const result = { ...defaults };
  for (const [key, value] of Object.entries(input)) {
    const validator = validators[key];
    const path = `${section}.${key}`;
    if (!validator) {
      throw new OptionError(`Unknown option "${path}". Supported options: ${Object.keys(validators).join(', ')}`, {
        path,
      });
    }
    result[key] = validator(value, path);
  }
  return result;
}

/**
 * Validate the document itself before parsing starts.
 *
 * @param {unknown} document
 * @param {{maxInputLength: number}} options
 * @returns {string} The document, guaranteed to be a string within limits.
 * @throws {OptionError} When the document is not a string or exceeds the limit.
 */
export function validateDocument(document, options) {
  if (typeof document !== 'string') {
    throw new OptionError(
      `parseMarkdown expects a string document, received ${describe(document)}`,
      { path: 'document' },
    );
  }
  if (document.length > options.maxInputLength) {
    throw new OptionError(
      `Document is ${document.length} characters long; the configured limit is ${options.maxInputLength}`,
      { path: 'maxInputLength' },
    );
  }
  return document;
}

/**
 * @param {unknown} value
 * @returns {string} Compact type description for error messages.
 */
function describe(value) {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return 'an array';
  if (typeof value === 'object') return 'an object';
  if (typeof value === 'string') return JSON.stringify(value.length > 40 ? `${value.slice(0, 40)}...` : value);
  return `${typeof value} (${String(value)})`;
}
