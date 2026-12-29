import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, renderMarkdown } from '../src/index.js';

test('renders unchecked and checked task items', () => {
  const html = renderMarkdown('- [ ] todo\n- [x] done').html;
  assert.match(html, /<li class="task-list-item"><input type="checkbox" disabled \/> todo<\/li>/);
  assert.match(html, /<input type="checkbox" disabled checked \/> done/);
});

test('uppercase X counts as checked', () => {
  const html = renderMarkdown('- [X] done').html;
  assert.match(html, /disabled checked/);
});

test('task state is exposed on the AST', () => {
  const ast = parseMarkdown('- [ ] open\n- [x] closed\n- plain');
  const items = ast.children[0].items;
  assert.equal(items[0].checked, false);
  assert.equal(items[1].checked, true);
  assert.equal(items[2].checked, null);
});

test('task lists can be disabled', () => {
  const ast = parseMarkdown('- [ ] open', { gfm: { taskLists: false } });
  assert.equal(ast.children[0].items[0].checked, null);
  const html = renderMarkdown('- [ ] open', { gfm: { taskLists: false } }).html;
  assert.doesNotMatch(html, /checkbox/);
});

test('a task marker without trailing space is literal text', () => {
  const ast = parseMarkdown('- [ ]nospace');
  assert.equal(ast.children[0].items[0].checked, null);
});

test('task items keep their paragraphs in loose lists', () => {
  const html = renderMarkdown('- [ ] one\n\n- [x] two').html;
  assert.match(html, /<li class="task-list-item"><input type="checkbox" disabled \/> one<\/li>/);
  assert.match(html, /<li class="task-list-item"><input type="checkbox" disabled checked \/> two<\/li>/);
});
