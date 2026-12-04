#!/usr/bin/env node
// fire mcp: zero-dependency MCP (Model Context Protocol) JSON-RPC 2.0 server over stdio.
// Supports both standard newline-delimited JSON-RPC (MCP 2024-11-05 / 2025-03-26) and Content-Length framing.
// Exposes Fire's agent tools: fire_find, fire_screen, fire_snippet, fire_lint, fire_lint_css, fire_lint_copy,
// fire_theme, fire_propose_check.
// Exports TOOLS and handleRequest(msg) for direct in-process testing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load as loadIndex, search as searchIndex, betterElsewhere, betterNote } from './find.mjs';
import { listScreens, loadScreen } from './screen.mjs';
import { getSnippet, FRAMEWORKS as SNIPPET_FRAMEWORKS } from './snippet.mjs';
import { lintText, prepareCatalog, findCatalog } from './lint-markup.mjs';
import { lintFiles as lintCssFiles, prepareContract, findContract, normPrefix } from './lint-css.mjs';
import { lintCopyText } from './lint-copy.mjs';
import { createTheme, themeCss, validateThemeInput, listLooks } from './theme.mjs';
import { check as checkProposal } from './lib/proposal.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const VERSION = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; } catch { return '0.0.0'; }
})();

let cachedIndex = null;
let cachedCatalog = null;
let cachedContract = null;
const getIndex = () => (cachedIndex ||= loadIndex());
const getCatalog = () => (cachedCatalog ||= prepareCatalog(JSON.parse(fs.readFileSync(findCatalog(), 'utf8'))));
const getContract = () => (cachedContract ||= prepareContract(JSON.parse(fs.readFileSync(findContract(), 'utf8'))));

export const TOOLS = [
  {
    name: 'fire_find',
    description: 'Search Fire components, patterns, layouts, website sections, templates and modules by what they do.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What the part is for (e.g. "approve a request", "filter a table").' },
        surface: { type: 'string', enum: ['app', 'website', 'phone', 'email'] },
        data: { type: 'string', enum: ['record', 'list', 'series', 'form', 'text', 'none'] },
        kind: { type: 'string', enum: ['component', 'pattern', 'section', 'template', 'module'] },
        limit: { type: 'integer', minimum: 1, maximum: 25, default: 5 },
      },
      required: ['query'],
    },
  },
  {
    name: 'fire_screen',
    description: 'List Fire reference screens or inspect one screen card + stripped structural HTML outline.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Reference screen id (e.g. "logs", "record", "site-home"). Omit when list=true.' },
        list: { type: 'boolean', description: 'Return the compact list of all reference screens.' },
        outline: { type: 'boolean', default: true, description: 'Include the stripped structural HTML outline.' },
      },
    },
  },
  {
    name: 'fire_snippet',
    description: 'Extract a Fire component live HTML specimen and transform it for html, react, vue or lit with card guidance.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Component or section id (e.g. "button", "card", "table", "dialog").' },
        framework: { type: 'string', enum: SNIPPET_FRAMEWORKS, default: 'html' },
        variant: { type: 'string', description: 'Optional variant/size/tone name to narrow the specimen.' },
      },
      required: ['id'],
    },
  },
  {
    name: 'fire_lint',
    description: 'Lint Fire markup (HTML, JSX/TSX, Vue or Lit) against Fire\'s catalogue, structural rules and framework traps.',
    inputSchema: {
      type: 'object',
      properties: {
        markup: { type: 'string', description: 'Inline source markup to lint.' },
        file: { type: 'string', description: 'Path to a file to lint (alternative to markup).' },
        filename: { type: 'string', default: 'snippet.html', description: 'Virtual filename for inline markup (.html, .tsx, .vue, .ts).' },
        surface: { type: 'string', enum: ['app', 'website', 'phone', 'email'] },
        copy: { type: 'boolean', default: false, description: 'Also run Fire copy / anti-slop checks.' },
      },
    },
  },
  {
    name: 'fire_lint_css',
    description: 'Lint product CSS against Fire\'s token contract.',
    inputSchema: {
      type: 'object',
      properties: {
        css: { type: 'string', description: 'Inline CSS text to lint.' },
        file: { type: 'string', description: 'Path to a CSS file to lint (alternative to css).' },
        filename: { type: 'string', default: 'fire-local.css' },
        prefix: { type: 'string', description: 'Product token prefix (e.g. "acme").' },
      },
    },
  },
  {
    name: 'fire_lint_copy',
    description: 'Run Fire\'s advisory copy and anti-slop linter (WRITING.md) on UI markup.',
    inputSchema: {
      type: 'object',
      properties: {
        markup: { type: 'string', description: 'Inline source markup to check.' },
        file: { type: 'string', description: 'Path to a file to check (alternative to markup).' },
        filename: { type: 'string', default: 'snippet.html' },
      },
    },
  },
  {
    name: 'fire_theme',
    description: 'Create, validate, compile to strict-CSP CSS, or list named Fire themes (fire/1).',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['create', 'css', 'validate', 'looks'] },
        look: { type: 'string', description: 'Named look for create (e.g. "steady", "operator", "folio").' },
        accent: { type: 'string', description: 'Hex accent colour (e.g. "#1f6feb").' },
        neutral: { type: 'string', enum: ['pure', 'cool', 'warm', 'tinted'] },
        brand: { type: 'string', description: 'Product brand name.' },
        type: { type: 'string', description: 'Named Fire type set.' },
        record: { type: 'object', description: 'fire/1 theme record object for css or validate.' },
        selector: { type: 'string', default: ':root', description: 'CSS selector for action="css".' },
      },
      required: ['action'],
    },
  },
  {
    name: 'fire_propose_check',
    description: 'Check a Fire component/extension proposal markdown document for required sections, lint and private leaks.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Proposal markdown text.' },
        file: { type: 'string', description: 'Path to a proposal markdown file (alternative to text).' },
      },
    },
  },
];

