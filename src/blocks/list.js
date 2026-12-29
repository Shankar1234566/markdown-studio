/**
 * List block scanning and construction.
 *
 * Lists are the trickiest block construct in Markdown because items may nest
 * arbitrarily deep, continuation lines may be indented or "lazy", and a blank
 * line anywhere inside the list changes how it is rendered (tight vs loose).
 */

import * as ast from '../ast.js';
import { dedent, isLazyContinuationLine, scanListMarker } from './scan.js';

/**
 * @typedef {{list: any, next: number}} ListScan
 */

/**
 * Parse the list that starts at `start`.
 *
 * @param {string[]} lines Document lines.
 * @param {number[]} lineNumbers Absolute line number for each entry of `lines`.
 * @param {number} start Index of the first marker line.
 * @param {{options: object}} ctx Parse context.
 * @param {(lines: string[], ctx: object) => any[]} parseFragment Parses item content.
 * @returns {ListScan|null} The list node plus the index of the next unparsed line.
 */
export function parseList(lines, lineNumbers, start, ctx, parseFragment) {
  const first = scanListMarker(lines[start]);
  if (!first) return null;

  const ordered = first.ordered;
  const markerSet = ordered ? new Set(['.', ')']) : new Set(['-', '+', '*']);
  /** @type {{content: string[], numbers: number[], checked: boolean|null}[]} */
  const items = [];
  let index = start;
  let loose = false;
  let pendingBlank = false;

  while (index < lines.length) {
    const marker = scanListMarker(lines[index]);
    if (!marker) break;
    if (marker.ordered !== ordered) break;
    if (!isSameKind(marker, ordered, markerSet)) break;
    if (!ordered && marker.marker.length !== 1) break;

    const markerLine = lineNumbers[index] ?? index + 1;
    const contentIndent =
      marker.indent + marker.marker.length + Math.max(1, marker.spacing.replace(/\t/g, '    ').length);
    /** @type {string[]} */
    const contentLines = [marker.content];
    /** @type {number[]} */
    const contentNumbers = [markerLine];
    if (pendingBlank) loose = true;
    pendingBlank = false;
    index += 1;

    let itemEnded = false;
    while (index < lines.length && !itemEnded) {
      const line = lines[index];

      if (line.trim() === '') {
        const lookahead = skipBlanks(lines, index);
        if (lookahead >= lines.length) {
          index = lookahead;
          break;
        }
        if (isIndentedTo(lines[lookahead], contentIndent) || isMarkerAt(lines[lookahead], contentIndent)) {
          contentLines.push('');
          contentNumbers.push(lineNumbers[index] ?? index + 1);
          index += 1;
          loose = true;
          continue;
        }
        const nextMarker = scanListMarker(lines[lookahead]);
        if (nextMarker && isSameKind(nextMarker, ordered, markerSet)) {
          // A blank line between two items of the same list makes it loose.
          pendingBlank = true;
          index = lookahead;
          itemEnded = true;
          break;
        }
        // A blank line followed by unrelated content ends the whole list.
        index = lookahead;
        itemEnded = true;
        break;
      }

      if (isIndentedTo(line, contentIndent)) {
        contentLines.push(dedent(line, contentIndent));
        contentNumbers.push(lineNumbers[index] ?? index + 1);
        index += 1;
        continue;
      }

      const nested = scanListMarker(line);
      if (nested && nested.indent + 1 >= contentIndent) {
        contentLines.push(dedent(line, nested.indent));
        contentNumbers.push(lineNumbers[index] ?? index + 1);
        index += 1;
        continue;
      }
      if (nested) break;

      // Lazy continuation: a paragraph line may continue the previous item.
      if (isLazyContinuationLine(line)) {
        contentLines.push(line);
        contentNumbers.push(lineNumbers[index] ?? index + 1);
        index += 1;
        continue;
      }
      break;
    }

    const item = trimTrailingBlanks(contentLines, contentNumbers);
    if (item.content.length === 0) {
      items.push({ content: [''], numbers: [markerLine], checked: null });
    } else {
      items.push(readTaskMarker(item));
    }
    if (index >= lines.length) break;
    const nextMarker = scanListMarker(lines[index]);
    if (!nextMarker || nextMarker.ordered !== ordered) break;
    if (pendingBlank) loose = true;
  }

  const parsedItems = items.map((item) => {
    const fragment = { ...ctx, lineNumbers: item.numbers };
    const children = parseFragment(item.content, fragment);
    return ast.listItem(children, ctx.options.gfm.taskLists ? item.checked : null);
  });

  const node = ast.list({
    ordered,
    start: ordered ? first.start : 1,
    tight: !loose,
    items: parsedItems,
    line: lineNumbers[start] ?? start + 1,
  });
  return { list: node, next: index };
}

/**
 * @param {{marker: string, ordered: boolean}} candidate Marker to classify.
 * @param {boolean} ordered Whether the open list is ordered.
 * @param {Set<string>} markerSet Characters that belong to this list.
 * @returns {boolean} True when `candidate` continues the same list.
 */
function isSameKind(candidate, ordered, markerSet) {
  if (candidate.ordered !== ordered) return false;
  const symbol = candidate.marker[0];
  const tail = candidate.marker[candidate.marker.length - 1];
  return markerSet.has(symbol) || markerSet.has(tail);
}

/**
 * @param {string[]} lines
 * @param {number} from
 * @returns {number} Index of the first non-blank line (or `lines.length`).
 */
function skipBlanks(lines, from) {
  let index = from;
  while (index < lines.length && lines[index].trim() === '') index += 1;
  return index;
}

/**
 * @param {string} line
 * @param {number} width
 * @returns {boolean} Whether the line is indented at least `width` columns.
 */
function isIndentedTo(line, width) {
  if (width <= 0) return true;
  let count = 0;
  for (const ch of line) {
    if (ch === ' ') count += 1;
    else if (ch === '\t') count += 4 - (count % 4);
    else break;
    if (count >= width) return true;
  }
  return count >= width;
}

/**
 * @param {string} line
 * @param {number} width
 * @returns {boolean} Whether a list marker starts at or beyond `width`.
 */
function isMarkerAt(line, width) {
  const marker = scanListMarker(line);
  return marker !== null && marker.indent >= width;
}

/**
 * Drop trailing blank lines from an item, keeping line numbers aligned.
 *
 * @param {string[]} content
 * @param {number[]} numbers
 * @returns {{content: string[], numbers: number[]}}
 */
function trimTrailingBlanks(content, numbers) {
  const lines = [...content];
  const lineNumbers = [...numbers];
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
    lineNumbers.pop();
  }
  return { content: lines, numbers: lineNumbers };
}

/**
 * Detect and strip a GFM task list marker from an item's first line.
 *
 * @param {{content: string[], numbers: number[]}} item Item content lines.
 * @returns {{content: string[], numbers: number[], checked: boolean|null}}
 */
function readTaskMarker(item) {
  const match = /^\[([ xX])\][ \t]+(.*)$/.exec(item.content[0]);
  if (!match) return { ...item, checked: null };
  const checked = match[1].toLowerCase() === 'x';
  return { content: [match[2], ...item.content.slice(1)], numbers: item.numbers, checked };
}
