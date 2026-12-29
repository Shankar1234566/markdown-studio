import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, escapeHtml, sanitizeUrl } from '../src/index.js';

// Adversarial inputs.  The rules under test: nothing produced by these cases
// may contain an executable tag, an event handler attribute, or a script
// scheme in a URL.

test('raw script tags are escaped', () => {
  const { html } = renderMarkdown('<script>alert(1)</script>');
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /&lt;script&gt;/);
});

test('inline event handlers are escaped', () => {
  const { html } = renderMarkdown('<img src=x onerror=alert(1)>');
  assert.doesNotMatch(html, /<img/i);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('iframe and object tags are escaped', () => {
  const { html } = renderMarkdown('<iframe src="https://evil.example"></iframe>\n\n<object data="x"></object>');
  assert.doesNotMatch(html, /<iframe|<object/i);
});

test('javascript links are not emitted', () => {
  const { html } = renderMarkdown('[click](javascript:alert(1))');
  assert.doesNotMatch(html, /href="javascript/i);
  assert.doesNotMatch(html, /<a /);
});

test('case and whitespace obfuscation of javascript urls', () => {
  for (const url of [
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'javascript\t:alert(1)',
    'jav\tascript:alert(1)',
    'java\nscript:alert(1)',
  ]) {
    const { html } = renderMarkdown(`[x](${url})`);
    assert.doesNotMatch(html, /<a /, `link emitted for ${JSON.stringify(url)}`);
  }
});

test('data and vbscript urls are rejected', () => {
  const { html } = renderMarkdown('[a](data:text/html;base64,PHNjcmlwdD4=)\n\n[b](vbscript:msgbox(1))');
  assert.doesNotMatch(html, /<a /);
});

test('unsafe image sources are not emitted', () => {
  const { html } = renderMarkdown('![x](javascript:alert(1))');
  assert.doesNotMatch(html, /<img/);
});

test('unsafe URLs keep their source text visible', () => {
  const { html } = renderMarkdown('[click me](javascript:alert(1))');
  assert.match(html, /click me/);
});

test('html inside headings is escaped', () => {
  const { html } = renderMarkdown('# <b>bold</b>');
  assert.doesNotMatch(html, /<b>/);
  assert.match(html, /&lt;b&gt;bold&lt;\/b&gt;/);
});

test('html inside table cells is escaped', () => {
  const { html } = renderMarkdown('| a |\n| - |\n| <script>x</script> |');
  assert.doesNotMatch(html, /<script>/);
});

test('html inside link text is escaped', () => {
  const { html } = renderMarkdown('[<script>x</script>](https://example.com)');
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test('attribute breakout via quote is neutralised', () => {
  const { html } = renderMarkdown('# heading " onmouseover="alert(1)');
  // The heading tag may only ever carry its generated id attribute; the
  // hostile text stays escaped character data.
  assert.ok(html.startsWith('<h1 id="heading-onmouseover-alert-1">'), html);
  assert.match(html, /heading &quot; onmouseover=&quot;alert\(1\)/);
});

test('image alt text cannot break out of the attribute', () => {
  const { html } = renderMarkdown('![x" onerror="alert(1)](https://example.com/i.png)');
  // Quotes inside the alt text are escaped, so no new attribute can start.
  assert.match(html, /alt="x&quot; onerror=&quot;alert\(1\)" \/>/);
});

test('html passthrough requires explicit opt-in', () => {
  const { html } = renderMarkdown('<div>raw</div>');
  assert.doesNotMatch(html, /^<div>/m);
  const optIn = renderMarkdown('<div>raw</div>', { sanitize: { allowUnsafeHtml: true } });
  assert.match(optIn.html, /<div>raw<\/div>/);
});

test('raw HTML blocks never execute scripts when opted in with a script tag', () => {
  // Opting in is explicitly unsafe; the test documents the behaviour so a
  // future change to the default cannot go unnoticed.
  const { html } = renderMarkdown('<script>alert(1)</script>', { sanitize: { allowUnsafeHtml: true } });
  assert.match(html, /<script>alert\(1\)<\/script>/);
  const safe = renderMarkdown('<script>alert(1)</script>');
  assert.doesNotMatch(safe.html, /<script>/);
});

test('custom scheme allow-lists still block script schemes', () => {
  const { html } = renderMarkdown('[a](javascript:x)', { sanitize: { allowedSchemes: ['ftp'] } });
  assert.doesNotMatch(html, /<a /);
  const ftp = renderMarkdown('[a](ftp://host/f)', { sanitize: { allowedSchemes: ['ftp'] } });
  assert.match(ftp.html, /href="ftp:\/\/host\/f"/);
});

test('helpers are exported for callers that render their own markup', () => {
  assert.equal(escapeHtml('<x>'), '&lt;x&gt;');
  assert.equal(sanitizeUrl('javascript:x'), '');
  assert.equal(sanitizeUrl('https://ok'), 'https://ok');
});

test('a document consisting only of dangerous content produces no script', () => {
  const payload = [
    '<script src="https://evil.example/x.js"></script>',
    '<img src=x onerror=fetch("//evil.example")>',
    '[x](javascript:void(0))',
    '```html\n<script>alert(1)</script>\n```',
    '# <svg onload=alert(1)>',
  ].join('\n\n');
  const { html } = renderMarkdown(payload);
  assert.doesNotMatch(html, /<script|<img|<svg/i);
  assert.doesNotMatch(html, /href="javascript/i);
  assert.match(html, /&lt;script/);
});