function toolResult(data, isError = false) {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return { content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) };
}

function callTool(name, args = {}) {
  switch (name) {
    case 'fire_find': {
      const query = String(args.query || '').trim();
      if (!query) return toolResult({ error: 'query is required' }, true);
      const db = getIndex();
      const opts = { surface: args.surface, data: args.data, kind: args.kind, limit: args.limit ?? 5 };
      const results = searchIndex(db, query, opts);
      const elsewhere = betterElsewhere(db, query, opts, results);
      const note = betterNote(args.surface, elsewhere, results.length > 0);
      return toolResult({ query, count: results.length, results, ...(note ? { note } : {}) });
    }
    case 'fire_screen': {
      if (args.list || !args.id) return toolResult({ screens: listScreens(ROOT) });
      return toolResult(loadScreen(args.id, { root: ROOT, outline: args.outline !== false }));
    }
    case 'fire_snippet': {
      if (!args.id) return toolResult({ error: 'id is required' }, true);
      return toolResult(getSnippet(args.id, { framework: args.framework || 'html', variant: args.variant || null, root: ROOT }));
    }
    case 'fire_lint': {
      let file = args.filename || 'snippet.html';
      let text = args.markup;
      if (args.file) {
        const abs = path.resolve(args.file);
        file = args.file;
        text = fs.readFileSync(abs, 'utf8');
      }
      if (typeof text !== 'string') return toolResult({ error: 'provide markup or file' }, true);
      const findings = lintText(file, text, getCatalog(), undefined, { surface: args.surface || null, copy: !!args.copy });
      const errors = findings.filter((f) => f.severity === 'error').length;
      const warnings = findings.length - errors;
      return toolResult({ file, errors, warnings, findings });
    }
    case 'fire_lint_css': {
      let file = args.filename || 'fire-local.css';
      let text = args.css;
      if (args.file) {
        const abs = path.resolve(args.file);
        file = args.file;
        text = fs.readFileSync(abs, 'utf8');
      }
      if (typeof text !== 'string') return toolResult({ error: 'provide css or file' }, true);
      const prefixes = args.prefix ? [normPrefix(args.prefix)].filter(Boolean) : [];
      const findings = lintCssFiles([{ file, text }], { contract: getContract(), prefixesFor: () => prefixes });
      const errors = findings.filter((f) => f.severity === 'error').length;
      const warnings = findings.length - errors;
      return toolResult({ file, errors, warnings, findings });
    }
    case 'fire_lint_copy': {
      let file = args.filename || 'snippet.html';
      let text = args.markup;
      if (args.file) {
        const abs = path.resolve(args.file);
        file = args.file;
        text = fs.readFileSync(abs, 'utf8');
      }
      if (typeof text !== 'string') return toolResult({ error: 'provide markup or file' }, true);
      const findings = lintCopyText(file, text);
      return toolResult({ file, warnings: findings.length, findings });
    }
    case 'fire_theme': {
      const action = args.action;
      if (action === 'looks') return toolResult({ looks: listLooks() });
      if (action === 'create') {
        return toolResult(createTheme({ look: args.look, accent: args.accent, neutral: args.neutral, brand: args.brand, type: args.type }));
      }
      if (action === 'css') {
        if (!args.record) return toolResult({ error: 'record is required for action="css"' }, true);
        return toolResult({ css: themeCss(args.record, { selector: args.selector || ':root' }) });
      }
      if (action === 'validate') {
        if (!args.record) return toolResult({ error: 'record is required for action="validate"' }, true);
        return toolResult(validateThemeInput(args.record));
      }
      return toolResult({ error: `unknown theme action "${action}"` }, true);
    }
    case 'fire_propose_check': {
      let text = args.text;
      let file = args.file || 'proposal.md';
      if (args.file) text = fs.readFileSync(path.resolve(args.file), 'utf8');
      if (typeof text !== 'string') return toolResult({ error: 'provide text or file' }, true);
      return toolResult(checkProposal(text, { fireRoot: ROOT, file }));
    }
    default:
      return null;
  }
}

