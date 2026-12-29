#!/usr/bin/env node
/**
 * Markdown Studio command line interface.
 *
 * ```
 * markdown-studio render README.md            # HTML to stdout
 * markdown-studio toc README.md               # table of contents HTML
 * markdown-studio lint README.md              # findings, one per line
 * cat doc.md | markdown-studio render -       # read from stdin
 * ```
 *
 * Exit codes:
 *   0  success (lint: no error-severity findings)
 *   1  lint reported at least one error-severity finding
 *   2  usage or configuration error (bad flags, missing file, invalid input)
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMarkdown, generateToc, parseMarkdown, VERSION } from '../src/index.js';
import { lint, summarize, formatFindings } from '../src/lint.js';
import { stringifyMarkdown } from '../src/serialize.js';

const USAGE = `Markdown Studio v${VERSION} - Markdown to HTML toolkit

Usage:
  markdown-studio <command> [options] [file]

Commands:
  render   Parse Markdown and print HTML (default command)
  toc      Print the table of contents HTML only
  lint     Print lint findings ("line: severity: message [rule]")
  fmt      Print the normalised Markdown source (AST round-trip)

Options:
  -h, --help          Show this help
  -v, --version       Show the version
  -o, --output FILE   Write to FILE instead of stdout
  --no-toc            Do not include the table of contents in rendered HTML
  --setext            Use setext headings when formatting (fmt only)
  --json              Emit lint findings as JSON (lint only)
  --strict            Lint exits 1 on warnings as well as errors
  -                  Read the document from stdin

Exit codes: 0 success, 1 lint errors found, 2 usage or input error.
`;

/**
 * Parse argv into a command descriptor.
 *
 * @param {string[]} argv Arguments after the executable name.
 * @returns {{command: string, file: string|null, flags: Record<string, boolean>, output: string|null, error: string|null}}
 */
export function parseArgs(argv) {
  const result = { command: 'render', file: null, flags: {}, output: null, error: null };
  const commands = new Set(['render', 'toc', 'lint', 'fmt']);
  let positionals = 0;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '-h' || arg === '--help') {
      result.flags.help = true;
    } else if (arg === '-v' || arg === '--version') {
      result.flags.version = true;
    } else if (arg === '-o' || arg === '--output') {
      const value = argv[index + 1];
      if (value === undefined) {
        result.error = `${arg} requires a file path`;
        return result;
      }
      result.output = value;
      index += 1;
    } else if (arg.startsWith('--')) {
      const name = arg.slice(2);
      const known = ['no-toc', 'setext', 'json', 'strict'];
      if (!known.includes(name)) {
        result.error = `Unknown option: ${arg}`;
        return result;
      }
      result.flags[name] = true;
    } else if (arg === '-' && positionals === 0) {
      result.file = '-';
      positionals += 1;
    } else if (positionals === 0 && commands.has(arg)) {
      result.command = arg;
      positionals += 1;
    } else if (positionals === 0) {
      // Bare filename: treat as the default `render` command.
      result.file = arg;
      positionals += 1;
    } else if (positionals === 1) {
      result.file = arg;
      positionals += 1;
    } else {
      result.error = `Unexpected argument: ${arg}`;
      return result;
    }
  }

  return result;
}

/**
 * Read the document from a file path or stdin (`-`).
 *
 * @param {string|null} file
 * @param {{readStdin?: () => string}} [io] Injection point for tests.
 * @returns {{source: string|null, error: string|null}}
 */
export function readInput(file, io = {}) {
  if (file === null) return { source: null, error: 'A file path is required (use - for stdin)' };
  if (file === '-') {
    if (typeof io.readStdin === 'function') {
      try {
        return { source: io.readStdin(), error: null };
      } catch (error) {
        return { source: null, error: `Failed to read stdin: ${error.message}` };
      }
    }
    try {
      return { source: readFileSync(0, 'utf8'), error: null };
    } catch (error) {
      return { source: null, error: `Failed to read stdin: ${error.message}` };
    }
  }
  try {
    return { source: readFileSync(file, 'utf8'), error: null };
  } catch (error) {
    const reason = error.code === 'ENOENT' ? 'file not found' : error.message;
    return { source: null, error: `Cannot read ${file}: ${reason}` };
  }
}

/**
 * Run one CLI invocation.
 *
 * @param {string[]} argv Arguments after the executable name.
 * @param {{stdout?: (text: string) => void, stderr?: (text: string) => void, readStdin?: () => string}} [io]
 * @returns {number} Process exit code.
 */
export function run(argv, io = {}) {
  const out = io.stdout ?? ((text) => process.stdout.write(text));
  const err = io.stderr ?? ((text) => process.stderr.write(text));
  const args = parseArgs(argv);

  if (args.flags.help) {
    out(USAGE);
    return 0;
  }
  if (args.flags.version) {
    out(`${VERSION}\n`);
    return 0;
  }
  if (args.error) {
    err(`Error: ${args.error}\n\n${USAGE}`);
    return 2;
  }

  const { source, error } = readInput(args.file, io);
  if (error) {
    err(`Error: ${error}\n`);
    return 2;
  }

  try {
    switch (args.command) {
      case 'render': {
        const result = renderMarkdown(source, args.flags['no-toc'] ? { toc: { enabled: false } } : {});
        out(args.flags['no-toc'] ? `${result.html}\n` : `${result.toc ? `${result.toc}\n\n` : ''}${result.html}\n`);
        return 0;
      }
      case 'toc': {
        const { html } = generateToc(source);
        out(html ? `${html}\n` : '');
        return 0;
      }
      case 'lint': {
        const findings = lint(source);
        if (args.flags.json) {
          out(`${JSON.stringify({ findings, summary: summarize(findings) }, null, 2)}\n`);
        } else if (findings.length > 0) {
          out(`${formatFindings(findings)}\n`);
        }
        const summary = summarize(findings);
        if (!args.flags.json) out(`${summary.error} error(s), ${summary.warning} warning(s), ${summary.info} info\n`);
        if (summary.error > 0) return 1;
        if (args.flags.strict && summary.warning > 0) return 1;
        return 0;
      }
      case 'fmt': {
        const tree = parseMarkdown(source);
        out(stringifyMarkdown(tree, args.flags.setext ? { headingStyle: 'setext' } : {}));
        return 0;
      }
      default:
        err(`Error: unknown command ${args.command}\n`);
        return 2;
    }
  } catch (cause) {
    err(`Error: ${cause && cause.message ? cause.message : String(cause)}\n`);
    return 2;
  }
}

// Only execute when invoked directly (not when imported by tests).
const invokedDirectly =
  process.argv[1] !== undefined && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);

if (invokedDirectly) {
  process.exitCode = run(process.argv.slice(2));
}
