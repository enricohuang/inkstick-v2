import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportXmi, extractDiagramMetadata, graphvizDiagnosticReport, render, validate } from '@inkstick/core';

const request = JSON.parse(await readFile(new URL('../examples/canonical-graphviz-diagnostic-view.json', import.meta.url)));

test('the bundled report draws status and version with canonical request-only metadata', async () => {
  const checked = await graphvizDiagnosticReport();
  assert.equal(checked.ok, true);
  assert.equal(checked.runtime.kind, 'wasm');
  assert.equal(checked.runtime.jsonLayout, true);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(request, { renderer, metadata: true });
    assert.deepEqual(result.diagnosticReport, checked);
    assert.ok(result.svg.includes('Status: PASS') && result.svg.includes(checked.runtime.version));
    assert.equal(result.layout.nodes.length, 0);
    const canonical = extractDiagramMetadata(result.svg).model;
    assert.deepEqual(canonical.diagnosticView, { kind: 'graphviz' });
    assert.equal(canonical.notices, undefined);
  }
});

test('a missing trusted executable produces an inert failure report in both responsive appearances', async () => {
  const executable = '<inkstick-missing-dot>';
  const input = { ...request, exportOptions: { svg: { responsiveColorScheme: true } } };
  const result = await render(input, { graphviz: { executable }, metadata: true });
  const report = result.diagnosticReport;
  assert.equal(report.ok, false);
  assert.deepEqual(report.requested, { kind: 'process', executable });
  assert.equal(report.diagnostics[0].severity, 'error');
  assert.equal(result.diagnostics[0].severity, 'warning');
  assert.equal(result.diagnostics[0].path, 'diagnosticView');
  assert.equal([...result.svg.matchAll(/Status: FAIL/g)].length, 2);
  assert.ok(result.svg.includes('&lt;inkstick-missing-dot&gt;'));
  assert.ok(!result.svg.includes('<inkstick-missing-dot>'));
});

test('diagnostic requests cannot set executable options or carry UML model content', async () => {
  assert.equal(validate({ ...request, diagnosticView: { kind: 'graphviz', executable: 'dot' } }).ok, false);
  assert.equal(validate({ ...request, type: 'component' }).ok, false);
  assert.equal(validate({ ...request, nodes: [{ id: 'A', kind: 'class' }] }).ok, false);
  await assert.rejects(graphvizDiagnosticReport({ executable: '' }), RangeError);
  assert.throws(() => exportXmi(request), error => error.diagnostics?.some(row => row.code === 'xmi-diagnostic-view'));
});
