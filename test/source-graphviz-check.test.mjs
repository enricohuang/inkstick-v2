import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/source-graphviz-check.ink', import.meta.url), 'utf8');

test('compact Graphviz checks record the request and locate a later host failure', async () => {
  const input = fixture.replace('testdot', '!pragma layout elk\nTESTDOT  ');
  const compiled = compileText(input);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.diagnosticView, { kind: 'graphviz' });
  assert.equal(compiled.input.layoutOptions, undefined);
  assert.deepEqual(compiled.sourceMap['diagnosticView.kind'], { line: 3, column: 1 });
  assert.equal(compiled.diagnostics[0].code, 'text-diagnostic-noop');
  const report = await render(input, { graphviz: { executable: '<inkstick-missing-dot>' }, metadata: true });
  assert.deepEqual(report.diagnosticReport.diagnostics[0].location, { line: 3, column: 1 });
  assert.equal(report.diagnosticReport.diagnostics[0].severity, 'error');
  assert.deepEqual(extractDiagramMetadata(report.svg).model.diagnosticView, { kind: 'graphviz' });
});

test('compact checks isolate their document and ordinary source still accepts testdot as a name', () => {
  for (const [body, location] of [
    [' testdot', { line: 2, column: 2 }], ['testdot local-dot', { line: 2, column: 8 }],
    ['testdot\n', { line: 3, column: 1 }], ['testdot\ntitle Check', { line: 3, column: 1 }],
  ]) {
    const invalid = compileText(`@startuml\n${body}\n@enduml`);
    assert.equal(invalid.ok, false);
    assert.equal(invalid.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(invalid.diagnostics[0].location, location);
  }
  const ordinary = compileText('testdot -> Receiver : ping');
  assert.equal(ordinary.ok, true);
  assert.equal(ordinary.input.type, 'sequence');
  assert.equal(ordinary.input.diagnosticView, undefined);
  const comment = compileText("@startuml\ntestdot\n' comment\n@enduml");
  assert.equal(comment.ok, true);
  assert.equal(comment.input.diagnosticView.kind, 'graphviz');
});
