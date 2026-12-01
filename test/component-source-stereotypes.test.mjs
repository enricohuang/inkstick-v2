import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, nodeStereotypes, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/component-source-stereotypes.ink', import.meta.url), 'utf8');

test('Component captions accept bare, quoted and bracketed aliases with stereotype origins', () => {
  for (const [statement, label, column] of [
    ['component Parcel as Box <<Verified>>', 'Parcel', 27],
    ['component "Parcel intake" as Box <<Verified>>', 'Parcel intake', 36],
    ['[Parcel intake] as Box <<Verified>>', 'Parcel intake', 26],
  ]) {
    const result = compileText(statement);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(result.input.type, 'component');
    const [owner] = result.input.nodes;
    assert.deepEqual([owner.id, owner.kind, owner.label, owner.stereotype], ['Box', 'component', label, 'Verified']);
    assert.deepEqual(result.sourceMap['nodes.0.stereotype'], { line: 1, column });
  }
});

test('reopened Components retain the label until a new ordered group is declared', () => {
  const first = compileText('component Dispatch <<Draft>>\ncomponent Dispatch');
  assert.ok(first.ok);
  assert.equal(first.input.nodes[0].stereotype, 'Draft');
  const replacement = compileText('[Dispatch] <<Draft>>\n[Dispatch] <<Checked>> <<Overnight>>');
  assert.ok(replacement.ok);
  assert.deepEqual(nodeStereotypes(replacement.input.nodes[0]), ['Checked', 'Overnight']);
  assert.equal(replacement.sourceMap['nodes.0.stereotypes.0'].line, 2);
});

test('bracketed Component relationship endpoints still reach their normal reader', () => {
  const result = compileText('[Sender] --> [Receiver] : send');
  assert.ok(result.ok);
  assert.equal(result.input.type, 'component');
  assert.deepEqual(result.input.edges.map(edge => [edge.from, edge.to, edge.kind]), [['Sender', 'Receiver', 'dependency']]);
});

test('both drawing styles measure stereotyped Component captions with the ordinary size', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    for (const caption of ['Voucher service', 'Persistence', '«Verified»', '«Record»', 'store receipt']) {
      assert.equal(size(caption), '23', `${renderer} ${caption}`);
    }
  }
});
