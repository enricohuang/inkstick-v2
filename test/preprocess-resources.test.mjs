import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { compileTextAsync, createMemoryIncludeResolver, preprocessText, preprocessTextAsync } from '@inkstick/core';

const root = 'handoff/desk.ink';
const sourceName = { sourceName: root };
const toSource = result => {
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('existence reports a resource without treating its contents as UML source', () => {
  const include = createMemoryIncludeResolver({ 'handoff/available.json': 'arbitrary data' });
  const result = preprocessText('A -> B: %file_exists("available.json") %file_exists("missing.json")', { ...sourceName, include });
  assert.equal(toSource(result), 'A -> B: 1 0');
  assert.deepEqual(Object.keys(result.value.sources), [root]);
});

test('numeric paths and preprocessing variables are forwarded to the resolver as display strings', () => {
  const calls = [];
  const result = preprocessText('!$file = "manifest"\nA -> B: %file_exists($file + ".json") %file_exists(42)', {
    ...sourceName, include: request => { calls.push(request); return { id: 'data/' + request.target, source: '' }; },
  });
  assert.equal(toSource(result), 'A -> B: 1 1');
  assert.deepEqual(calls, ['manifest.json', '42'].map(target => ({
    target, from: root, location: { file: root, line: 2, column: 1 },
  })));
});

test('sync and async execution evaluate both logical operands and skip inactive source branches', async () => {
  const source = ['!$count = 9', '!$count ?= %file_exists("unused")', '!if 0 && %file_exists("left")',
    'A -> B: %file_exists("inactive")', '!elseif %file_exists("right") || %file_exists("tail")',
    'A -> B: $count %file_exists("caption")', '!endif'].join('\n');
  const calls = [];
  const resolve = ({ target }) => {
    calls.push(target);
    return target === 'right' || target === 'caption' ? { id: target, source: '' } : undefined;
  };
  const expected = ['left', 'right', 'tail', 'caption'];
  const sync = preprocessText(source, { include: resolve });
  assert.deepEqual(calls.splice(0), expected);
  const async = await preprocessTextAsync(source, { include: async request => resolve(request) });
  assert.deepEqual(calls, expected);
  assert.equal(toSource(sync), 'A -> B: 9 1');
  assert.deepEqual(async, sync);
});

test('an async existence lookup uses the containing module as its resource base', async () => {
  const calls = [];
  const files = createMemoryIncludeResolver({
    'handoff/nested/rules.ink': 'class Dispatch\n!if %file_exists("routes.json")\nclass Ready\n!endif',
    'handoff/nested/routes.json': 'ready',
  });
  const result = await compileTextAsync('!include nested/rules.ink', {
    ...sourceName, include: async req => { calls.push([req.target, req.from]); return files(req); },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.nodes.map(node => node.id), ['Dispatch', 'Ready']);
  assert.deepEqual(calls, [['nested/rules.ink', root], ['routes.json', 'handoff/nested/rules.ink']]);
});

test('resource requests preserve inline position, log order and the random stream across awaits', async () => {
  const source = '!log Before %random(1,10)\n!log %file_exists("ready")\nA -> B: %random(1,10) %file_exists("ready")';
  const sync = preprocessText(source, { include: () => ({ id: 'ready', source: '' }), runtime: { seed: 8 } });
  const suspended = await preprocessTextAsync(source, {
    include: async () => ({ id: 'ready', source: '' }), runtime: { seed: 8 },
  });
  assert.deepEqual(suspended.value, sync.value);
  const final = 'A -> B: %random(1,10) %file_exists("ready")';
  const origin = suspended.value.lines[0].origins.filter(span => span.fixed).at(-1).location;
  assert.deepEqual([origin.line, origin.column], [3, final.indexOf('%file_exists') + 1]);
  assert.equal(suspended.value.logs[1].text, '1');
});

test('omitted capabilities, wrong call arity and async misuse retain separate source diagnostics', () => {
  const input = 'A -> B: %file_exists("available")';
  const missing = preprocessText(input, sourceName);
  assert.equal(missing.diagnostics[0].code, 'text-unsupported');
  assert.match(missing.diagnostics[0].hint, /include callback/);
  assert.equal(missing.diagnostics[0].location.column, 1);
  const arity = preprocessText('A -> B: %file_exists()');
  assert.equal(arity.diagnostics[0].message, 'Invalid argument count for %file_exists.');
  assert.equal(arity.diagnostics[0].location.column, 9);
  const async = preprocessText(input, { include: async () => undefined });
  assert.match(async.diagnostics[0].hint, /compileTextAsync/);
});

test('callback failures, invalid results and size limits use located resolver diagnostics', async () => {
  const source = '!include nested.ink';
  const denied = await preprocessTextAsync(source, {
    ...sourceName,
    include: async ({ target }) => {
      if (target !== 'nested.ink') throw new Error('temporarily unavailable');
      return { id: 'handoff/nested.ink', source: '\nA -> B: %file_exists("locked")' };
    },
  });
  assert.equal(denied.diagnostics[0].message, 'Cannot read resource locked: temporarily unavailable');
  assert.deepEqual(denied.diagnostics[0].location, { file: 'handoff/nested.ink', line: 2, column: 1 });
  assert.deepEqual(denied.diagnostics[0].expansionTrace, [{ file: root, line: 1, column: 1 }]);
  const bad = preprocessText('A -> B: %file_exists("empty")', { include: () => ({ id: '', source: 'data' }) });
  assert.equal(bad.diagnostics[0].message, 'Include resolver returned an invalid source.');
  const huge = preprocessText('A -> B: %file_exists("large")', {
    limits: { inputCharacters: 100 }, include: () => ({ id: 'large', source: 'x'.repeat(101) }),
  });
  assert.equal(huge.diagnostics[0].code, 'text-unsupported');
  assert.match(huge.diagnostics[0].message, /character budget/);
});

test('the CLI checks an explicit search path using its regular include resolver', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'inkstick-check-data-'));
  try {
    await writeFile(join(sandbox, 'manifest.json'), '{"route":"West"}');
    const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
    const source = 'A -> B: %file_exists("manifest.json") %file_exists("absent.json")';
    const output = execFileSync(process.execPath, [cli, 'compile', '-', '--include-path', sandbox], { input: source });
    assert.equal(JSON.parse(output).events[0].label, '1 0');
  } finally { await rm(sandbox, { recursive: true, force: true }); }
});

test('the live MCP checks only explicitly supplied resources', async () => {
  const client = new Client({ name: 'resource-presence', version: '1.0.0' });
  const path = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path], stderr: 'pipe' }));
  try {
    const diagram = 'A -> B: %file_exists("routes.json") %file_exists("other.json")';
    const result = await client.callTool({ name: 'inkstick_render', arguments: {
      diagram, format: 'svg', preprocess: { sourceName: root, modules: { 'handoff/routes.json': 'route data' } },
    } });
    assert.equal(result.isError, undefined, JSON.stringify(result.structuredContent));
    assert.equal(result.structuredContent.model.events[0].label, '1 0');
  } finally { await client.close(); }
});

test('the runnable presence example selects the supplied branch', () => {
  const example = fileURLToPath(new URL('../examples/preprocess-resource-check.mjs', import.meta.url));
  const result = execFileSync(process.execPath, [example], { encoding: 'utf8' });
  assert.equal(result, 'class Dispatch\nclass ExpressLane\nDispatch --> ExpressLane : route available\n');
});
