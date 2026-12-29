import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, parseMarkdown } from '../src/index.js';

test('inline link with destination', () => {
  assert.equal(
    renderMarkdown('[docs](https://example.com)').html,
    '<p><a href="https://example.com">docs</a></p>',
  );
});

test('inline link with a title', () => {
  assert.equal(
    renderMarkdown('[docs](https://example.com "Home")').html,
    '<p><a href="https://example.com" title="Home">docs</a></p>',
  );
});

test('relative and fragment links are allowed', () => {
  assert.match(renderMarkdown('[a](./guide.md)').html, /href="\.\/guide\.md"/);
  assert.match(renderMarkdown('[a](#section)').html, /href="#section"/);
  assert.match(renderMarkdown('[a](/docs)').html, /href="\/docs"/);
});

test('links with angle bracket destinations', () => {
  assert.match(renderMarkdown('[a](<https://example.com/a b>)').html, /href="https:\/\/example\.com\/a b"/);
});

test('parentheses inside destinations are balanced', () => {
  const html = renderMarkdown('[a](https://example.com/wiki/Foo_(bar))').html;
  assert.match(html, /href="https:\/\/example\.com\/wiki\/Foo_\(bar\)"/);
});

test('reference links resolve through definitions', () => {
  const html = renderMarkdown('See [the docs][ref].\n\n[ref]: https://example.com/docs').html;
  assert.match(html, /<a href="https:\/\/example\.com\/docs">the docs<\/a>/);
  assert.doesNotMatch(html, /\[ref\]:/);
});

test('shortcut reference links', () => {
  const html = renderMarkdown('[home]\n\n[home]: https://example.com/').html;
  assert.match(html, /<a href="https:\/\/example\.com\/">home<\/a>/);
});

test('reference labels are case insensitive and normalised', () => {
  const html = renderMarkdown('[a][My   Ref]\n\n[my ref]: https://example.com/x').html;
  assert.match(html, /<a href="https:\/\/example\.com\/x">a<\/a>/);
});

test('undefined references stay literal', () => {
  assert.equal(renderMarkdown('[missing][nope]').html, '<p>[missing][nope]</p>');
});

test('reference definitions may carry titles', () => {
  const html = renderMarkdown('[a][r]\n\n[r]: https://example.com "T"').html;
  assert.match(html, /title="T"/);
});

test('images render with alt text', () => {
  assert.equal(
    renderMarkdown('![alt text](https://example.com/i.png)').html,
    '<p><img src="https://example.com/i.png" alt="alt text" /></p>',
  );
});

test('images may carry a title', () => {
  assert.match(renderMarkdown('![a](https://example.com/i.png "Cap")').html, /title="Cap"/);
});

test('autolinks inside angle brackets', () => {
  assert.equal(
    renderMarkdown('<https://example.com>').html,
    '<p><a href="https://example.com">https://example.com</a></p>',
  );
});

test('email autolinks gain a mailto scheme', () => {
  const html = renderMarkdown('<user@example.com>').html;
  assert.match(html, /href="mailto:user@example\.com"/);
});

test('GFM bare autolinks', () => {
  const html = renderMarkdown('visit https://example.com/a for more').html;
  assert.match(html, /<a href="https:\/\/example\.com\/a">https:\/\/example\.com\/a<\/a>/);
});

test('bare autolinks can be disabled', () => {
  const html = renderMarkdown('visit https://example.com', { gfm: { autolinks: false } }).html;
  assert.doesNotMatch(html, /<a /);
});

test('trailing punctuation is excluded from bare autolinks', () => {
  const html = renderMarkdown('See https://example.com.').html;
  assert.match(html, /href="https:\/\/example\.com"/);
  assert.match(html, /<\/a>\./);
});

test('malformed links stay literal', () => {
  assert.equal(renderMarkdown('[broken](unterminated').html, '<p>[broken](unterminated</p>');
  // An empty destination is valid CommonMark and renders an empty href.
  assert.equal(renderMarkdown('[no url]()').html, '<p><a href="">no url</a></p>');
});

test('an empty label still produces a link', () => {
  assert.match(renderMarkdown('[](https://example.com)').html, /<a href="https:\/\/example\.com"><\/a>/);
});

test('link text keeps inline formatting', () => {
  const html = renderMarkdown('[**bold** and *it*](https://example.com)').html;
  assert.match(html, /<strong>bold<\/strong> and <em>it<\/em>/);
});

test('reference definitions inside code fences are not consumed', () => {
  const html = renderMarkdown('```\n[a]: https://example.com\n```\n\n[a]').html;
  assert.match(html, /\[a\]/);
  assert.match(html, /\[a\]: https:\/\/example\.com/);
});

test('parseMarkdown keeps link nodes in the tree', () => {
  const ast = parseMarkdown('[x](https://example.com)');
  const link = ast.children[0].children[0];
  assert.equal(link.type, 'link');
  assert.equal(link.url, 'https://example.com');
  assert.equal(link.title, null);
});
