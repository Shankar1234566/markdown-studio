/**
 * Lightweight, dependency free syntax highlighting.
 *
 * The highlighter is intentionally small: it recognises comments, strings,
 * numbers, keywords and a handful of language specific constructs for the
 * languages most often embedded in Markdown documents.  Unknown languages fall
 * back to plain (escaped) output, so highlighting can never break rendering.
 *
 * Output is HTML with `<span class="tok tok-<type>">` wrappers; all content is
 * escaped before it is emitted.
 */

import { escapeCode } from './sanitize/escape.js';

/** Token classes emitted by the highlighter. */
export const TOKEN_TYPES = Object.freeze({
  comment: 'comment',
  string: 'string',
  number: 'number',
  keyword: 'keyword',
  literal: 'literal',
  function: 'function',
  variable: 'variable',
  attribute: 'attribute',
  tag: 'tag',
  key: 'key',
  operator: 'operator',
  punctuation: 'punctuation',
});

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
  'default', 'delete', 'do', 'else', 'export', 'extends', 'finally', 'for', 'function',
  'if', 'import', 'in', 'instanceof', 'let', 'new', 'of', 'return', 'static', 'super',
  'switch', 'this', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
  'implements', 'interface', 'package', 'private', 'protected', 'public',
]);
const JS_LITERALS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
  'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in',
  'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while',
  'with', 'yield', 'match', 'case',
]);
const PY_LITERALS = new Set(['True', 'False', 'None', 'self', 'cls']);

const SHELL_KEYWORDS = new Set([
  'if', 'then', 'elif', 'else', 'fi', 'for', 'in', 'do', 'done', 'while', 'until',
  'case', 'esac', 'function', 'select', 'time', 'return', 'exit', 'local', 'export',
]);

const JSON_LITERALS = new Set(['true', 'false', 'null']);

/**
 * Rule tables per language family.  Rules are tried in order at the cursor.
 *
 * @type {Record<string, {type: string, pattern: RegExp}[]>}
 */
