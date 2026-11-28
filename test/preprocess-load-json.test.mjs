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

const root = 'dispatch/main.ink';
const payload = '{"9":"west","2":"north","status":"draft","status":"ready","batch":90071992547409937}';
const contents = { 'dispatch/schedule.json': payload };
const options = { sourceName: root, include: createMemoryIncludeResolver(contents) };

function expand(source, optionsValue = options) {
  const result = preprocessText(source, optionsValue);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
}

test('external JSON data retains duplicate names, own order and exact numerals', () => {
  const source = '!$data = %load_json("schedule.json")\n' +
    'A -> B: %get_json_keys($data) %size($data) $data.status $data.batch\nB --> A: $data';
  assert.equal(expand(source), 'A -> B: ["9","2","status","status","batch"] 5 ready 90071992547409937\nB --> A: ' + payload);
  assert.deepEqual(Object.keys(preprocessText(source, options).value.sources), [root]);
});

test('loaded scalar strings, booleans, null and numeric tokens retain JSON type', () => {
  const include = createMemoryIncludeResolver({ s: '"west"', n: '2.50e-17', t: 'true', z: 'null' });
  const source = ['!$s = %load_json("s")', '!$n = %load_json("n")', '!$t = %load_json("t")', '!$z = %load_json("z")',
    'A -> B: %get_json_type($s) %get_json_type($n) %get_json_type($t) %get_json_type($z)',
    'B --> A: %size($s) %strlen($s) $n $t $z'].join('\n');
  assert.equal(expand(source, { include }), 'A -> B: string number boolean json\nB --> A: 0 4 2.50e-17 true null');
});

test('the async resolver receives the containing module and can serve a structured data panel', async () => {
  const calls = [];
  const files = createMemoryIncludeResolver({
    'dispatch/sections/route.ink': '!$data = %load_json("schedule.json")\njson Schedule $data',
    'dispatch/sections/schedule.json': payload,
  });
  const source = '!include sections/route.ink\nclass Desk\nDesk --> Schedule';
  const result = await compileTextAsync(source, { sourceName: root, include: async request => {
    calls.push([request.target, request.from]);
    return files(request);
  } });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(calls, [['sections/route.ink', root], ['schedule.json', 'dispatch/sections/route.ink']]);
  const json = result.input.nodes.find(node => node.id === 'Schedule').jsonData;
  assert.deepEqual(json.entries.slice(2).map(row => [row.key, row.value.value]), [
    ['status', 'draft'], ['status', 'ready'], ['batch', '90071992547409937'],
  ]);
});

test('resource calls evaluate only when reached and resume within the same expression', async () => {
  const source = ['!if 0', 'A -> B: %load_json("skipped")', '!endif',
    'A -> B: %file_exists("schedule.json") %load_json("schedule.json").status %strlen(%load_json("schedule.json").status)'].join('\n');
  const calls = [];
  const callback = request => { calls.push(request.target); return options.include(request); };
  const sync = preprocessText(source, { sourceName: root, include: callback });
  assert.deepEqual(calls.splice(0), Array(3).fill('schedule.json'));
  const prepared = await preprocessTextAsync(source, { sourceName: root, include: async request => callback(request) });
  assert.deepEqual(calls, Array(3).fill('schedule.json'));
  assert.deepEqual(prepared, sync);
  assert.equal(prepared.value.source, 'A -> B: 1 ready 5');
});

test('missing resources and malformed data report distinct physical locations and messages', () => {
  const include = createMemoryIncludeResolver({ 'dispatch/broken.json': '{"value":}' });
  for (const [source, column, message] of [
    ['A -> B: %load_json("missing.json")', 1, 'Include missing.json was not found.'],
    ['A -> B: %load_json("broken.json")', 9, 'Included data is not valid JSON.'],
    ['A -> B: %load_json("broken.json",1)', 9, 'Invalid argument count for %load_json.'],
  ]) {
    const result = preprocessText(source, { sourceName: root, include });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file: root, line: 1, column });
  }
});

test('loaded body depth and data bounds keep the builtin’s source position', () => {
  for (const [source, message] of [
    ['['.repeat(41) + 'null' + ']'.repeat(41), 'JSON nesting exceeds 40 levels.'],
    ['"' + 'x'.repeat(200_001) + '"', 'JSON data exceeds 200000 characters.'],
  ]) {
    const result = preprocessText('A -> B: %load_json("large")', {
      sourceName: root, include: () => ({ id: 'large', source }),
    });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-unsupported');
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file: root, line: 1, column: 9 });
  }
});

test('CLI data resolution applies local include paths to ordered JSON resources', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-resource-json-'));
  try {
    await writeFile(join(folder, 'schedule.json'), payload);
    const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
    const source = 'A -> B: %load_json("schedule.json").batch %load_json("schedule.json").status';
    const result = execFileSync(process.execPath, [cli, 'compile', '-', '--include-path', folder], { input: source });
    assert.equal(JSON.parse(result).events[0].label, '90071992547409937 ready');
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('MCP lowers data from a supplied JSON module and preserves ordered rows', async () => {
  const client = new Client({ name: 'ordered-resource-load', version: '1.0.0' });
  const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' }));
  try {
    const source = '!$schedule = %load_json("schedule.json")\njson Schedule $schedule';
    const reply = await client.callTool({ name: 'inkstick_render', arguments: {
      diagram: source, format: 'svg', preprocess: { sourceName: root, modules: contents },
    } });
    assert.equal(reply.isError, undefined, JSON.stringify(reply.structuredContent));
    assert.deepEqual(reply.structuredContent.model.nodes[0].jsonData.entries.map(row => row.key),
      ['9', '2', 'status', 'status', 'batch']);
  } finally { await client.close(); }
});

test('the runnable data resource example retains successive statuses and promotes the latest lookup', () => {
  const example = fileURLToPath(new URL('../examples/preprocess-resource-json.mjs', import.meta.url));
  const result = JSON.parse(execFileSync(process.execPath, [example], { encoding: 'utf8' }));
  assert.equal(result.edges[0].label, 'approves ready');
  assert.deepEqual(result.nodes[1].jsonData.entries.map(row => row.key), ['status', 'status', 'batch']);
});
