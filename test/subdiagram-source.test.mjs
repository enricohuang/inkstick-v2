import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileDocumentSet, compileText, compileTextAsync, extractDiagramMetadata, isDocumentSetInput, render, validate } from '@inkstick/core';

const example = readFileSync(new URL('../examples/subdiagram-source.ink', import.meta.url), 'utf8');
const withTitle = body => `title\n${body}\nend title\nclass Host`;
const embedded = body => `{{\n${body}\n}}`;

test('physical and escaped child source compile to separate canonical models', async () => {
  const result = compileText(example);
  assert.equal(result.ok, true);
  const { input, sourceMap } = result;
  assert.equal(input.type, 'sequence');
  assert.equal(input.events[1].label, 'Manifest\n<diagram:subdiagram_1>');
  assert.equal(input.events[2].label, 'Accepted\n<diagram:subdiagram_2>');
  assert.equal(input.subdiagrams.subdiagram_1.diagram.nodes[0].attributes[0].name, 'trackingId');
  assert.equal(input.subdiagrams.subdiagram_1.diagram.styleRules.find(rule => rule.selector.target === 'page').style.background, '#00000000');
  assert.equal(input.subdiagrams.subdiagram_2.diagram.nodes[0].id, 'Receipt');
  const labelMap = sourceMap['events.2.label.$display.1'];
  assert.equal(labelMap.line, 14);
  assert.equal(example.split('\n')[13].slice(labelMap.column - 1, labelMap.column + 1), '{{');

  const output = await render(example, { metadata: true });
  assert.equal((output.svg.match(/data-subdiagram="subdiagram_\d"/g) ?? []).length, 2);
  const metadata = extractDiagramMetadata(output.svg);
  assert.equal(metadata.source, example);
  assert.deepEqual(metadata.model, validate(example).diagram);
});

test('nested envelopes use the surrounding source only for physical token positions', () => {
  const source = '@startuml\r\n' + withTitle(embedded(
    'uml 2.4.1\n' + withTitle(embedded('class Deep')).replace('class Host', 'class Inner'),
  )).replaceAll('\n', '\r\n') + '\r\n@enduml';
  const result = compileText(source);
  assert.equal(result.ok, true);
  const child = result.input.subdiagrams.subdiagram_1.diagram;
  assert.equal(child.umlVersion, '2.4.1');
  assert.equal(child.nodes[0].id, 'Inner');
  assert.equal(child.subdiagrams.subdiagram_1.diagram.nodes[0].id, 'Deep');
  const inside = result.sourceMap['subdiagrams.subdiagram_1.diagram.subdiagrams.subdiagram_1.diagram.nodes.0'];
  assert.equal(inside.line, 7);
});

test('failed children retain the physical row and column in the enclosing document', () => {
  const physical = withTitle('  {{\n    class Good\n    nonsense invalid\n  }}');
  const escaped = String.raw`A -> B: Label\n{{\nclass Good\nnonsense invalid\n}}`;
  for (const [source, line] of [[physical, 4], [escaped, 1]]) {
    const row = source.split('\n')[line - 1];
    const result = compileText(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.equal(result.diagnostics[0].path, 'subdiagrams.subdiagram_1.diagram');
    assert.deepEqual(result.diagnostics[0].location, { line, column: row.indexOf('nonsense') + 1 });
    assert.equal(result.diagnostics[0].sourceLine, row);
  }
});

test('dangling envelopes, scope exclusions and excessive nesting fail with located hints', () => {
  for (const [body, pattern, code] of [
    ['{{\nclass Parcel', /Unclosed subdiagram/, 'text-syntax'],
    [embedded('gantt'), /Embedded gantt diagrams/, 'text-unsupported'],
    [Array.from({ length: 9 }).reduce(str => embedded(str), 'class Parcel'), /eight levels/, 'text-unsupported'],
    [Array.from({ length: 64 }, () => embedded('class Parcel')).join('\n'), /64 diagrams/, 'text-unsupported'],
  ]) {
    const result = compileText(withTitle(body));
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.match(result.diagnostics[0].message, pattern);
    assert.ok(result.diagnostics[0].location.line >= 2);
    assert.ok(result.diagnostics[0].hint);
  }
});

test('code fences, escaped delimiters and a short literal do not create child diagrams', () => {
  for (const body of ['<code>\n{{\nclass Parcel\n}}\n</code>', '~{{\nclass Parcel\n}}', '{{class Parcel}}']) {
    const result = compileText(withTitle(body));
    assert.equal(result.ok, true);
    assert.equal(result.input.subdiagrams, undefined);
    assert.match(result.input.title, /class Parcel/);
  }
});

test('an expanded child is read once with include-file origins and one log', async () => {
  const source = withTitle(embedded('!include parcel.ink'));
  const child = { id: 'catalog/parcel.ink', source: '!log once\nclass Parcel' };
  const settings = { sourceName: 'host.ink', include: request => {
    assert.equal(request.target, 'parcel.ink');
    return child;
  } };
  for (const result of [compileText(source, settings), await compileTextAsync(source, settings)]) {
    assert.equal(result.ok, true);
    const origin = result.sourceMap['subdiagrams.subdiagram_1.diagram.nodes.0'];
    assert.equal(origin.file, child.id);
    assert.equal(origin.line, 2);
    assert.deepEqual(result.preprocessed.logs.map(log => log.text), ['once']);
  }
});

test('structural page discovery ignores child page breaks', () => {
  const source = withTitle(embedded('A -> B: One\nnewpage Reply\nB -> A: Two'));
  assert.equal(isDocumentSetInput(source), false);
  assert.equal(compileText(source).input.subdiagrams.subdiagram_1.diagram.events[1].type, 'page-break');
  const documents = compileDocumentSet(`${source}\nnewpage\nclass Another`);
  assert.equal(documents.ok, true);
  assert.equal(documents.input.documents.length, 2);
  assert.ok(documents.input.documents[0].diagram.subdiagrams.subdiagram_1);
  assert.equal(documents.input.documents[1].diagram.subdiagrams, undefined);
});
