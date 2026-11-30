import assert from 'node:assert/strict';
import test from 'node:test';
import { extractDiagramMetadata, obfuscate, obfuscateDiagram, obfuscateDocumentSet, parseText, renderSvg, validate } from '@inkstick/core';

test('graph identities, references, multiplicities and case-folded styles survive', async () => {
  const input = parseText('title Internal warehouse\nclass Warehouse <<Receiving>> {\n+ route()\n}\nclass Bin\nWarehouse "1" -- "0..*" Bin : stocks');
  input.styleRules = [{ selector: { target: 'node-header', stereotype: 'receiving', stereotypeCase: 'insensitive' },
    style: { text: { color: '#123456' } } }];
  const before = JSON.stringify(input);
  const result = obfuscateDiagram(input);
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(result, obfuscate(input));
  assert.equal(result.edges[0].from, result.nodes[0].id);
  assert.equal(result.edges[0].to, result.nodes[1].id);
  assert.equal(result.edges[0].sourceMultiplicity, '1');
  assert.equal(result.edges[0].targetMultiplicity, '0..*');
  const svg = await renderSvg(result, { metadata: true });
  assert.match(svg, /#123456/);
  const metadata = extractDiagramMetadata(svg);
  assert.equal(metadata.source, undefined);
  assert.equal(metadata.expandedSource, undefined);
  assert.doesNotMatch(svg, /warehouse|stocks/i);
});

test('document-set aliases stay consistent and the original authoring data is excluded', () => {
  const packet = '@startuml first\nA -> B: route\n@enduml\n@startuml second\nB -> A: receipt\n@enduml';
  const result = obfuscateDocumentSet(packet);
  const [first, second] = result.documents.map(entry => entry.diagram);
  assert.equal(first.events[0].from, second.events[0].to);
  assert.equal(first.events[0].to, second.events[0].from);
  assert.doesNotMatch(JSON.stringify(result), /route|receipt|first|second/);
});

test('nested resources are discarded while typed timing values remain', () => {
  const input = parseText('robust "Receiver" as R\n@0\nR is idle\n@2\nR is loading');
  input.subdiagrams = { load: { diagram: parseText('class Producer') } };
  const result = obfuscate(input);
  assert.equal(result.subdiagrams, undefined);
  assert.deepEqual(result.tracks[0].changes.map(row => row.at), input.tracks[0].changes.map(row => row.at));
  assert.equal(validate(result).ok, true);
});
