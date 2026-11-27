import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { parseDiagram, renderSvg } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const fixture = new URL('../examples/class.ink', import.meta.url);
const text = await readFile(fixture, 'utf8');
const run = (args, options = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', ...options });

test('the built CLI compiles a text file and renders its JSON from a separate working directory', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'inkstick-class-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'sample.ink'), text);
  const compiled = run(['compile', 'sample.ink', '-o', 'out/model.json'], { cwd });
  assert.equal(compiled.status, 0, compiled.stderr);
  const data = await readFile(join(cwd, 'out/model.json'), 'utf8');
  assert.deepEqual(JSON.parse(data), parseDiagram(text));
  const rendered = run(['render', 'out/model.json'], { cwd });
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.equal(await readFile(join(cwd, 'out/model.svg'), 'utf8'), await renderSvg(text));
});

test('the CLI writes JSON and SVG to stdout for stdin input', async () => {
  const compiled = run(['compile', '-'], { input: text });
  assert.equal(compiled.status, 0, compiled.stderr);
  const rendered = run(['render', '-', '--format', 'svg'], { input: compiled.stdout });
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.equal(rendered.stdout, await renderSvg(text));
});

test('malformed input reports its physical location without replacing the output', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'inkstick-invalid-class-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'bad.ink'), 'diagram class\n  class ');
  await writeFile(join(cwd, 'out.json'), 'prior artifact\n');
  const result = run(['compile', 'bad.ink', '-o', 'out.json'], { cwd });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /bad\.ink:2:8:.*Expected an element source name/);
  assert.match(result.stderr, /Hint:/);
  assert.equal(await readFile(join(cwd, 'out.json'), 'utf8'), 'prior artifact\n');
});
