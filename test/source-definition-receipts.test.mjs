import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileDocumentSetAsync, compileText, compileTextAsync, createMemoryIncludeResolver,
  createMemoryLibraryResolver, extractDiagramMetadata, parseText, rendererNames, renderSvg,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const lines = (...rows) => rows.join('\n');
const definition = (body, header = '@startdef(id=REVIEW)') => lines(header, body, '@enddef');
const wrapped = body => lines('@startuml', body, '@enduml');

test('lowers a standalone definition header to a title-only Sequence receipt', () => {
  const authored = definition('class Reviewer');
  const result = compileText(authored, { sourceName: 'workflow.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input, { type: 'sequence', title: '@startdef(id=REVIEW)', textFormat: 'plain', participants: [], events: [] });
  assert.deepEqual(result.sourceMap, {
    $: { file: 'workflow.ink', line: 1, column: 1 },
    title: { file: 'workflow.ink', line: 1, column: 1 },
  });
  assert.equal(result.preprocessed.source, '@startuml\nclass Reviewer\n@enduml');
  assert.equal(parseText(authored).title, '@startdef(id=REVIEW)');
});

test('keeps unparsed body statements and newpage inside a single receipt', () => {
  const input = definition('unrecognized family syntax\nnewpage\nclass Reviewer', '@startdef prepared');
  const result = compileDocumentSet(input);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.documents.length, 1);
  assert.equal(result.input.documents[0].outputName, 'prepared');
  assert.equal(result.input.documents[0].diagram.title, '@startdef prepared');
  assert.match(result.preprocessed[0].source, /\nnewpage\n/);
});

test('retains a receipt after preceding host text and preserves wrapper names and columns', () => {
  const input = 'host content\n' + definition('class Template', '  @startdef(id=review) review-output');
  const result = compileDocumentSet(input, { sourceName: 'wrapper.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const [receipt] = result.input.documents;
  assert.equal(receipt.sourceId, 'review');
  assert.equal(receipt.outputName, 'review-output');
  assert.equal(receipt.diagram.title, '@startdef(id=review) review-output');
  assert.deepEqual(result.sourceMap['documents.0.diagram.title'], { file: 'wrapper.ink', line: 2, column: 3 });
  assert.equal(result.sourceMap['documents.0.sourceId'].column, 16);
});

test('accepts case-insensitive definition IDs and preserves the whitespace filename behavior', () => {
  const source = definition('class Example', '@startdef(ID=two words)');
  const result = compileDocumentSet(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.documents[0].sourceId, 'two words');
  assert.equal(result.input.documents[0].outputName, 'words)');
  assert.equal(result.input.documents[0].diagram.title, '@startdef(ID=two words)');
});

test('uses decorated wrappers and keeps body origin through prefix masking', () => {
  const source = lines('/* @startdef(id=REVIEW)', '* class Reviewer', '* @enddef */');
  const result = compileText(source, { sourceName: 'host.java' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.title, '@startdef(id=REVIEW)');
  assert.equal(result.sourceMap.title.column, 4);
  assert.equal(result.preprocessed.lines[1].location.file, 'host.java');
  assert.equal(result.preprocessed.lines[1].location.line, 2);
});

test('executes distinct definition receipts in source order even when IDs repeat', () => {
  const source = lines(
    definition('!log first\nclass First'),
    definition('!log second\nclass Second'),
    wrapped('!log caller\nA -> B : Review'),
  );
  const result = compileDocumentSet(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.logs.map(log => log.text), ['first', 'second', 'caller']);
  assert.deepEqual(result.input.documents.slice(0, 2).map(entry => entry.sourceId), ['REVIEW', 'REVIEW']);
});

test('isolates receipt variables and callables from the later diagram', () => {
  const source = lines(
    definition('!$prepared=3\n!function $local() !return 4\nclass Plain'),
    wrapped('A -> B : %variable_exists("$prepared") %function_exists("$local")'),
  );
  const result = compileDocumentSet(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.documents[1].diagram.events[0].label, '0 0');
});

test('captures the completed body prefix and logs before a failed receipt assertion', () => {
  const source = definition('!log started\nclass Early\n!assert 0 : "stopped"\nclass Late');
  const result = compileText(source, { sourceName: 'receipts.ink' });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'stopped');
  assert.equal(result.diagnostics[0].location.line, 4);
  assert.deepEqual(result.logs.map(log => log.text), ['started']);
  assert.equal(result.preprocessed.source, '@startuml\nclass Early');
});

test('locates failed receipt diagnostics and continues later source envelopes', () => {
  const source = lines(
    definition('!assert 0 : "broken"'),
    wrapped('!log later\nA -> B : completed'),
  );
  const result = compileDocumentSet(source, { sourceName: 'phases.ink' });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].path, 'documents.0.diagram');
  assert.equal(result.sourceMap['documents.0.sourceId'].line, 1);
  assert.equal(result.sourceMap['documents.1.diagram.events.0'].line, 6);
  assert.deepEqual(result.logs.map(log => log.text), ['later']);
});

test('ignores body export options and reports their locations in a fixed review order', () => {
  const source = definition('!option handwritten true\n!option svgTitle Receipt\n  !option svgDesc Body\nclass Reviewer');
  const result = compileText(source, { sourceName: 'options.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.location.line, item.location.column]),
    [['text-definition-option-noop', 3, 1], ['text-definition-option-noop', 4, 3], ['text-definition-option-noop', 2, 1]]);
  assert.equal(result.input.exportOptions, undefined);
  assert.equal(result.preprocessed.svgOptionDirectives.length, 2);
  assert.equal(result.preprocessed.handwrittenOptionDirectives.length, 1);
  assert.equal(result.preprocessed.source, '@startuml\nclass Reviewer\n@enduml');
});

test('preserves bodies with stray transport commands until a display reader needs them', () => {
  const receipt = compileText(definition('@append class Reviewer\n@unpause'));
  assert.equal(receipt.ok, true);
  assert.match(receipt.preprocessed.source, /@append class Reviewer\n@unpause/);
  const ordinary = compileText(wrapped('@append class Reviewer'));
  assert.equal(ordinary.diagnostics[0].message, 'This transport command requires an active @pause.');
});

test('prepares asynchronously included body text once and retains physical module origin', async () => {
  const supplied = createMemoryIncludeResolver({ 'folder/template.ink': '!log included\nclass Template' });
  const calls = [];
  const source = definition('!include folder/template.ink');
  const actual = await compileTextAsync(source, { sourceName: 'root.ink', include: async request => {
    calls.push(request.target);
    return supplied(request);
  } });
  assert.deepEqual(actual, compileText(source, { sourceName: 'root.ink', include: supplied }));
  assert.deepEqual(calls, ['folder/template.ink']);
  assert.equal(actual.preprocessed.lines[1].location.file, 'folder/template.ink');
  assert.equal(actual.preprocessed.logs[0].text, 'included');
});

test('shares libraries imported during receipts without executing their member diagrams', async () => {
  const archive = zipRecords([{ name: 'view.ink', source: 'class FromArchive' }]).bytes;
  const library = createMemoryLibraryResolver({ 'sources.zip': archive });
  const source = lines(definition('!import sources.zip\nclass Ignored'), wrapped('!include view.ink'));
  const result = await compileDocumentSetAsync(source, { library: async request => library(request) });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.documents[0].diagram.title, '@startdef(id=REVIEW)');
  assert.equal(result.input.documents[1].diagram.nodes[0].id, 'FromArchive');
});

test('renders the receipt title in both backends and carries the original authored source', async () => {
  const source = definition('class Body');
  for (const renderer of rendererNames) {
    const svg = await renderSvg(source, { renderer, metadata: true });
    const receipt = extractDiagramMetadata(svg);
    assert.equal(receipt.source, source);
    assert.equal(receipt.model.title, '@startdef(id=REVIEW)');
    assert.match(receipt.expandedSource, /end title/);
    assert.doesNotMatch(receipt.expandedSource, /class Body/);
  }
});
