import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  compileDocumentSet, compileText, isDocumentSetInput, parseDocumentSet, parseText, validate, validateDocumentSet,
} from '@inkstick/core';

const example = fileURLToPath(new URL('../examples/embedded-source.c', import.meta.url));
const source = await readFile(example, 'utf8');
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));

test('pause admits only appended UML payloads and normal source resumes afterward', () => {
  const model = parseText(source);
  assert.equal(model.type, 'class');
  assert.deepEqual(model.nodes.map(row => row.id), ['Parcel', 'Ticket', 'Clerk']);
  assert.deepEqual(model.edges.map(row => [row.from, row.to, row.label]), [
    ['Parcel', 'Ticket', 'issues'], ['Clerk', 'Parcel', 'dispatches'],
  ]);
  const [entry] = parseDocumentSet(source).documents;
  assert.equal(entry.sourceId, 'parcel');
  assert.equal(entry.outputName, 'dispatch-types');
  assert.deepEqual(entry.diagram, model);
});

test('appended source keeps its physical UTF-16 line and column', () => {
  const result = compileDocumentSet(source.replaceAll('\n', '\r\n'), { sourceName: 'embedded.c' });
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['documents.0.diagram.nodes.1'], { file: 'embedded.c', line: 7, column: 16 });
  assert.deepEqual(result.sourceMap['documents.0.diagram.edges.0.label'], { file: 'embedded.c', line: 9, column: 35 });
  const compact = compileText(source);
  assert.deepEqual(compact.sourceMap['nodes.1'], { line: 7, column: 16 });
});

test('appended diagnostics show original comment rows and file names', () => {
  const invalid = source.replace('class Ticket', 'class !');
  const result = validateDocumentSet('\uFEFF' + invalid, { sourceName: 'embedded.c' });
  assert.equal(result.ok, false);
  const [row] = result.diagnostics;
  assert.equal(row.code, 'text-syntax');
  assert.equal(row.location.line, 7);
  assert.equal(invalid.split('\n')[6].slice(row.location.column - 1).trim(), '!');
  assert.equal(row.location.file, 'embedded.c');
  assert.equal(row.sourceLine, '    // @append class !');
  assert.ok(row.hint);
  const compact = validate(invalid);
  assert.equal(compact.diagnostics[0].sourceLine, row.sourceLine);
});

test('stray append or unpause produces a located transport diagnostic', () => {
  for (const command of ['@append class More', '@unpause']) {
    const input = '@startuml\nclass First\n  ' + command + '\n@enduml';
    for (const result of [compileText(input), compileDocumentSet(input)]) {
      assert.equal(result.ok, false);
      assert.equal(result.diagnostics[0].code, 'text-syntax');
      assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 3 });
      assert.match(result.diagnostics[0].hint, /@pause/);
    }
  }
});

test('a single-document reader points at the second envelope in a collection', () => {
  const input = source + '\n// @startuml\n// A -> B: next\n// @enduml';
  const result = compileText(input);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].location.column, 4);
  assert.match(result.diagnostics[0].hint, /compileDocumentSet/);
  assert.deepEqual(parseDocumentSet(input).documents.map(row => row.diagram.type), ['class', 'sequence']);
});

test('CLI compiles the embedded program source as a named canonical document', () => {
  assert.equal(isDocumentSetInput(source), true);
  const output = execFileSync(process.execPath, [cli, 'compile', example], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(output), parseDocumentSet(source));
});
