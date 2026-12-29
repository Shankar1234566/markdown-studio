import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify, createSlugger } from '../src/slug.js';

test('slugify lowercases and joins words with hyphens', () => {
  assert.equal(slugify('Hello World'), 'hello-world');
  assert.equal(slugify('  Extra   Spaces  '), 'extra-spaces');
});

test('slugify strips punctuation', () => {
  assert.equal(slugify('What is this?! (a "test")'), 'what-is-this-a-test');
  assert.equal(slugify("Don't panic"), 'dont-panic');
});

test('slugify preserves unicode letters', () => {
  assert.equal(slugify('Café Überschrift'), 'cafe-uberschrift');
  assert.equal(slugify('中文标题'), '中文标题');
  assert.equal(slugify('Привет мир'), 'привет-мир');
});

test('slugify collapses repeated separators', () => {
  assert.equal(slugify('a -- b   c'), 'a-b-c');
  assert.equal(slugify('---leading'), 'leading');
});

test('slugify returns an empty string when nothing usable remains', () => {
  assert.equal(slugify('!!!'), '');
  assert.equal(slugify(''), '');
  assert.equal(slugify('   '), '');
  assert.equal(slugify(null), '');
  assert.equal(slugify(undefined), '');
  assert.equal(slugify(42), '');
});

test('slugify truncates very long headings', () => {
  const long = 'word '.repeat(60).trim();
  const slug = slugify(long);
  assert.ok(slug.length <= 96, `expected <= 96, got ${slug.length}`);
  assert.ok(!slug.endsWith('-'));
});

test('slugger de-duplicates repeated headings', () => {
  const slugger = createSlugger();
  assert.equal(slugger.slugify('Setup'), 'setup');
  assert.equal(slugger.slugify('Setup'), 'setup-2');
  assert.equal(slugger.slugify('Setup'), 'setup-3');
});

test('slugger falls back for headings with no usable characters', () => {
  const slugger = createSlugger();
  assert.equal(slugger.slugify('!!!'), 'section');
  assert.equal(slugger.slugify('???'), 'section-2');
});

test('slugger supports a prefix and reset', () => {
  const slugger = createSlugger({ prefix: 'doc-' });
  assert.equal(slugger.slugify('Intro'), 'doc-intro');
  assert.deepEqual(slugger.used(), ['doc-intro']);
  slugger.reset();
  assert.deepEqual(slugger.used(), []);
  assert.equal(slugger.slugify('Intro'), 'doc-intro');
});

test('slugger accepts a custom fallback', () => {
  const slugger = createSlugger({ fallback: 'heading' });
  assert.equal(slugger.slugify('***'), 'heading');
});
