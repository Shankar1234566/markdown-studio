/**
 * GFM table block parsing.
 *
 * A table is a header row followed by a delimiter row that declares the
 * alignment of each column, then zero or more body rows.  Rows may be shorter
 * than the header (cells are padded) or longer (extra cells are dropped).
 */

import * as ast from '../ast.js';
import { scanTableDelimiter, splitTableRow } from './scan.js';

/**
 * Attempt to parse a table starting at `start`.
 *
 * @param {string[]} lines Document lines.
 * @param {number[]} lineNumbers Absolute line number for each entry of `lines`.
 * @param {number} start Index of the header row.
 * @param {{options: object}} ctx Parse context.
 * @param {(text: string, ctx: object) => unknown[]} parseInline Parses one cell.
 * @returns {{table: any, next: number}|null}
 */
export function parseTable(lines, lineNumbers, start, ctx, parseInline) {
  if (!ctx.options.gfm.tables) return null;
  if (start + 1 >= lines.length) return null;

  const align = scanTableDelimiter(lines[start + 1]);
  if (!align) return null;

  const headerCells = splitTableRow(lines[start]);
  if (headerCells.length !== align.length) return null;

  const rows = [];
  let index = start + 2;
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === '') break;
    if (!line.includes('|')) break;
    if (startsNewBlock(line)) break;

    const cells = splitTableRow(line);
    const normalised = [];
    for (let column = 0; column < align.length; column += 1) {
      normalised.push(cells[column] ?? '');
    }
    rows.push(
      ast.tableRow(
        normalised.map((cell, column) => ast.tableCell(parseInline(cell, ctx), align[column])),
      ),
    );
    index += 1;
  }

  if (rows.length === 0) return null;

  const header = ast.tableRow(
    headerCells.map((cell, column) => ast.tableCell(parseInline(cell, ctx), align[column])),
  );
  return {
    table: ast.table({ header, rows, align, line: lineNumbers[start] ?? start + 1 }),
    next: index,
  };
}

/**
 * @param {string} line
 * @returns {boolean} True when the line begins a non-table block.
 */
function startsNewBlock(line) {
  if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line)) return true;
  if (/^ {0,3}(?:`{3,}|~{3,})/.test(line)) return true;
  if (/^ {0,3}>/.test(line)) return true;
  return false;
}
