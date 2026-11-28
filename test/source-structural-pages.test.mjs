import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  compileDocumentSet, compileText, exportXmiDocuments, isDocumentSetInput,
  parseDocumentSet, parseText, planDocumentExports, renderDocuments, validateDocumentSet,
} from '@inkstick/core';

const example = fileURLToPath(new URL('../examples/structural-pages.ink', import.meta.url));
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const source = await readFile(example, 'utf8');

test('structural pages retain shared source provenance and each sheet owns its IDs and metadata', () => {
  const model = parseDocumentSet(source);
  assert.equal(isDocumentSetInput(source), true);
  assert.deepEqual(model.documents.map(entry => entry.sourcePage), [
    { group: 'source-1', number: 1, count: 2 },
    { group: 'source-1', number: 2, count: 2 },
  ]);
  assert.deepEqual(model.documents.map(row => row.sourceId), ['receipt', 'receipt']);
  assert.deepEqual(model.documents.map(row => row.diagram.umlVersion), ['1.5', '1.5']);
  assert.deepEqual(model.documents.map(row => row.diagram.title), ['Request', 'Decision']);
  assert.deepEqual(model.documents.map(row => row.diagram.nodes.find(node => node.id === 'Item').label),
    ['Collection request', 'Archive decision']);
  assert.equal(model.documents[1].diagram.edges.length, 0);
  assert.equal(parseDocumentSet(JSON.parse(JSON.stringify(model))).documents[1].sourcePage.number, 2);
});

test('structural page inheritance keeps positions and allows an explicit local edition', () => {
  const report = compileDocumentSet('\uFEFF' + source.replaceAll('\n', '\r\n'), { sourceName: 'review.puml' });
  assert.ok(report.ok);
  assert.deepEqual(report.sourceMap['documents.1.diagram'], { file: 'review.puml', line: 10, column: 1 });
  assert.deepEqual(report.sourceMap['documents.1.diagram.umlVersion'], { file: 'review.puml', line: 2, column: 5 });
  assert.deepEqual(report.sourceMap['documents.1.diagram.nodes.0'], { file: 'review.puml', line: 11, column: 1 });
  assert.equal(parseDocumentSet(source.replace('newpage\n', 'newpage\numl 2.5\n')).documents[1].diagram.umlVersion, '2.5');
});

test('literal Class rows and relationship identities keep their ordinary newpage spelling', () => {
  const graph = 'class Ticket {\n  newpage\n}\nclass newpage\nTicket -- newpage\nnewpage  -- Ticket';
  const model = parseText(graph);
  assert.equal(isDocumentSetInput(graph), false);
  assert.deepEqual(model.nodes[0].attributes, [{ name: 'newpage' }]);
  assert.equal(model.edges[1].from, 'newpage');
});

test('leading, trailing and consecutive structural boundaries explicitly admit empty sheets', () => {
  const model = parseDocumentSet('newpage\nclass Ticket\nnewpage\nnewpage');
  assert.deepEqual(model.documents.map(row => Boolean(row.diagram.emptyView)), [true, false, true, true]);
  assert.deepEqual(model.documents.map(row => row.sourcePage.number), [1, 2, 3, 4]);
});

test('unsupported State page breaks, titles on structural breaks, and mixed reader dialects are located', () => {
  for (const [source, code, line, match] of [
    ['state Open\nnewpage\nstate Closed', 'text-unsupported', 2, /State source/],
    ['class Ticket\nnewpage Review\nclass Log', 'text-syntax', 2, /takes no title/],
    ['class Ticket\nnewpage\nnode Host', 'text-syntax', 3, /original reader dialect/],
  ]) {
    const parsed = validateDocumentSet(source, { sourceName: 'bad.puml' });
    assert.equal(parsed.ok, false);
    const [diagnostic] = parsed.diagnostics;
    assert.equal(diagnostic.code, code);
    assert.equal(diagnostic.location.line, line);
    assert.match(diagnostic.message, match);
  }
  const repeated = compileDocumentSet('class First\n' + 'newpage\nclass Later\n'.repeat(1000));
  assert.equal(repeated.ok, false);
  assert.match(repeated.diagnostics[0].message, /1000-document/);
});

test('single compile reports the transition to independent document output', () => {
  const result = compileText(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.match(result.diagnostics[0].hint, /parseDocumentSet/);
  const process = spawnSync('node', [cli, 'compile', example], { encoding: 'utf8' });
  assert.equal(process.status, 0, process.stderr);
  assert.deepEqual(JSON.parse(process.stdout), parseDocumentSet(source));
});

test('paired renders and XMI use the named source group with independent geometry', async () => {
  const options = { document: 'receipt' };
  const plan = planDocumentExports(source, { format: 'png', ...options });
  assert.deepEqual(Array.from(plan.descriptors()).map(row => row.artifact.fileName), ['review.png', 'review_001.png']);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const [first, second] = await renderDocuments(source, { ...options, renderer });
    assert.match(first.svg, /Collection request/);
    assert.match(second.svg, /Archive decision/);
    assert.doesNotMatch(second.svg, /Collection request/);
    assert.equal(second.sourceDocument.sourcePage.number, 2);
  }
  const outputs = await exportXmiDocuments(source, options);
  assert.deepEqual(outputs.map(row => row.artifact.fileName), ['review.xmi', 'review_001.xmi']);
  assert.equal(outputs[1].model.nodes.length, 1);
});
