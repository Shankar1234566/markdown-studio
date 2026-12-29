import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOptions, DEFAULT_OPTIONS, validateDocument } from '../src/options.js';
import { OptionError } from '../src/errors.js';

test('normalizeOptions returns frozen defaults when called with nothing', () => {
  const options = normalizeOptions();
  assert.equal(options, DEFAULT_OPTIONS);
  assert.ok(Object.isFrozen(options));
  assert.ok(Object.isFrozen(options.toc));
  assert.ok(Object.isFrozen(options.sanitize));
});

test('normalizeOptions merges nested sections over the defaults', () => {
  const options = normalizeOptions({ toc: { maxLevel: 4 }, breaks: true });
  assert.equal(options.toc.maxLevel, 4);
  assert.equal(options.toc.minLevel, 1);
  assert.equal(options.toc.enabled, true);
  assert.equal(options.breaks, true);
});

test('normalizeOptions rejects unknown top level options', () => {
  assert.throws(() => normalizeOptions({ tocx: true }), OptionError);
  assert.throws(() => normalizeOptions({ headingids: true }), OptionError);
});

test('normalizeOptions rejects unknown nested options', () => {
  assert.throws(() => normalizeOptions({ toc: { level: 3 } }), OptionError);
  assert.throws(() => normalizeOptions({ gfm: { tables2: true } }), OptionError);
});

test('normalizeOptions validates types', () => {
  assert.throws(() => normalizeOptions({ breaks: 'yes' }), OptionError);
  assert.throws(() => normalizeOptions({ headingIds: 1 }), OptionError);
  assert.throws(() => normalizeOptions({ toc: 'all' }), OptionError);
  assert.throws(() => normalizeOptions('options'), OptionError);
  assert.throws(() => normalizeOptions([]), OptionError);
});

test('normalizeOptions validates toc levels and their ordering', () => {
  assert.throws(() => normalizeOptions({ toc: { minLevel: 0 } }), OptionError);
  assert.throws(() => normalizeOptions({ toc: { maxLevel: 7 } }), OptionError);
  assert.throws(() => normalizeOptions({ toc: { minLevel: 4, maxLevel: 2 } }), /must not exceed/);
});

test('normalizeOptions validates sanitisation settings', () => {
  assert.throws(() => normalizeOptions({ sanitize: { allowedSchemes: [] } }), OptionError);
  assert.throws(() => normalizeOptions({ sanitize: { allowedSchemes: ['https ok'] } }), OptionError);
  const options = normalizeOptions({ sanitize: { allowedSchemes: ['HTTPS', 'https', 'ftp'] } });
  assert.deepEqual([...options.sanitize.allowedSchemes], ['https', 'ftp']);
});

test('normalizeOptions validates identifier-like strings', () => {
  assert.throws(() => normalizeOptions({ headingIdPrefix: 'bad prefix' }), OptionError);
  assert.throws(() => normalizeOptions({ code: { languagePrefix: 'x"y' } }), OptionError);
  assert.equal(normalizeOptions({ headingIdPrefix: 'doc_' }).headingIdPrefix, 'doc_');
});

test('normalizeOptions validates maxInputLength', () => {
  assert.throws(() => normalizeOptions({ maxInputLength: 0 }), OptionError);
  assert.throws(() => normalizeOptions({ maxInputLength: 1.5 }), OptionError);
  assert.equal(normalizeOptions({ maxInputLength: 100 }).maxInputLength, 100);
});

test('error messages name the offending option path', () => {
  try {
    normalizeOptions({ toc: { minLevel: 'one' } });
    assert.fail('expected OptionError');
  } catch (error) {
    assert.ok(error instanceof OptionError);
    assert.equal(error.path, 'toc.minLevel');
    assert.match(error.message, /toc\.minLevel/);
    assert.equal(error.code, 'INVALID_OPTION');
  }
});

test('validateDocument requires a string', () => {
  const options = normalizeOptions();
  assert.throws(() => validateDocument(null, options), OptionError);
  assert.throws(() => validateDocument(undefined, options), OptionError);
  assert.throws(() => validateDocument(123, options), OptionError);
  assert.equal(validateDocument('# ok', options), '# ok');
});

test('validateDocument enforces the configured size limit', () => {
  const options = normalizeOptions({ maxInputLength: 10 });
  assert.throws(() => validateDocument('x'.repeat(11), options), /limit is 10/);
  assert.equal(validateDocument('x'.repeat(10), options), 'x'.repeat(10));
});
