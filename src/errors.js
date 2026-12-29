/**
 * Typed error hierarchy for Markdown Studio.
 *
 * Every error raised by the library derives from {@link MarkdownError} so that
 * callers can catch a single base class while still being able to distinguish
 * configuration problems from parse problems.
 */

/** Base class for every error thrown by Markdown Studio. */
export class MarkdownError extends Error {
  /**
   * @param {string} message Human readable description of the failure.
   * @param {{cause?: unknown, code?: string}} [options] Extra fields.
   */
  constructor(message, options = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.code = options.code ?? 'MARKDOWN_ERROR';
  }
}

/** Thrown when the caller passes an unsupported option value. */
export class OptionError extends MarkdownError {
  /**
   * @param {string} message
   * @param {{path?: string, cause?: unknown}} [options]
   */
  constructor(message, options = {}) {
    super(message, { code: 'INVALID_OPTION', cause: options.cause });
    this.path = options.path;
  }
}

/** Thrown when the input document cannot be parsed. */
export class ParseError extends MarkdownError {
  /**
   * @param {string} message
   * @param {{line?: number, column?: number, cause?: unknown}} [options]
   */
  constructor(message, options = {}) {
    super(message, { code: 'PARSE_ERROR', cause: options.cause });
    this.line = options.line;
    this.column = options.column;
  }
}

/**
 * Wrap an arbitrary failure with positional context.
 *
 * @param {unknown} error Original error.
 * @param {number} line 1-based line number.
 * @param {number} [column] 1-based column number.
 * @returns {ParseError}
 */
export function withPosition(error, line, column) {
  if (error instanceof ParseError) return error;
  const reason = error instanceof Error ? error.message : String(error);
  return new ParseError(`${reason} (line ${line}${column ? `, column ${column}` : ''})`, {
    line,
    column,
    cause: error,
  });
}
