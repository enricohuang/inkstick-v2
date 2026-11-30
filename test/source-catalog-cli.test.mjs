import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata } from '@inkstick/core';

const executable = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const example = fileURLToPath(new URL('../examples/source-catalog-installation/', import.meta.url));
const flags = ['--theme-path', join(example, 'palette'), '--stdlib-path', join(example, 'stdlib')];
const input = join(example, 'loading.ink');
const cli = (args, source) => spawnSync(process.execPath, [executable, ...args], {
  input: source, encoding: 'utf8', maxBuffer: 5_000_000,
});
function success(...args) {
  const result = cli(...args);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('the CLI shares a captured installation across its text authoring modes', t => {
  const scratch = mkdtempSync(join(tmpdir(), 'inkstick-catalog-render-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const expanded = JSON.parse(success(['preprocess', input, ...flags, '--json']));
  assert.equal(expanded.source.split('\n')[0], 'skinparam BackgroundColor #f0f8fc');
  const model = JSON.parse(success(['compile', input, ...flags]));
  assert.equal(model.title, 'Installed loading queue');
  assert.deepEqual(model.nodes.map(node => node.id), ['LoadingQueue', 'Depot']);
  const validation = JSON.parse(success(['validate', input, ...flags, '--json']));
  assert.equal(validation.ok, true);
  const output = join(scratch, 'loading.svg');
  success(['render', input, ...flags, '--metadata', '-o', output]);
  const svg = readFileSync(output, 'utf8');
  assert.equal(extractDiagramMetadata(svg).model.title, model.title);
  assert.match(svg, /#f0f8fc/);
});

test('ordered roots keep the first definition and decode each installed sibling', t => {
  const scratch = mkdtempSync(join(tmpdir(), 'inkstick-installed-catalog-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const roots = ['first', 'second'].map(name => join(scratch, name));
  for (const [index, root] of roots.entries()) {
    mkdirSync(root);
    writeFileSync(join(root, 'puml-theme-shift.puml'), Buffer.from('!include shade.iuml', 'utf16le'));
    writeFileSync(join(root, 'shade.iuml'), Buffer.from(index === 0 ? 'title Quai été' : 'title Second', 'utf16le'));
  }
  const file = join(scratch, 'dispatch.ink');
  writeFileSync(file, Buffer.from('!theme shift\nclass Manifest', 'utf16le'));
  const model = JSON.parse(success(['compile', file, '--charset', 'utf-16le',
    '--theme-path', roots[0], '--theme-path', roots[1]]));
  assert.equal(model.title, 'Quai été');
});

test('missing installed modules and invalid local bytes retain their physical provenance', t => {
  const absent = cli(['compile', '-', ...flags, '--json'], '!include <yard/missing>');
  assert.equal(absent.status, 1);
  assert.match(JSON.parse(absent.stderr).diagnostics[0].message, /yard\/missing/);
  const scratch = mkdtempSync(join(tmpdir(), 'inkstick-bad-catalog-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const bad = join(scratch, 'puml-theme-broken.puml');
  writeFileSync(bad, Uint8Array.of(0xff));
  const failed = cli(['compile', '-', '--theme-path', scratch, '--charset', 'utf-8', '--json'], '!theme broken\nclass Depot');
  assert.equal(failed.status, 1);
  assert.equal(JSON.parse(failed.stderr).diagnostics[0].location.file, bad);
  assert.match(readFileSync(input, 'utf8'), /!theme loading/);
});
