import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

const SAMPLE = '| Name | Qty |\n| --- | ---: |\n| a | 1 |\n| b | 2 |';

test('parses a table with header and rows', () => {
  const table = parseMarkdown(SAMPLE).children[0];
  assert.equal(table.type, 'table');
  assert.equal(table.header.cells.length, 2);
  assert.equal(table.rows.length, 2);
  assert.deepEqual(table.align, [null, 'right']);
});

test('renders table markup', () => {
  const html = renderMarkdown(SAMPLE).html;
  assert.match(html, /<table><thead><tr><th>Name<\/th><th style="text-align: right">Qty<\/th><\/tr><\/thead>/);
  assert.match(html, /<tbody><tr><td>a<\/td><td style="text-align: right">1<\/td><\/tr>/);
});

test('supports left and centre alignment', () => {
  const html = renderMarkdown('| a | b | c |\n| :-- | :-: | --: |\n| 1 | 2 | 3 |').html;
  assert.match(html, /text-align: left/);
  assert.match(html, /text-align: center/);
  assert.match(html, /text-align: right/);
});

test('short rows are padded to the header width', () => {
  const table = parseMarkdown('| a | b | c |\n| - | - | - |\n| 1 |').children[0];
  assert.equal(table.rows[0].cells.length, 3);
  assert.equal(table.rows[0].cells[1].children.length, 0);
});

test('long rows are truncated to the header width', () => {
  const table = parseMarkdown('| a | b |\n| - | - |\n| 1 | 2 | 3 |').children[0];
  assert.equal(table.rows[0].cells.length, 2);
});

test('escaped pipes stay inside a cell', () => {
  const table = parseMarkdown('| a | b |\n| - | - |\n| x \\| y | 2 |').children[0];
  const cell = table.rows[0].cells[0];
  assert.equal(cell.children[0].value, 'x | y');
});

test('inline formatting inside cells', () => {
  const html = renderMarkdown('| a |\n| - |\n| **bold** |').html;
  assert.match(html, /<td><strong>bold<\/strong><\/td>/);
});

test('a missing delimiter row makes the text a paragraph', () => {
  const ast = parseMarkdown('| just | text |');
  assert.equal(ast.children[0].type, 'paragraph');
});

test('mismatched column counts are not a table', () => {
  const ast = parseMarkdown('| a | b |\n| - |\n| 1 | 2 |');
  assert.equal(ast.children[0].type, 'paragraph');
});

test('tables can be disabled', () => {
  const ast = parseMarkdown(SAMPLE, { gfm: { tables: false } });
  assert.equal(ast.children[0].type, 'paragraph');
});

test('table cells escape html', () => {
  const html = renderMarkdown('| a |\n| - |\n| <script>x</script> |').html;
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test('a table ends at a blank line', () => {
  const ast = parseMarkdown('| a |\n| - |\n| 1 |\n\ntext after');
  assert.deepEqual(ast.children.map((c) => c.type), ['table', 'paragraph']);
});

test('table header cells render as th', () => {
  const html = renderMarkdown(SAMPLE).html;
  assert.match(html, /<th>/);
});
