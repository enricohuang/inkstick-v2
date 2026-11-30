import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const installation = fileURLToPath(new URL('../examples/source-catalog-installation/stdlib/', import.meta.url));
const run = (args, cwd) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
function scratch(t) {
  const root = mkdtempSync(join(tmpdir(), 'inkstick-stdlib-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('installed namespaces list with the public command and compatibility spelling', () => {
  const empty = run(['stdlib', '--json']);
  assert.equal(empty.status, 0);
  assert.deepEqual(JSON.parse(empty.stdout), { libraries: [] });
  const listed = run(['-stdlib', '--stdlib-path', installation, '--json']);
  assert.equal(listed.status, 0, listed.stderr);
  assert.deepEqual(JSON.parse(listed.stdout), { libraries: [{ name: 'yard', version: '', source: '' }] });
});

test('extraction preserves source bytes in namespace paths and handles read-only updates', t => {
  const root = scratch(t);
  const member = join('yard', 'equipment', 'queue.iuml');
  const args = ['-extractstdlib', '--stdlib-path', installation, '--json'];
  const result = run(args, root);
  assert.equal(result.status, 0, result.stderr);
  const actual = join(root, 'stdlib', member);
  assert.deepEqual(JSON.parse(result.stdout).extraction, { files: 1, directory: join(root, 'stdlib') });
  assert.deepEqual(readFileSync(actual), readFileSync(join(installation, member)));
  chmodSync(actual, 0o444);
  assert.match(run(args, root).stderr, /read-only/);
  assert.equal(run([...args, '--overwrite'], root).status, 0);
  assert.equal(statSync(actual).mode & 0o777, 0o444);
});

test('an installed UTF-16 module decodes once and destination links are refused', t => {
  const root = scratch(t);
  const source = join(root, 'installed');
  mkdirSync(join(source, 'arrival'), { recursive: true });
  const raw = "' Tracé\r\nclass Arrival\r\n";
  writeFileSync(join(source, 'arrival', 'arrival.iuml'), Buffer.from(raw, 'utf16le'));
  const destination = join(root, 'exported');
  const args = ['stdlib', '--stdlib-path', source, '--extract-stdlib', destination, '--charset', 'utf-16le', '--json'];
  const answer = run(args, root);
  assert.equal(answer.status, 0, answer.stderr);
  assert.equal(readFileSync(join(destination, 'arrival', 'arrival.iuml'), 'utf8'), raw);
  const refused = join(root, 'other-output');
  mkdirSync(refused);
  symlinkSync(join(destination, 'arrival'), join(refused, 'arrival'), 'dir');
  const bad = run(args.map(value => value === destination ? refused : value), root);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /destination symlinks/);
  assert.equal(readFileSync(join(destination, 'arrival', 'arrival.iuml'), 'utf8'), raw);
});
