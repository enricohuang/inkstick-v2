import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const model = { type: 'class', nodes: [{ id: 'Manifest', kind: 'class' }] };
const compact = 'class Manifest\n';
const json = JSON.stringify(model);
const run = (input, ...args) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });
const success = result => {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

test('explicit CLI formats override suffixes and preserve batch validation', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-input-kind-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const textFile = join(directory, 'schedule.json');
  const jsonFile = join(directory, 'schedule.ink');
  const another = join(directory, 'onward.puml');
  await Promise.all([writeFile(textFile, compact), writeFile(jsonFile, json), writeFile(another, json)]);
  for (const [file, format] of [[textFile, 'text'], [jsonFile, 'json']]) {
    const compiled = JSON.parse(success(run(undefined, 'compile', file, '--input-format', format)));
    assert.equal(compiled.nodes[0].id, 'Manifest');
    const svg = join(directory, format + '.svg');
    success(run(undefined, 'render', file, '--input-format', format, '-o', svg));
    assert.match(await readFile(svg, 'utf8'), />Manifest<\/text>/);
  }
  const { results } = JSON.parse(success(run(undefined, 'validate', jsonFile, another, '--input-format', 'json', '--json')));
  assert.deepEqual(results.map(entry => [entry.file, entry.ok]), [[jsonFile, true], [another, true]]);
  assert.match(run(undefined, 'compile', textFile).stderr, /Invalid JSON/);
  assert.notEqual(run(undefined, 'compile', jsonFile).status, 0);
});

test('stdin kind selection preserves State and pipe syntax', () => {
  for (const format of ['auto', 'text']) {
    const compiled = JSON.parse(success(run('[*] --> Ready\n', 'compile', '-', '--input-format', format)));
    assert.equal(compiled.type, 'state');
    const packet = '@@@format svg\n@startuml\n' + compact + '@enduml\n';
    assert.match(success(run(packet, 'render', '-', '--input-format', format, '--format', 'png')), /<svg[\s>]/);
  }
  assert.equal(JSON.parse(success(run(json, 'compile', '-', '--input-format', 'json'))).nodes[0].id, 'Manifest');
  assert.equal(success(run(compact, 'preprocess', '-', '--input-format', 'text')).trim(), compact.trim());
  assert.match(run(json, 'preprocess', '-', '--input-format', 'json').stderr, /preprocess requires text input/);
  assert.match(run(compact, 'compile', '-', '--input-format', 'yaml').stderr, /--input-format must be auto, json, or text/);
});
