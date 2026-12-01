import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const good = '@startuml\nclass Parcel\n@enduml\n';

function run(cwd, args, input) {
  return spawnSync(process.execPath, [cli, ...args], { cwd, input, encoding: 'utf8', timeout: 30_000 });
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-run-statistics-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const [name, source] of [['dock.ink', good], ['incomplete.ink', 'class '], ['shelf & bins.ink', good]])
    await writeFile(join(directory, name), source);
  return directory;
}

test('preflight and first-error stop report the inputs actually attempted', async t => {
  const cwd = await fixture(t);
  for (const control of ['--check-before-run', '--stop-on-error']) {
    const checked = control === '--check-before-run';
    const result = run(cwd, ['render', 'dock.ink', 'incomplete.ink', 'shelf & bins.ink',
      '--jobs', '3', control, '--output-dir', 'out', '--stats-format', 'json', '--stats-output', 'report.json']);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    const report = JSON.parse(await readFile(join(cwd, 'report.json'), 'utf8'));
    assert.equal(report.schemaVersion, 1);
    assert.equal(report.product, 'Inkstick');
    assert.equal(report.selected, 3);
    assert.equal(report.completed, checked ? 3 : 2);
    assert.equal(report.failed, 1);
    assert.ok(Number.isFinite(report.elapsedMs) && report.elapsedMs >= 0);
    assert.deepEqual(report.inputs.map(row => [row.file, row.ok]),
      checked ? [['dock.ink', true], ['incomplete.ink', false], ['shelf & bins.ink', true]] : [['dock.ink', true], ['incomplete.ink', false]]);
    assert.ok(report.inputs.every(row => row.phase === (checked ? 'preflight' : 'execute') && row.durationMs >= 0));
    if (checked) await assert.rejects(access(join(cwd, 'out')), { code: 'ENOENT' });
  }
});

test('HTML and XML carriers escape input names and the command reports real completions', async t => {
  const cwd = await fixture(t);
  const html = run(cwd, ['validate', 'shelf & bins.ink', '--html-stats', '--duration', '--progress-bar']);
  assert.equal(html.status, 0, html.stderr);
  assert.match(html.stderr, /Duration: [\d.]+ ms/);
  assert.match(html.stderr, /1\/1 execute shelf & bins\.ink: ok/);
  assert.match(html.stderr, /<td>shelf &amp; bins\.ink<\/td>/);
  const xml = run(cwd, ['validate', 'shelf & bins.ink', '--xml-stats', '--stats-output', 'run.xml']);
  assert.equal(xml.status, 0, xml.stderr);
  assert.match(await readFile(join(cwd, 'run.xml'), 'utf8'), /<input file="shelf &amp; bins\.ink" phase="execute" ok="true"/);
});

test('live and quiet statistics leave drawing stdout intact', async () => {
  const monitored = run(undefined, ['render', '-', '--realtime-stats', '--loop-stats'], good);
  assert.equal(monitored.status, 0, monitored.stderr);
  assert.match(monitored.stdout, /^<svg/);
  const events = monitored.stderr.split('\n').filter(line => line.startsWith('{')).map(line => JSON.parse(line));
  assert.equal(events[0].completed, 0);
  assert.equal(events.at(-1).completed, 1);
  assert.equal(events.at(-1).inputs[0].file, '-');
  const quiet = run(undefined, ['render', '-', '--pipe-no-stderr', '--realtime-stats'], good);
  assert.equal(quiet.status, 0, quiet.stderr);
  assert.equal(quiet.stderr, '');
  assert.equal(quiet.stdout, monitored.stdout);
});

test('stats flags reject contradictory requests and explicit output collisions', () => {
  for (const [flags, message] of [
    [['--disable-stats', '--enable-stats'], /Choose --disable-stats/],
    [['--stats-format', 'yaml'], /must be text,json,html or xml/],
    [['-o', 'shared.svg', '--stats-output', 'shared.svg'], /must differ from the diagram output/],
  ]) {
    const result = run(undefined, ['render', '-', ...flags], good);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, message);
    assert.equal(result.stdout, '');
  }
});
