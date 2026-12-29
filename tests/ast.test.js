import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarkdown, ast } from '../src/index.js';

test('document node is produced for every input', () => {
  const doc = parseMarkdown('# a');
  assert.equal(doc.type, 'document');
  assert.ok(Array.isArray(doc.children));
});

test('node type constants are exposed and frozen', () => {
  assert.ok(ast.BLOCK_TYPES.heading === 'heading');
  assert.ok(ast.INLINE_TYPES.link === 'link');
  assert.ok(Object.isFrozen(ast.BLOCK_TYPES));
  assert.ok(Object.isFrozen(ast.INLINE_TYPES));
});

test('walk visits every node depth first', () => {
  const doc = parseMarkdown('# a\n\n- b\n  - c');
  const seen = [];
  ast.walk(doc, (node) => {
    seen.push(node.type);
  });
  assert.ok(seen.includes('document'));
  assert.ok(seen.includes('heading'));
  assert.ok(seen.includes('list'));
  assert.ok(seen.includes('listItem'));
  assert.ok(seen.includes('text'));
});

test('walk can skip subtrees by returning false', () => {
  const doc = parseMarkdown('# a\n\npara');
  let textVisits = 0;
  ast.walk(doc, (node) => {
    if (node.type === 'heading') return false;
    if (node.type === 'text') textVisits += 1;
    return undefined;
  });
  assert.equal(textVisits, 1); // only the paragraph's text
});

test('walk provides the parent node', () => {
  const doc = parseMarkdown('hello');
  let parentType = null;
  ast.walk(doc, (node, parent) => {
    if (node.type === 'text') parentType = parent?.type;
  });
  assert.equal(parentType, 'paragraph');
});

test('toText extracts readable text from inline subtrees', () => {
  const doc = parseMarkdown('# Hello **world**');
  assert.equal(ast.toText(doc.children[0]), 'Hello world');
});

test('toText works on links and code spans', () => {
  const doc = parseMarkdown('[a `b`](https://example.com)');
  assert.equal(ast.toText(doc.children[0]), 'a b');
});

test('isBlockType and isInlineType classify nodes', () => {
  assert.equal(ast.isBlockType('heading'), true);
  assert.equal(ast.isBlockType('text'), false);
  assert.equal(ast.isInlineType('text'), true);
  assert.equal(ast.isInlineType('list'), false);
});

test('builders create well formed nodes', () => {
  assert.deepEqual(ast.text('x'), { type: 'text', value: 'x' });
  assert.equal(ast.heading(2, [ast.text('t')]).level, 2);
  assert.equal(ast.listItem([ast.text('i')], true).checked, true);
  assert.equal(ast.thematicBreak().type, 'thematicBreak');
});

test('walk tolerates malformed input without throwing', () => {
  assert.doesNotThrow(() => ast.walk(null, () => {}));
  assert.doesNotThrow(() => ast.walk(undefined, () => {}));
  assert.doesNotThrow(() => ast.walk('string', () => {}));
});

test('toText on a non-text node returns an empty string', () => {
  assert.equal(ast.toText(ast.thematicBreak()), '');
});
