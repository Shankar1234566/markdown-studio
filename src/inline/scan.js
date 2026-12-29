/**
 * Low level scanners used by the inline parser.
 *
 * Each helper receives the source string plus a cursor index and returns either
 * the matched payload or `null`, never throwing.  Keeping the character level
 * rules here makes the inline parser itself readable and testable.
 */

/**
 * A run of backticks that opens or closes a code span.
 *
 * @param {string} src
 * @param {number} pos Index of the first backtick.
 * @returns {{length: number, end: number}|null}
 */
export function scanBacktickRun(src, pos) {
  let end = pos;
  while (end < src.length && src[end] === '`') end += 1;
  return { length: end - pos, end };
}

/**
 * Find the closing run of backticks for a code span opened at `openEnd`.
 *
 * CommonMark rule: a code span ends at the next run of exactly the same length;
 * a single leading and trailing space are stripped when both are present and the
 * content is not entirely spaces.
 *
 * @param {string} src
 * @param {number} openEnd Index just past the opening run.
 * @param {number} runLength Length of the opening run.
 * @returns {{value: string, end: number}|null}
 */
export function scanCodeSpan(src, openEnd, runLength) {
  let cursor = openEnd;
  while (cursor < src.length) {
    if (src[cursor] !== '`') {
      cursor += 1;
      continue;
    }
    const run = scanBacktickRun(src, cursor);
    if (run.length === runLength) {
      let value = src.slice(openEnd, cursor);
      if (value.startsWith(' ') && value.endsWith(' ') && value.trim() !== '') {
        value = value.slice(1, -1);
      }
      return { value, end: run.end };
    }
    cursor = run.end;
  }
  return null;
}

/**
 * Scan a link/image destination starting at `pos` (the character after `(`).
 *
 * Supports both `<angle bracket>` destinations and bare destinations with
 * balanced parentheses, as required by CommonMark.
 *
 * @param {string} src
 * @param {number} pos
 * @returns {{url: string, end: number}|null}
 */
export function scanDestination(src, pos) {
  if (pos >= src.length) return null;
  if (src[pos] === ')') return { url: '', end: pos }; // `[text]()` - empty destination
  if (src[pos] === '<') {
    const close = src.indexOf('>', pos + 1);
    if (close === -1) return null;
    const url = src.slice(pos + 1, close);
    if (/[\n<>]/.test(url)) return null;
    return { url, end: close + 1 };
  }
  let depth = 0;
  let cursor = pos;
  while (cursor < src.length) {
    const ch = src[cursor];
    if (ch === '\\') {
      cursor += 2;
      continue;
    }
    if (/\s/.test(ch)) break;
    if (ch === '(') depth += 1;
    if (ch === ')') {
      if (depth === 0) break;
      depth -= 1;
    }
    cursor += 1;
  }
  if (cursor === pos) return null;
  return { url: src.slice(pos, cursor), end: cursor };
}

/**
 * Scan an optional link title that follows a destination.
 *
 * @param {string} src
 * @param {number} pos Index of the first character of the title.
 * @returns {{title: string, end: number}|null}
 */
export function scanTitle(src, pos) {
  const opener = src[pos];
  const closer = opener === '"' ? '"' : opener === "'" ? "'" : opener === '(' ? ')' : null;
  if (!closer) return null;
  let cursor = pos + 1;
  while (cursor < src.length) {
    const ch = src[cursor];
    if (ch === '\\') {
      cursor += 2;
      continue;
    }
    if (ch === closer) return { title: src.slice(pos + 1, cursor), end: cursor + 1 };
    if (ch === '\n' && opener !== '(') return null;
    cursor += 1;
  }
  return null;
}

/**
 * Match a CommonMark autolink (`<https://example.com>`, `<a@b.co>`).
 *
 * @param {string} src
 * @param {number} pos Index of `<`.
 * @returns {{url: string, text: string, end: number}|null}
 */
export function scanAutolink(src, pos) {
  const close = src.indexOf('>', pos + 1);
  if (close === -1) return null;
  const inner = src.slice(pos + 1, close);
  if (inner === '' || /[\s<>"']/.test(inner)) return null;

  const scheme = /^([A-Za-z][A-Za-z0-9+.-]{1,31}):/.exec(inner);
  if (scheme) {
    return { url: inner, text: inner, end: close + 1 };
  }
  if (/^[^\s<>@]+@[^\s<>@.]+\.[^\s<>@]+$/.test(inner)) {
    return { url: `mailto:${inner}`, text: inner, end: close + 1 };
  }
  return null;
}

/**
 * Match a GFM bare autolink (`https://example.com`) inside paragraph text.
 *
 * @param {string} src
 * @param {number} pos Index of the first character of the potential URL.
 * @returns {{url: string, end: number}|null}
 */
export function scanBareAutolink(src, pos) {
  const match = /^(?:https?:\/\/|www\.)[^\s<>"'`]{2,}/i.exec(src.slice(pos, pos + 2048));
  if (!match) return null;
  let url = match[0];
  // Trailing punctuation that is almost never part of the URL.
  url = url.replace(/[.,;:!?)\]}]+$/, '');
  if (url.length < 8) return null;
  return { url: url.startsWith('www.') ? `https://${url}` : url, end: pos + url.length };
}

/**
 * Describe the delimiter run starting at `pos` (`*`, `_` or `~~`).
 *
 * @param {string} src
 * @param {number} pos
 * @param {readonly string[]} delimiters Characters that may form runs.
 * @returns {{char: string, length: number, end: number, canOpen: boolean, canClose: boolean, flanking: number}|null}
 */
export function scanDelimiter(src, pos, delimiters) {
  const ch = src[pos];
  if (!delimiters.includes(ch)) return null;
  const isTilde = ch === '~';
  let end = pos;
  while (end < src.length && src[end] === ch) end += 1;
  const length = end - pos;
  if (isTilde && length !== 2) return null; // GFM strikethrough uses exactly ~~

  const before = pos > 0 ? src[pos - 1] : '';
  const after = end < src.length ? src[end] : '';
  const beforeWs = before === '' || /\s/.test(before);
  const afterWs = after === '' || /\s/.test(after);
  const beforePunct = before !== '' && /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/.test(before);
  const afterPunct = after !== '' && /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/.test(after);

  const leftFlanking = !afterWs && (!afterPunct || beforeWs || beforePunct);
  const rightFlanking = !beforeWs && (!beforePunct || afterWs || afterPunct);

  let canOpen;
  let canClose;
  if (ch === '_') {
    canOpen = leftFlanking && (!rightFlanking || beforePunct);
    canClose = rightFlanking && (!leftFlanking || afterPunct);
  } else {
    canOpen = leftFlanking;
    canClose = rightFlanking;
  }

  return { char: ch, length, end, canOpen, canClose, flanking: leftFlanking ? (rightFlanking ? 0 : 1) : rightFlanking ? -1 : 0 };
}

/**
 * Scan an inline raw HTML tag or comment (only used when unsafe HTML is allowed).
 *
 * @param {string} src
 * @param {number} pos Index of `<`.
 * @returns {{value: string, end: number}|null}
 */
export function scanHtmlInline(src, pos) {
  const patterns = [
    /^<!--[\s\S]*?-->/,
    /^<\/?[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/,
    /^<\/?[A-Za-z][A-Za-z0-9-]*\s*\/?>/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(src.slice(pos));
    if (match) return { value: match[0], end: pos + match[0].length };
  }
  return null;
}

/**
 * Resolve backslash escapes in a destination/title fragment.
 *
 * @param {string} value
 * @returns {string}
 */
export function resolveEscapes(value) {
  return value.replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, '$1');
}
