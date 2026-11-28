import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  compileDocumentSet, createMemoryIncludeResolver, createWebIncludeResolver, preprocessText, preprocessTextAsync,
} from '@inkstick/core';

const caption = 'Desk -> Locker: [%filename()] [%dirpath()]';

test('anonymous and named roots report the supplied filename and directory independently', () => {
  for (const [sourceName, text] of [
    [undefined, '[] []'], ['job.ink', '[job.ink] [.]'], ['dispatch/job.ink', '[job.ink] [dispatch]'],
    ['<stdin>', '[<stdin>] [.]'], ['https://modules.example.test/night/job.ink?revision=3',
      '[job.ink?revision=3] [https://modules.example.test/night]'],
  ]) {
    const result = preprocessText(caption, { sourceName });
    assert.equal(result.ok, true);
    assert.equal(result.value.source, 'Desk -> Locker: ' + text);
  }
});

test('substitutions in an async include use the final remote identity and retain their origins', async () => {
  const site = 'https://modules.example.test';
  const include = createWebIncludeResolver({ fetch: async name => name.endsWith('/latest')
    ? new Response(null, { status: 302, headers: { Location: '/staged/plan.ink?shift=2' } })
    : new Response(caption) });
  const result = await preprocessTextAsync(`!include ${site}/latest`, { sourceName: 'dispatch/current.ink', include });
  assert.equal(result.ok, true);
  assert.equal(result.value.source, `Desk -> Locker: [plan.ink?shift=2] [${site}/staged]`);
  const sites = result.value.lines[0].origins.filter(span => span.fixed).map(span => span.location);
  assert.deepEqual(sites.map(row => row.file), Array(2).fill(site + '/staged/plan.ink?shift=2'));
  assert.deepEqual(sites[0].expansionTrace, [{ file: 'dispatch/current.ink', line: 1, column: 1 }]);
});

test('wrapper selection retains the module’s physical basename', () => {
  const source = '@startuml(id=dispatch) Serialized\n' + caption + '\n!include steps.ink!handoff\n@enduml';
  const include = createMemoryIncludeResolver({
    'routes/steps.ink': `@startuml(id=handoff) Selected\n${caption}\n@enduml`,
  });
  const output = compileDocumentSet(source, { sourceName: 'routes/current.ink', include });
  assert.equal(output.ok, true, JSON.stringify(output.diagnostics));
  assert.deepEqual(output.input.documents[0].diagram.events.map(event => event.label),
    ['[current.ink] [routes]', '[steps.ink] [routes]']);
});

test('source context calls work in variable and log expressions with arity diagnostics', () => {
  const source = '!$name = %filename()\n!log %dirpath()\nDesk -> Locker: $name';
  const result = preprocessText(source, { sourceName: 'routes/parcel.ink' });
  assert.equal(result.value.source, 'Desk -> Locker: parcel.ink');
  assert.equal(result.value.logs[0].text, 'routes');
  const invalid = preprocessText('Desk -> Locker: %dirpath("unused")');
  assert.equal(invalid.diagnostics[0].message, 'Invalid argument count for %dirpath.');
  assert.equal(invalid.diagnostics[0].location.column, 17);
});

test('the CLI distinguishes a physical file from anonymous standard input', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-source-context-'));
  try {
    const file = join(directory, 'shift.ink');
    await writeFile(file, caption);
    const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
    const named = execFileSync(process.execPath, [cli, 'compile', file]);
    const anonymous = execFileSync(process.execPath, [cli, 'compile', '-'], { input: caption });
    assert.equal(JSON.parse(named).events[0].label, `[shift.ink] [${directory}]`);
    assert.equal(JSON.parse(anonymous).events[0].label, '[] []');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('live MCP reports identities from supplied sourceName and modules', async () => {
  const client = new Client({ name: 'physical-source-identity', version: '1.0.0' });
  const path = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path], stderr: 'pipe' }));
  try {
    const diagram = caption + '\n!include shared/plan.ink';
    const answer = await client.callTool({ name: 'inkstick_render', arguments: {
      diagram, format: 'svg', preprocess: { sourceName: 'dispatch/root.ink', modules: { 'dispatch/shared/plan.ink': caption } },
    } });
    assert.equal(answer.isError, undefined, JSON.stringify(answer.structuredContent));
    assert.deepEqual(answer.structuredContent.model.events.map(event => event.label),
      ['[root.ink] [dispatch]', '[plan.ink] [dispatch/shared]']);
  } finally { await client.close(); }
});

test('the runnable source-identity example shows both authored origins', () => {
  const example = fileURLToPath(new URL('../examples/preprocess-source-context.mjs', import.meta.url));
  const output = execFileSync(process.execPath, [example], { encoding: 'utf8' });
  assert.equal(output, 'Desk -> Locker: Root main.ink from dispatch\nLocker --> Desk: Module paths.ink from dispatch/shared\n');
});