const RULES = {
  javascript: [
    { type: TOKEN_TYPES.comment, pattern: /\/\/[^\n]*/y },
    { type: TOKEN_TYPES.comment, pattern: /\/\*[\s\S]*?(?:\*\/|$)/y },
    { type: TOKEN_TYPES.string, pattern: /`(?:\\[\s\S]|[^`\\])*(?:`|$)/y },
    { type: TOKEN_TYPES.string, pattern: /"(?:\\.|[^"\\\n])*(?:"|$)/y },
    { type: TOKEN_TYPES.string, pattern: /'(?:\\.|[^'\\\n])*(?:'|$)/y },
    { type: TOKEN_TYPES.number, pattern: /\b(?:0[xXbBoO][0-9a-fA-F_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?)\b/y },
    { type: TOKEN_TYPES.function, pattern: /[A-Za-z_$][\w$]*(?=\s*\()/y },
    { type: TOKEN_TYPES.keyword, pattern: new RegExp(`\\b(?:${[...JS_KEYWORDS].join('|')})\\b`, 'y') },
    { type: TOKEN_TYPES.literal, pattern: new RegExp(`\\b(?:${[...JS_LITERALS].join('|')})\\b`, 'y') },
    { type: TOKEN_TYPES.operator, pattern: /=>|===|!==|==|!=|<=|>=|&&|\|\||[+\-*/%<>!&|^~?=]+/y },
    { type: TOKEN_TYPES.punctuation, pattern: /[{}[\]();,.:]/y },
  ],
  python: [
    { type: TOKEN_TYPES.comment, pattern: /#[^\n]*/y },
    { type: TOKEN_TYPES.string, pattern: /(?:[rRbBuUfF]{0,2})(?:'''[\s\S]*?(?:'''|$)|"""[\s\S]*?(?:"""|$))/y },
    { type: TOKEN_TYPES.string, pattern: /(?:[rRbBuUfF]{0,2})"(?:\\.|[^"\\\n])*(?:"|$)/y },
    { type: TOKEN_TYPES.string, pattern: /(?:[rRbBuUfF]{0,2})'(?:\\.|[^'\\\n])*(?:'|$)/y },
    { type: TOKEN_TYPES.attribute, pattern: /@[\w.]+/y },
    { type: TOKEN_TYPES.number, pattern: /\b(?:0[xXbBoO][0-9a-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?j?)\b/y },
    { type: TOKEN_TYPES.function, pattern: /[A-Za-z_]\w*(?=\s*\()/y },
    { type: TOKEN_TYPES.keyword, pattern: new RegExp(`\\b(?:${[...PY_KEYWORDS].join('|')})\\b`, 'y') },
    { type: TOKEN_TYPES.literal, pattern: new RegExp(`\\b(?:${[...PY_LITERALS].join('|')})\\b`, 'y') },
    { type: TOKEN_TYPES.operator, pattern: /==|!=|<=|>=|[-+*/%<>!=&|^~]+/y },
    { type: TOKEN_TYPES.punctuation, pattern: /[{}[\]();,.:]/y },
  ],
  json: [
    { type: TOKEN_TYPES.key, pattern: /"(?:\\.|[^"\\])*"(?=\s*:)/y },
    { type: TOKEN_TYPES.string, pattern: /"(?:\\.|[^"\\])*"/y },
    { type: TOKEN_TYPES.number, pattern: /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y },
    { type: TOKEN_TYPES.literal, pattern: new RegExp(`\\b(?:${[...JSON_LITERALS].join('|')})\\b`, 'y') },
    { type: TOKEN_TYPES.punctuation, pattern: /[{}[\],:]/y },
  ],
  shell: [
    { type: TOKEN_TYPES.comment, pattern: /#[^\n]*/y },
    { type: TOKEN_TYPES.string, pattern: /"(?:\\.|[^"\\])*(?:"|$)/y },
    { type: TOKEN_TYPES.string, pattern: /'(?:[^'])*(?:'|$)/y },
    { type: TOKEN_TYPES.variable, pattern: /\$\{[^}]*\}|\$[A-Za-z_]\w*|\$[@*?$#0-9]/y },
    { type: TOKEN_TYPES.keyword, pattern: new RegExp(`\\b(?:${[...SHELL_KEYWORDS].join('|')})\\b`, 'y') },
    { type: TOKEN_TYPES.number, pattern: /\b\d+\b/y },
    { type: TOKEN_TYPES.function, pattern: /\b[\w./-]+(?=\s)/y },
    { type: TOKEN_TYPES.operator, pattern: /\|\||&&|[|&<>=!]+/y },
    { type: TOKEN_TYPES.punctuation, pattern: /[{}()[\];]/y },
  ],
  css: [
    { type: TOKEN_TYPES.comment, pattern: /\/\*[\s\S]*?(?:\*\/|$)/y },
    { type: TOKEN_TYPES.string, pattern: /"(?:\\.|[^"\\])*(?:"|$)/y },
    { type: TOKEN_TYPES.string, pattern: /'(?:\\.|[^'\\])*(?:'|$)/y },
    { type: TOKEN_TYPES.keyword, pattern: /@[\w-]+/y },
    { type: TOKEN_TYPES.attribute, pattern: /[-a-zA-Z]+(?=\s*:)/y },
    { type: TOKEN_TYPES.number, pattern: /-?\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|fr|deg)?/y },
    { type: TOKEN_TYPES.function, pattern: /[\w-]+(?=\()/y },
    { type: TOKEN_TYPES.punctuation, pattern: /[{}();:,]/y },
  ],
  markup: [
    { type: TOKEN_TYPES.comment, pattern: /<!--[\s\S]*?(?:-->|$)/y },
    { type: TOKEN_TYPES.string, pattern: /"(?:\\.|[^"\\])*(?:"|$)/y },
    { type: TOKEN_TYPES.string, pattern: /'(?:\\.|[^'\\])*(?:'|$)/y },
    { type: TOKEN_TYPES.tag, pattern: /<\/?[A-Za-z][\w:-]*/y },
    { type: TOKEN_TYPES.attribute, pattern: /[A-Za-z_][\w:.-]*(?==)/y },
    { type: TOKEN_TYPES.punctuation, pattern: /[<>/=]/y },
  ],
};

/** Aliases mapped to a rule table. */
const LANGUAGE_ALIASES = {
  js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'javascript', tsx: 'javascript', typescript: 'javascript', javascript: 'javascript',
  node: 'javascript', es6: 'javascript',
  py: 'python', python: 'python', python3: 'python',
  json: 'json', jsonc: 'json',
  sh: 'shell', bash: 'shell', shell: 'shell', zsh: 'shell', console: 'shell', shellsession: 'shell',
  css: 'css', scss: 'css', less: 'css',
  html: 'markup', xml: 'markup', svg: 'markup', markup: 'markup', vue: 'markup',
};

/** Languages the built-in highlighter understands. */
export const SUPPORTED_LANGUAGES = Object.freeze(Object.keys(LANGUAGE_ALIASES));

/**
 * Highlight source code as HTML.
 *
 * @param {string} code Raw code block content.
 * @param {string} [language] Language id from the fence info string.
 * @returns {string} Escaped HTML, with token spans when the language is known.
 */
export function highlight(code, language) {
  if (typeof code !== 'string' || code === '') return escapeCode(code ?? '');
  const key = typeof language === 'string' ? language.toLowerCase().trim() : '';
  const family = LANGUAGE_ALIASES[key];
  const rules = family ? RULES[family] : null;
  if (!rules) return escapeCode(code);

  let html = '';
  let cursor = 0;
  let plainStart = 0;

  const flushPlain = (until) => {
    if (until > plainStart) html += escapeCode(code.slice(plainStart, until));
  };

  while (cursor < code.length) {
    const rule = matchRule(code, cursor, rules);
    if (!rule) {
      cursor += 1;
      continue;
    }
    flushPlain(cursor);
    html += `<span class="tok tok-${rule.type}">${escapeCode(rule.value)}</span>`;
    cursor = rule.end;
    plainStart = cursor;
  }
  flushPlain(code.length);
  return html;
}

/**
 * @param {string} code
 * @param {number} cursor
 * @param {{type: string, pattern: RegExp}[]} rules
 * @returns {{type: string, value: string, end: number}|null}
 */
function matchRule(code, cursor, rules) {
  for (const rule of rules) {
    rule.pattern.lastIndex = cursor;
    const match = rule.pattern.exec(code);
    if (match && match.index === cursor && match[0].length > 0) {
      return { type: rule.type, value: match[0], end: cursor + match[0].length };
    }
  }
  return null;
}
