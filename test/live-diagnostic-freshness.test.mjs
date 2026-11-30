import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkImageFreshness, createRenderFingerprint, render, renderText, withRenderFingerprint } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-graphviz-check.ink', import.meta.url), 'utf8');
const missing = '<inkstick-missing-dot>';

test('terminal reports preserve the structured runtime diagnostic and canonical request', async () => {
  const passed = await renderText(source, { format: 'atxt' });
  assert.ok(passed.text.includes('Status: PASS'));
  assert.equal(passed.diagnosticReport.runtime.kind, 'wasm');
  for (const format of ['atxt', 'utxt']) {
    const result = await renderText(source, { format, graphviz: { executable: missing } });
    assert.ok(result.text.includes('Status: FAIL') && result.text.includes(missing));
    assert.equal(result.diagnosticReport.ok, false);
    assert.deepEqual(result.diagnosticReport.diagnostics[0].location, { line: 2, column: 1 });
    assert.equal(result.diagnostics[0].severity, 'warning');
    assert.deepEqual(result.model.diagnosticView, { kind: 'graphviz' });
    assert.equal(result.model.notices, undefined);
  }
});

test('installation receipts compare passively and never mark a matching image fresh', async () => {
  const options = { graphviz: { executable: missing } };
  const fingerprint = createRenderFingerprint(source, options);
  assert.equal(fingerprint.cachePolicy, 'live');
  const { svg } = await render(source, { metadata: true });
  const receipt = withRenderFingerprint(svg, fingerprint);
  assert.deepEqual(checkImageFreshness(receipt, source, options), { fresh: false, reason: 'live-view', sourceMatches: true });
});

test('the CLI rechecks the requested runtime when a live receipt matches', async context => {
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-live-report-'));
  context.after(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, 'health.svg');
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const run = executable => execFileSync(process.execPath, [cli, 'render', '-', '--skip-fresh', '--dot-path', executable,
    '--strict-graphviz', '-o', path], { input: source, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  run('vizjs');
  assert.ok((await readFile(path, 'utf8')).includes('Status: PASS'));
  run(missing);
  assert.ok((await readFile(path, 'utf8')).includes('Status: FAIL'));
});
