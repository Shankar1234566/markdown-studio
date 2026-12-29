/**
 * Block level line scanners.
 *
 * Every helper takes a single line (already stripped of its line ending) and
 * returns a structured match or `null`.  They are pure functions so the block
 * parser can decide block boundaries without mutating anything.
 */

/** ATX heading: `# Title` through `###### Title`. */
const ATX_HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;

/** Thematic break: three or more `-`, `*` or `_` separated by spaces. */
const THEMATIC_BREAK = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;

/** Opening fence: ``` or ~~~ with an optional info string. */
const FENCE_OPEN = /^( {0,3})(`{3,}|~{3,})[ \t]*(.*)$/;

/** Blockquote marker. */
const BLOCKQUOTE = /^ {0,3}>[ \t]?(.*)$/;

/** List item marker: `-`, `+`, `*` or `1.` / `1)`. */
const LIST_MARKER = /^( {0,3})([-+*]|\d{1,9}[.)])([ \t]+|$)(.*)$/;

/** Setext underline: `===` (level 1) or `---` (level 2). */
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;

/** Reference definition: `[label]: destination "title"`. */
const REFERENCE_DEFINITION = /^ {0,3}\[([^\]\n]+)\]:[ \t]*(\S+)(?:[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?[ \t]*$/;

/** ATX style closing sequence (`## Title ##`). */
const CLOSING_SEQUENCE = /[ \t]+#+[ \t]*$/;

/**
 * @param {string} line
 * @returns {{level: number, text: string}|null}
 */
export function scanAtxHeading(line) {
  const match = ATX_HEADING.exec(line);
  if (!match) return null;
  let text = (match[2] ?? '').replace(CLOSING_SEQUENCE, '');
  return { level: match[1].length, text: text.trim() };
}

/**
 * @param {string} line
 * @returns {boolean}
 */
export function isThematicBreak(line) {
  return THEMATIC_BREAK.test(line);
}

/**
 * @param {string} line
 * @returns {{indent: number, marker: string, info: string}|null}
 */
export function scanFenceOpen(line) {
  const match = FENCE_OPEN.exec(line);
  if (!match) return null;
  const marker = match[2];
  const info = match[3].trim();
  if (marker[0] === '`' && info.includes('`')) return null;
  return { indent: match[1].length, marker, info };
}

/**
 * @param {string} line
 * @param {{indent: number, marker: string}} fence
 * @returns {boolean} True when the line closes the fence opened earlier.
 */
export function isFenceClose(line, fence) {
  const match = FENCE_OPEN.exec(line);
  if (!match) return false;
  const marker = match[2];
  if (marker[0] !== fence.marker[0]) return false;
  if (marker.length < fence.marker.length) return false;
  return match[3].trim() === '';
}

/**
 * @param {string} line
 * @returns {string|null} Remaining content after the `>` marker.
 */
export function scanBlockquote(line) {
  const match = BLOCKQUOTE.exec(line);
  return match ? match[1] : null;
}

/**
 * @param {string} line
 * @returns {{indent: number, marker: string, spacing: string, content: string, ordered: boolean, start: number}|null}
 */
export function scanListMarker(line) {
  const match = LIST_MARKER.exec(line);
  if (!match) return null;
  const [, indent, marker, spacing, content] = match;
  const ordered = /\d/.test(marker);
  const number = ordered ? Number.parseInt(marker, 10) : 1;
  if (ordered && number <= 0) return null;
  return { indent: indent.length, marker, spacing, content, ordered, start: number };
}

/**
 * @param {string} line
 * @returns {'level1'|'level2'|null}
 */
export function scanSetextUnderline(line) {
  const match = SETEXT.exec(line);
  if (!match) return null;
  return match[1][0] === '=' ? 'level1' : 'level2';
}

/**
 * @param {string} line
 * @returns {string} Four-space indented content, or `null`.
 */
export function scanIndentedCode(line) {
  const match = /^(?: {4}|\t)(.*)$/.exec(line);
  return match ? match[1] : null;
}

/**
 * @param {string} line
 * @returns {{label: string, url: string, title: string|null}|null}
 */
export function scanReferenceDefinition(line) {
  const match = REFERENCE_DEFINITION.exec(line);
  if (!match) return null;
  const title = match[3] ?? match[4] ?? match[5] ?? null;
  return { label: match[1], url: match[2], title };
}

/**
 * Detect the start of an HTML block (raw HTML passthrough).
 *
 * Only used when `sanitize.allowUnsafeHtml` is enabled; otherwise raw HTML is
 * escaped like any other text.
 *
 * @param {string} line
 * @returns {boolean}
 */
export function isHtmlBlockStart(line) {
  return /^ {0,3}<(?:[/!]?[A-Za-z][A-Za-z0-9-]*|!--)/.test(line);
}

/**
 * Split a table row into cells, honouring `\|` escapes and inline code spans.
 *
 * @param {string} line
 * @returns {string[]}
 */
export function splitTableRow(line) {
  let source = line.trim();
  if (source.startsWith('|')) source = source.slice(1);
  if (source.endsWith('|') && !source.endsWith('\\|')) source = source.slice(0, -1);

  const cells = [];
  let current = '';
  let index = 0;
  let codeTicks = 0;
  while (index < source.length) {
    const ch = source[index];
    if (ch === '\\' && source[index + 1] === '|') {
      current += '|';
      index += 2;
      continue;
    }
    if (ch === '`') {
      let end = index;
      while (source[end] === '`') end += 1;
      const runLength = end - index;
      if (codeTicks === 0) codeTicks = runLength;
      else if (codeTicks === runLength) codeTicks = 0;
      current += source.slice(index, end);
      index = end;
      continue;
    }
    if (ch === '|' && codeTicks === 0) {
      cells.push(current.trim());
      current = '';
      index += 1;
      continue;
    }
    current += ch;
    index += 1;
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Detect a GFM table delimiter row (`| --- | :--: |`).
 *
 * @param {string} line
 * @returns {( 'left'|'center'|'right'|null )[]|null} Alignment per column.
 */
export function scanTableDelimiter(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return null;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return null;
  const align = [];
  for (const cell of cells) {
    const value = cell.trim();
    if (!/^:?-+:?$/.test(value)) return null;
    const left = value.startsWith(':');
    const right = value.endsWith(':');
    align.push(left && right ? 'center' : left ? 'left' : right ? 'right' : null);
  }
  return align.length > 0 ? align : null;
}

/**
 * A line may lazily continue a paragraph when it does not begin a new block.
 *
 * Used by both list and blockquote collection: in CommonMark a paragraph line
 * without an explicit marker still belongs to the open block.
 *
 * @param {string} line
 * @returns {boolean}
 */
export function isLazyContinuationLine(line) {
  if (/^\s*$/.test(line)) return false;
  if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line)) return false;
  if (/^ {0,3}(?:`{3,}|~{3,})/.test(line)) return false;
  if (/^ {0,3}>/.test(line)) return false;
  if (THEMATIC_BREAK.test(line)) return false;
  if (LIST_MARKER.test(line)) return false;
  return true;
}

/**
 * Remove up to `width` leading spaces (used for indented continuation lines).
 *
 * @param {string} line
 * @param {number} width
 * @returns {string}
 */
export function dedent(line, width) {
  let removed = 0;
  let index = 0;
  while (index < line.length && removed < width && line[index] === ' ') {
    index += 1;
    removed += 1;
  }
  if (line[index] === '\t' && removed < width) return line.slice(index + 1);
  return line.slice(index);
}