/** Handle a single JSON-RPC 2.0 MCP message in-process. Returns a JSON-RPC response object, or null for notifications. */
export function handleRequest(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
  }
  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined;
  const reply = (result) => (hasId ? { jsonrpc: '2.0', id: msg.id, result } : null);
  const fail = (code, message) => (hasId ? { jsonrpc: '2.0', id: msg.id, error: { code, message } } : null);

  switch (msg.method) {
    case 'initialize':
      return reply({
        protocolVersion: msg.params?.protocolVersion || '2025-03-26',
        capabilities: { tools: {} },
        serverInfo: { name: 'fire-design', version: VERSION },
      });
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null;
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      const name = msg.params?.name;
      const args = msg.params?.arguments ?? {};
      try {
        const res = callTool(name, args);
        if (res === null) return fail(-32602, `Unknown tool: ${name}`);
        return reply(res);
      } catch (e) {
        return reply(toolResult({ error: e.message }, true));
      }
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

/** Run the stdio transport supporting both newline-delimited JSON-RPC and Content-Length framing. */
export function serveStdio(input = process.stdin, output = process.stdout) {
  let buf = Buffer.alloc(0);
  let framing = 'ndjson';

  const send = (resp) => {
    if (!resp) return;
    const payload = JSON.stringify(resp);
    if (framing === 'content-length') {
      const len = Buffer.byteLength(payload, 'utf8');
      output.write(`Content-Length: ${len}\r\n\r\n${payload}`);
    } else {
      output.write(`${payload}\n`);
    }
  };

  const dispatch = (raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    let msg;
    try { msg = JSON.parse(trimmed); } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    send(handleRequest(msg));
  };

  input.on('data', (chunk) => {
    buf = Buffer.concat([buf, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8')]);
    for (;;) {
      // Check for Content-Length header framing
      const headPreview = buf.subarray(0, 64).toString('utf8');
      if (/^Content-Length:/i.test(headPreview)) {
        framing = 'content-length';
        const sep = buf.indexOf('\r\n\r\n');
        if (sep < 0) break;
        const header = buf.subarray(0, sep).toString('utf8');
        const m = /Content-Length:\s*(\d+)/i.exec(header);
        if (!m) { buf = buf.subarray(sep + 4); continue; }
        const len = Number(m[1]);
        const total = sep + 4 + len;
        if (buf.length < total) break;
        const body = buf.subarray(sep + 4, total).toString('utf8');
        buf = buf.subarray(total);
        dispatch(body);
        continue;
      }
      // Standard newline-delimited JSON-RPC
      const nl = buf.indexOf('\n');
      if (nl < 0) break;
      const line = buf.subarray(0, nl).toString('utf8');
      buf = buf.subarray(nl + 1);
      if (line.trim()) {
        framing = 'ndjson';
        dispatch(line);
      }
    }
  });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('usage: fire mcp\nRuns Fire\'s JSON-RPC 2.0 MCP server over stdio.');
    process.exit(0);
  }
  serveStdio();
}
