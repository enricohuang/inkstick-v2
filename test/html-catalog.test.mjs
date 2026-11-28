import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportHtml, htmlClassifierKinds, maxHtmlBytes, maxHtmlFiles, parseDiagram, supportedUmlVersions } from '@inkstick/core';

const file = (sample, name) => sample.files.find(row => row.fileName === name)?.text;
const page = (sample, id) => file(sample, 'classifier-' + id + '.html');
const metadata = html => {
  const escaped = /<template id="inkstick-source" data-format="json">([\s\S]*?)<\/template>/.exec(html)?.[1];
  if (escaped === undefined) return undefined;
  return JSON.parse(new DOMParser().parseFromString('<packet>' + escaped + '</packet>', 'application/xml').documentElement.textContent);
};

test('The catalog lists stable IDs, local assets, and complete affected notices', async () => {
  const source = { type: 'class', nodes: [
    { id: 'Root', kind: 'package' },
    { id: 'Draft', kind: 'class', parent: 'Root', label: 'Review', qualifiedName: ['Root', 'Review'] },
    { id: 'ReviewPolicy', kind: 'interface', label: 'Review' },
  ] };
  const result = await exportHtml(source, { renderer: 'excalidraw', overview: false });
  assert.equal(result.classifierCount, 2);
  assert.deepEqual(result.files.map(row => [row.fileName, row.mimeType, row.entityId]), [
    ['index.html', 'text/html', undefined], ['classifier-Draft.html', 'text/html', 'Draft'],
    ['classifier-ReviewPolicy.html', 'text/html', 'ReviewPolicy'], ['inkstick.css', 'text/css', undefined],
    ['NOTICE.txt', 'text/plain', undefined],
  ]);
  assert.equal(result.mimeType, 'text/html');
  assert.match(file(result, 'index.html'), /href="classifier-Draft\.html" data-reference="Draft">Root\.Review<\/a>/);
  assert.match(page(result, 'Draft'), /<p class="breadcrumb">Root<\/p>/);
  assert.match(file(result, 'inkstick.css'), /font-family:'Inkstick Excalifont';src:url\(data:font\/ttf;base64,/);
  assert.match(file(result, 'inkstick.css'), /font-family:'Inkstick Mono'/);
  assert.match(file(result, 'NOTICE.txt'), /SIL OPEN FONT LICENSE/i);
  assert.match(file(result, 'NOTICE.txt'), /Excalidraw MIT License/);
  assert.doesNotMatch(file(result, 'index.html'), /<svg|<template/);
  assert.ok(htmlClassifierKinds.includes('association-class'));
});

test('Classifier documentation uses stable member addresses and structured modifiers', async () => {
  const source = { type: 'class', nodes: [{
    id: 'Shelf', kind: 'class', abstract: true, stereotype: 'record', templateParameters: ['T'],
    attributes: [{ name: 'code', type: 'String', visibility: 'private', static: true }],
    operations: [{ name: 'place', parameters: ['item: T'], type: 'Boolean', abstract: true }],
    body: ['unexpected()', 'hasFlag'],
    bodyPresentations: { 0: { displayKind: 'field' }, 1: { displayKind: 'method', display: 'hasFlag()' } },
    constraints: ['size < limit'],
  }] };
  const result = await exportHtml(source, { overview: false });
  const read = page(result, 'Shelf');
  assert.match(read, /abstract class/);
  assert.match(read, /«record»/);
  assert.match(read, /Template parameters: <code>T<\/code>/);
  assert.match(read, /data-member="attributes\.0" data-operation="false"><code class="static">− code: String/);
  assert.match(read, /data-member="operations\.0" data-operation="true"><code style="font-style:italic">place\(item: T\): Boolean/);
  assert.match(read, /data-member="body\.0" data-operation="false"><code>unexpected\(\)/);
  assert.match(read, /data-member="body\.1" data-operation="true"><code>hasFlag\(\)/);
  assert.match(read, /size &lt; limit/);
});

test('Relationship directions, Association ends and references are independent of layout', async () => {
  const model = { type: 'class', nodes: [{ id: 'A', kind: 'class' }, { id: 'B', kind: 'class' }, { id: 'I', kind: 'interface' }],
    direction: 'left', edges: [
      { id: 'pair', from: 'A', to: 'B', kind: 'association', navigation: 'source', sourceRole: 'shelf', targetRole: 'parcel',
        sourceMultiplicity: '1', targetMultiplicity: '0..*', targetQualifiers: [{ name: 'position', type: 'Integer' }] },
      { id: 'rule', from: 'A', to: 'I', kind: 'realization' },
    ] };
  const result = await exportHtml(model, { overview: false });
  assert.equal(result.relationshipCount, 2);
  const read = page(result, 'A');
  assert.match(read, /data-edge="pair" data-from="A" data-to="B" data-kind="association" data-navigation="source"/);
  assert.match(read, /association<\/span> ← <a href="classifier-B\.html"/);
  assert.match(read, /\[1 → 0\.\.\*\]/);
  assert.match(read, /shelf → parcel/);
  assert.match(read, /&quot;position&quot;/);
  assert.match(read, /data-from="A" data-to="I" data-kind="realization"/);
});

test('Authoring source and the canonical model remain inert and exact in every metadata packet', async () => {
  const text = 'title Literal <script>window.receipt=1</script>\nclass Shelf';
  const result = await exportHtml(text, { metadata: true });
  const index = file(result, 'index.html');
  assert.match(index, /<svg\b/);
  assert.doesNotMatch(index, /<script>/);
  assert.equal(index.match(/id="inkstick-source"/g).length, 1);
  for (const html of [index, page(result, 'Shelf')]) {
    assert.deepEqual(metadata(html).model, parseDiagram(text));
    assert.equal(metadata(html).source, text);
  }
  assert.doesNotMatch(page(result, 'Shelf'), /<svg\b/);
});

test('Creole typography lowers to plain catalog captions with literal unknown tags', async () => {
  const result = await exportHtml({ type: 'class', textFormat: 'creole',
    nodes: [{ id: 'Intake', kind: 'class', label: '**Check** <custom>',
      attributes: ['//ready//', { name: 'protectedField', visibility: 'protected' }, { name: 'packageField', visibility: 'package' }] }] }, { overview: false });
  assert.match(page(result, 'Intake'), /<h1>Check &lt;custom&gt;<\/h1>/);
  assert.match(page(result, 'Intake'), /<code>ready<\/code>/);
  assert.match(page(result, 'Intake'), /<code># protectedField<\/code>/);
  assert.match(page(result, 'Intake'), /<code>~ packageField<\/code>/);
});

test('Catalogs accept builders and every supported UML version without modifying the model', async () => {
  const fromBuilder = await exportHtml(diagram('class').class('Bin'), { overview: false });
  assert.ok(page(fromBuilder, 'Bin'));
  for (const umlVersion of supportedUmlVersions) {
    const input = { type: 'class', umlVersion, nodes: [{ id: 'Bin', kind: 'class' }] };
    const before = JSON.stringify(input);
    const result = await exportHtml(input, { overview: false, metadata: true });
    assert.equal(JSON.stringify(input), before);
    assert.equal(metadata(page(result, 'Bin')).model.umlVersion, umlVersion);
  }
});

test('Unsupported-family and size failures retain diagnostic codes and bounds', async () => {
  await assert.rejects(exportHtml('Desk -> Locker: Claim', { overview: false }), error => {
    const diagnostic = error.diagnostics.at(-1);
    return diagnostic.code === 'html-family' && diagnostic.location.line === 1;
  });
  await assert.rejects(exportHtml('class Box', { maxBytes: 20, overview: false }), /limited to 20 UTF-8 bytes/);
  await assert.rejects(exportHtml('class Box', { maxBytes: maxHtmlBytes + 1 }), /positive safe integer/);
  await assert.rejects(exportHtml('class Box', { overview: 'false' }), /overview must be a boolean/);
  assert.equal(maxHtmlFiles, 5000);
});

test('The runnable dispatch source produces an overview and linked Class pages in both styles', async () => {
  const input = await readFile(new URL('../examples/class-catalog.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await exportHtml(input, { renderer, metadata: true });
    assert.equal(result.classifierCount, 3);
    assert.equal(result.relationshipCount, 2);
    assert.match(file(result, 'index.html'), /<svg\b/);
    assert.match(page(result, 'Dispatch'), /href="classifier-Tracking\.html"/);
    assert.match(page(result, 'Dispatch'), /release\(\): Boolean/);
    assert.equal(metadata(file(result, 'index.html')).renderer, renderer);
  }
});
