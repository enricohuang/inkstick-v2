import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Resvg } from '@resvg/resvg-js';
import { createFileIncludeResolver, createSourceDecoder, SourceDecodingError } from '@inkstick/core';
import { zipRecords } from './fixtures/zip-records.mjs';

const tool = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const exec = promisify(execFile);
const latin = value => Buffer.from(value, 'latin1');
const run = async (cwd, ...args) => (await exec(process.execPath, [tool, ...args], { cwd })).stdout;
async function temporaryFolder(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'inkstick-encoded-include-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  return cwd;
}

test('configuration includes and nested local sources use the CLI charset', async t => {
  const cwd = await temporaryFolder(t);
  await mkdir(join(cwd, 'parts'));
  await mkdir(join(cwd, 'configuration'));
  await Promise.all([
    writeFile(join(cwd, 'dispatch.ink'), '!include parts/module.ink\nclass Dispatch'),
    writeFile(join(cwd, 'configuration/defaults.cfg'), '!include local-title.ink'),
    writeFile(join(cwd, 'local-title.ink'), latin('title Livré')),
    writeFile(join(cwd, 'parts/module.ink'), '!include label.ink'),
    writeFile(join(cwd, 'parts/label.ink'), latin('class "Reçu" as Receipt')),
  ]);
  const model = JSON.parse(await run(cwd, 'compile', 'dispatch.ink', '--charset', 'ISO-8859-1', '--config', 'configuration/defaults.cfg'));
  assert.equal(model.title, 'Livré');
  assert.equal(model.nodes.find(node => node.id === 'Receipt').label, 'Reçu');
  const resolver = createFileIncludeResolver({ baseDirectory: cwd, decode: createSourceDecoder('ASCII') });
  assert.throws(() => resolver({ target: 'local-title.ink' }), error => error instanceof SourceDecodingError &&
    error.diagnostic.location.file.endsWith('/local-title.ink'));
});

test('local ZIP and JAR member text uses the charset while image capture stays binary', async t => {
  const cwd = await temporaryFolder(t);
  const encoded = zipRecords([
    { name: 'pack/entry.ink', source: '!include leaf.ink' },
    { name: 'pack/leaf.ink', source: latin('title Protocole signé\nclass Order') },
  ]).bytes;
  const drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6"><rect width="8" height="6" fill="green"/></svg>';
  const png = new Resvg(drawing).render().asPng();
  const image = zipRecords([
    { name: 'entry.ink', source: 'class "Order <img:mark.png>" as Order' },
    { name: 'mark.png', source: png },
  ]).bytes;
  await Promise.all([
    writeFile(join(cwd, 'accent.zip'), encoded),
    writeFile(join(cwd, 'mark.jar'), image),
    writeFile(join(cwd, 'accent.ink'), '!import accent.zip\n!include pack/entry.ink'),
    writeFile(join(cwd, 'mark.ink'), '!import mark.jar\n!include entry.ink'),
  ]);
  const model = JSON.parse(await run(cwd, 'compile', 'accent.ink', '--charset', 'ISO-8859-1'));
  assert.equal(model.title, 'Protocole signé');
  const withImage = JSON.parse(await run(cwd, 'compile', 'mark.ink', '--charset', 'US-ASCII'));
  const [captured] = Object.values(withImage.images);
  assert.deepEqual([captured.width, captured.height], [8, 6]);
  assert.deepEqual(Buffer.from(captured.data, 'base64'), png);
});

test('remote byte readers keep their UTF-8 transport with a different local charset', async t => {
  const cwd = await temporaryFolder(t);
  const server = createServer((_request, response) => response.end('title 東京\nclass Order'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/module.ink`;
  await writeFile(join(cwd, 'dispatch.ink'), `!includeurl ${url}`);
  const result = JSON.parse(await run(cwd, 'compile', 'dispatch.ink', '--charset', 'ISO-8859-1'));
  assert.equal(result.title, '東京');
});
