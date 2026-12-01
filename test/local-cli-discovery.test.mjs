import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { diagramTypes, notation, supportedUmlVersions } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const execute = (...args) => execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('package and contributor queries report the installed manifest from either spelling', () => {
  const { name, version, license } = manifest;
  const expected = { name, version, license, authors: 'Inkstick contributors', node: process.version };
  for (const [command, alias] of [['version', '--version'], ['about', '--author']]) {
    assert.deepEqual(JSON.parse(execute(command, '--json')), expected);
    assert.equal(execute(alias), execute(command));
  }
  assert.equal(execute('version').trim(), `Inkstick ${version} (${process.version})`);
  assert.match(execute('about'), /THIRD_PARTY_NOTICES\.md/);
  assert.deepEqual(JSON.parse(execute('versions', '--json')).supportedUmlVersions, supportedUmlVersions);
});

test('types reports the registered graph and time layouts in human and JSON forms', () => {
  assert.deepEqual(execute('types').trimEnd().split('\n'), diagramTypes);
  const entries = JSON.parse(execute('types', '--json'));
  assert.deepEqual(entries.find(row => row.type === 'class'), { type: 'class', ...notation.class });
  assert.deepEqual(entries.find(row => row.type === 'sequence'), { type: 'sequence', layout: 'chronological' });
  assert.deepEqual(entries.find(row => row.type === 'timing'), { type: 'timing', layout: 'time-scale' });
  const invalid = spawnSync(process.execPath, [cli, 'version', 'diagram.ink'], { encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /takes no input files/);
});
