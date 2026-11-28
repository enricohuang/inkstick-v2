import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileDocumentSetAsync, createMemoryIncludeResolver, createMemoryLibraryResolver,
  parseDocumentSet, renderDocuments, rendererNames,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const zip = modules => zipRecords(Object.entries(modules).map(([name, source]) => ({ name, source }))).bytes;
const library = createMemoryLibraryResolver({
  'source.zip': zip({
    'class.ink': 'class Shared',
    'message.ink': 'A -> B : Shared',
    'pages.ink': 'class Shared\nnewpage\nclass Next',
    'kit/module.ink': '!include neighbour.ink',
    'kit/neighbour.ink': 'class Sibling',
  }),
  'other.jar': zip({ 'class.ink': 'class Other' }),
});
const wrapped = (...bodies) => bodies.map(body => `@startuml\n${body}\n@enduml`).join('\n');
const classPacket = wrapped('!import source.zip\n!include class.ink', '!include class.ink');
const nodeIds = packet => packet.documents.map(entry => entry.diagram.nodes.map(node => node.id));

test('keeps imported search paths across two source envelopes with physical member origins', () => {
  const result = compileDocumentSet(classPacket, { library, sourceName: 'packet.ink' });
  assert.equal(result.ok, true);
  assert.deepEqual(nodeIds(result.input), [['Shared'], ['Shared']]);
  const origin = result.sourceMap['documents.1.diagram.nodes.0'];
  assert.equal(origin.file, 'archive:///source.zip/class.ink');
  assert.deepEqual(origin.expansionTrace, [{ file: 'packet.ink', line: 6, column: 1 }]);
  assert.equal(result.sources['archive:///source.zip/class.ink'], 'class Shared');
});

test('keeps async document results identical while requesting each root import once', async () => {
  const targets = [];
  const asyncResult = await compileDocumentSetAsync(classPacket, { library: async request => {
    targets.push(request.target);
    return library(request);
  } });
  assert.deepEqual(asyncResult, compileDocumentSet(classPacket, { library }));
  assert.deepEqual(targets, ['source.zip']);
});

test('resets independent variables, random streams and include-once marks per envelope', () => {
  const body = '!include_once message.ink\nA -> B : %variable_exists("$flag") %random(0, 200)';
  const input = wrapped(`!import source.zip\n!$flag="saved"\n${body}`, body);
  const parsed = parseDocumentSet(input, { library, runtime: { seed: 317 } });
  const messages = parsed.documents.map(row => row.diagram.events.filter(e => e.type === 'message').map(e => e.label));
  assert.equal(messages[0][0], 'Shared');
  assert.equal(messages[1][0], 'Shared');
  assert.match(messages[0][1], /^1 \d+$/);
  assert.equal(messages[1][1], messages[0][1].replace(/^1 /, '0 '));
});

test('considers only preceding imports and continues parsing later envelopes after a failure', () => {
  const packet = wrapped('!include class.ink', '!import source.zip\n!include class.ink');
  const result = compileDocumentSet(packet, { library, sourceName: 'late.ink' });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].path, 'documents.0.diagram');
  assert.deepEqual(result.diagnostics[0].location, { file: 'late.ink', line: 2, column: 1 });
  assert.equal(result.sourceMap['documents.1.diagram.nodes.0'].file, 'archive:///source.zip/class.ink');
});

test('preserves import order and explicit overrides across structural pages', () => {
  const packet = wrapped('!import source.zip\n!include pages.ink', '!import other.jar\n!include class.ink');
  assert.deepEqual(nodeIds(parseDocumentSet(packet, { library })), [['Shared'], ['Next'], ['Shared']]);
  const include = createMemoryIncludeResolver({ 'class.ink': 'class Override' });
  const result = parseDocumentSet(packet, { library, include });
  assert.deepEqual(nodeIds(result), [['Shared'], ['Next'], ['Override']]);
  assert.equal(result.documents[0].sourcePage.count, 2);
  assert.equal(result.documents[1].sourcePage.number, 2);
});

test('reuses the containing archive for an owned relative member reached in a later envelope', () => {
  const packet = wrapped('!import source.zip\nclass Local', '!include kit/module.ink');
  const include = createMemoryIncludeResolver({ 'neighbour.ink': 'class Explicit' });
  const result = compileDocumentSet(packet, { include, library });
  assert.deepEqual(nodeIds(result.input), [['Local'], ['Sibling']]);
  const neighbour = result.sourceMap['documents.1.diagram.nodes.0'];
  assert.equal(neighbour.file, 'archive:///source.zip/kit/neighbour.ink');
  assert.equal(neighbour.expansionTrace.length, 2);
});

test('enforces a packet-wide library budget and resets it for parallel packets', async () => {
  const load = request => ({ id: request.target, include: () => undefined });
  const start = prefix => Array.from({ length: 33 }, (_, index) => `!import ${prefix}-${index}.zip`).join('\n');
  const first = `${start('one')}\nclass One`;
  const second = `${start('two')}\nclass Two`;
  const tooMany = compileDocumentSet(wrapped(first, second), { library: load });
  assert.equal(tooMany.diagnostics[0].path, 'documents.1.diagram');
  assert.equal(tooMany.diagnostics[0].code, 'text-unsupported');
  const [one, two] = await Promise.all([
    compileDocumentSetAsync(wrapped(first), { library: load }),
    compileDocumentSetAsync(wrapped(second), { library: load }),
  ]);
  assert.ok(one.ok && two.ok);
});

test('uses the compiled packet once and produces the same seeded renderings as expanded models', async () => {
  const packet = parseDocumentSet(wrapped('class Shared', 'class Shared'));
  for (const renderer of rendererNames) {
    let calls = 0;
    const rendered = await renderDocuments(classPacket, {
      renderer,
      preprocess: { library: request => { calls++; return library(request); } },
    });
    const expected = await renderDocuments(packet, { renderer });
    assert.equal(calls, 1);
    assert.deepEqual(rendered.map(row => row.svg), expected.map(row => row.svg));
  }
});
