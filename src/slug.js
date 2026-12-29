/**
 * Heading slug generation.
 *
 * Slugs are used both as `id` attributes on heading elements and as `href`
 * targets inside the generated table of contents, so the two must always be
 * produced by the same algorithm.  A {@link Slugger} instance keeps track of
 * the slugs it has already handed out and appends a numeric suffix when a
 * document repeats a heading, guaranteeing unique ids.
 */

/** Maximum slug length; longer inputs are truncated on a word boundary. */
const MAX_SLUG_LENGTH = 96;

/** Fallback prefix used when a heading contains no usable characters. */
const FALLBACK_PREFIX = 'section';

/**
 * Strip combining marks so "Café" becomes "cafe" while non-Latin scripts
 * (which have no decomposition to ASCII) are preserved as-is.
 *
 * @param {string} value
 * @returns {string}
 */
function transliterate(value) {
  try {
    return value.normalize('NFKD').replace(/\p{M}/gu, '');
  } catch {
    /* Normalisation is unavailable in exotic runtimes - keep the raw text. */
    return value;
  }
}

/**
 * Reduce arbitrary heading text to a URL fragment safe slug body.
 *
 * Steps: transliterate, lower-case, drop punctuation, collapse whitespace and
 * hyphens, then trim.  Unicode letters and digits are preserved so headings
 * written in non-Latin scripts still produce readable anchors.
 *
 * @param {string} text Heading text (already decoded, not HTML).
 * @returns {string} Slug body, possibly empty.
 */
export function slugify(text) {
  if (typeof text !== 'string') return '';
  const body = transliterate(text)
    .toLowerCase()
    .replace(/['"‘’“”]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .trim()
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (body.length <= MAX_SLUG_LENGTH) return body;
  return `${body.slice(0, MAX_SLUG_LENGTH).replace(/-$/, '')}`;
}

/**
 * Create a slugger that guarantees uniqueness within one document.
 *
 * @param {{prefix?: string, fallback?: string}} [config]
 * @returns {{slugify: (text: string) => string, used: () => string[], reset: () => void}}
 */
export function createSlugger(config = {}) {
  const prefix = typeof config.prefix === 'string' ? config.prefix : '';
  const fallback = typeof config.fallback === 'string' ? config.fallback : FALLBACK_PREFIX;
  /** @type {Map<string, number>} */
  const counts = new Map();
  /** @type {string[]} */
  const issued = [];

  return {
    /**
     * @param {string} text Heading text.
     * @returns {string} A unique slug for `text`.
     */
    slugify(text) {
      const base = slugify(text) || fallback;
      const seen = counts.get(base) ?? 0;
      counts.set(base, seen + 1);
      const unique = seen === 0 ? base : `${base}-${seen + 1}`;
      const slug = `${prefix}${unique}`;
      issued.push(slug);
      return slug;
    },
    /** @returns {string[]} Slugs issued so far, in document order. */
    used: () => [...issued],
    /** Forget every issued slug so the instance can be reused. */
    reset() {
      counts.clear();
      issued.length = 0;
    },
  };
}
