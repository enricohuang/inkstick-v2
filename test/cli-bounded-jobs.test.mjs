import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { orderedCliJobs } from '../dist/cli-jobs.js';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
function exec(cwd, ...args) {
  return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', timeout: 20_000 });
}

test('the pool starts independent work and reserves output in input order', async () => {
  let releaseFirst;
  const first = new Promise(resolve => { releaseFirst = resolve; });
  const events = [];
  const attempts = orderedCliJobs([0, 1, 2], 2, async (index, beforeWrite) => {
    events.push('start ' + index);
    if (index === 0) await first;
    if (index === 1) releaseFirst();
    await beforeWrite();
    events.push('write ' + index);
    if (index === 1) throw new Error('failed input');
    return index;
  });
  const ordered = [];
  for await (const {input, result} of attempts) ordered.push([input, result.status]);
  assert.deepEqual(events, ['start 0', 'start 1', 'write 0', 'write 1', 'start 2', 'write 2']);
  assert.deepEqual(ordered, [[0,'fulfilled'],[1,'rejected'],[2,'fulfilled']]);
});

test('ordered reports, aliases, early errors and repeat named outputs', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-jobs-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'a.ink'), '@startuml same\nclass Loaded\n@enduml\n');
  await writeFile(join(directory, 'b.ink'), '@startuml failing\nclass \n@enduml\n');
  await writeFile(join(directory, 'c.ink'), '@startuml same\nclass Packed\n@enduml\n');
  const report = exec(directory, 'validate', '*.ink', '--threads=2', '--json');
  assert.equal(report.status, 1, report.stderr);
  assert.deepEqual(JSON.parse(report.stdout).results.map(row => row.ok), [true, false, true]);

  const strict = exec(directory, 'validate', '*.ink', '--jobs', 'auto', '--stop-on-error', '--json');
  assert.equal(strict.status, 1, strict.stderr);
  assert.deepEqual(JSON.parse(strict.stdout).results.map(row => row.ok), [true, false]);

  const rendered = exec(directory, 'render', 'a.ink', 'c.ink', '--jobs', '2', '--output-dir', 'pictures');
  assert.equal(rendered.status, 0, rendered.stderr);
  const shared = await readFile(join(directory, 'pictures', 'same.svg'), 'utf8');
  assert.match(shared, />Packed<\/text>/);
  assert.doesNotMatch(shared, />Loaded<\/text>/);

  const preflight = exec(directory, 'render', '*.ink', '--threads', '3', '--check-before-run', '--output-dir', 'rejects');
  assert.equal(preflight.status, 1);
  await assert.rejects(readFile(join(directory, 'rejects', 'same.svg')), { code: 'ENOENT' });
});

test('invalid worker counts fail with the option range', () => {
  for (const value of ['0', '65', '1.5', '+2']) {
    const result = exec(undefined, 'validate', '-', '--jobs=' + value);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /integer from 1 to 64, or auto/);
  }
});
