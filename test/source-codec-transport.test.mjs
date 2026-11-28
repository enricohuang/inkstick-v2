import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { encodePlantUmlSource, maxMetadataBytes, plantUmlSourceEncodings } from '@inkstick/core';

const source = '\uFEFF!include <offline/example>\r\nA -> B: récupération 🔑\r\n';
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const server = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (argv, input) => spawnSync(process.execPath, [cli, ...argv], { input, encoding: 'utf8' });
const client = new Client({ name: 'source-codec-transport', version: '1.0.0' });
const call = (name, args) => client.callTool({ name: 'inkstick_' + name, arguments: args });

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [server], stderr: 'pipe' })));
after(() => client.close());

test('CLI file read, JSON token, stdin decode and output preserve exact bytes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-source-codecs-'));
  try {
    const file = join(directory, 'origin.ink');
    const recovered = join(directory, 'round-trip.ink');
    await writeFile(file, source);
    const turned = run(['encode', file, '--encoding', 'zlib', '--json']);
    assert.equal(turned.status, 0, turned.stderr);
    const token = encodePlantUmlSource(source, 'zlib');
    assert.deepEqual(JSON.parse(turned.stdout), { ok: true, encoding: 'zlib', token });
    const decoded = run(['decode', '-', '-o', recovered], ' \t' + token + '\r\n');
    assert.equal(decoded.status, 0, decoded.stderr);
    assert.deepEqual(await readFile(recovered), Buffer.from(source));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('CLI handles positional decoding, defaults and typed metadata diagnostics', () => {
  const encoded = run(['encode', '-'], source);
  assert.equal(encoded.status, 0, encoded.stderr);
  assert.equal(encoded.stdout, encodePlantUmlSource(source) + '\n');
  const decoded = run(['decode', encoded.stdout.trim(), '--json']);
  assert.equal(decoded.status, 0, decoded.stderr);
  assert.deepEqual(JSON.parse(decoded.stdout), { ok: true, source });
  for (const [args, input, code] of [
    [['decode', '~x0', '--json'], undefined, 'metadata-unsupported'],
    [['encode', '-', '--json'], Buffer.from([255]), 'metadata-malformed'],
  ]) {
    const result = run(args, input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(JSON.parse(result.stderr).diagnostics[0].code, code);
  }
});

test('live MCP discovers passive codecs and returns the same tokens and recovered bytes', async () => {
  const report = (await call('notations', {})).structuredContent.sourceCodecs;
  assert.deepEqual(report.encodings, plantUmlSourceEncodings);
  assert.equal(report.maxSourceBytes, maxMetadataBytes);
  const names = (await client.listTools()).tools;
  assert.equal(names.find(tool => tool.name === report.encodeTool).annotations.readOnlyHint, true);
  for (const encoding of plantUmlSourceEncodings) {
    const token = encodePlantUmlSource(source, encoding);
    const reply = await call('encode', { source, encoding });
    assert.deepEqual(reply.structuredContent, { ok: true, token, encoding });
    const recovered = await call('decode', { token });
    assert.deepEqual(recovered.structuredContent, { ok: true, source });
  }
});

test('live MCP distinguishes malformed, unsupported and null-byte-safe inputs', async () => {
  for (const [token, code] of [['~hff', 'metadata-malformed'], ['~x99', 'metadata-unsupported']]) {
    const reply = await call('decode', { token });
    assert.equal(reply.isError, true);
    assert.equal(reply.structuredContent.diagnostics[0].code, code);
    assert.equal(reply.structuredContent.diagnostics[0].path, 'token');
  }
  const result = await call('decode', { token: '~h610062' });
  assert.equal(result.structuredContent.source, 'a\0b');
});
