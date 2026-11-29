import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/flowchart.ink', import.meta.url), 'utf8');

test('Flowchart text lowers the explicit boundary, title, direction, and action order', async () => {
  const model = parseText(fixture);
  assert.equal(model.type, 'flowchart');
  assert.equal(model.title, 'Register a package');
  assert.equal(model.direction, 'right');
  assert.deepEqual(model.nodes.map(({ kind, label }) => [kind, label]), [
    ['terminator', 'Start'], ['process', 'Read the barcode'], ['process', 'Write the pickup record'], ['terminator', 'Stop'],
  ]);
  assert.deepEqual(model.edges.map(edge => edge.label), [undefined, 'code received', undefined]);
  assert.match((await render(model)).svg, />code received<\/text>/);
});

test('multiline action prose remains selectable display content', () => {
  const model = parseText('diagram flowchart\n:Read input\n  and check the code;\nend');
  assert.equal(model.nodes[0].label, 'Read input\nand check the code');
  assert.equal(model.nodes[1].label, 'End');
});

test('a terminal boundary cuts the flow before a subsequent action', () => {
  const model = parseText('diagram flowchart\nstart\nstop\n:Run another batch;');
  assert.equal(model.nodes.length, 3);
  assert.deepEqual(model.edges, [{ from: '_text_terminator_1', to: '_text_terminator_2', kind: 'control-flow' }]);
});

test('located action and arrow tokens are carried into the source map', () => {
  const result = compileText(fixture);
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap.type, { line: 2, column: 9 });
  assert.deepEqual(result.sourceMap['edges.1.label'], { line: 6, column: 1 });

  const indented = compileText(fixture.replace('-> code received;', '   -> code received;'));
  assert.ok(indented.ok);
  assert.deepEqual(indented.sourceMap['edges.1.label'], { line: 6, column: 4 });
});

test('an unclosed action has a located semicolon fix', () => {
  const result = compileText('diagram flowchart\nstart\n  :Read input\nstop');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Unclosed action.');
  assert.deepEqual(result.diagnostics[0].expected, [';']);
  assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 3 });
});

test('an envelope can include a diagram directive after its metadata', () => {
  const model = parseText('@startuml\ntitle Read parcel data\ndiagram flowchart\n:Fetch;\n@enduml');
  assert.equal(model.title, 'Read parcel data');
  assert.equal(model.nodes[0].label, 'Fetch');
});
