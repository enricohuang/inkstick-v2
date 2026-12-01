import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/description-default-font-size.ink', import.meta.url), 'utf8');
const model = source => applyStyleRules(parseDiagram(source));
const sizes = node => [node.headerTextStyle?.size, node.memberTextStyle?.size, node.stereotypeTextStyle?.size];
const sheets = new Map([
  ['component', 'component Intake\ncomponent Relay\nIntake --> Relay'],
  ['deployment', 'node Intake <<Checked>>\nartifact Relay <<Queue>>\nIntake --> Relay'],
  ['use-case', 'actor Intake <<Checked>>\nusecase Relay <<Queue>>\nIntake --> Relay'],
  ['package', 'package Intake <<Checked>> {\n}\npackage Relay <<Queue>> {\n}\nIntake ..> Relay'],
]);

test('Description and Package captions normalize stereotypes with their ordinary text', () => {
  for (const [family, body] of sheets) {
    const diagram = model('skinparam DefaultFontSize -23\n' + body);
    assert.equal(diagram.type, family);
    for (const node of diagram.nodes) assert.deepEqual(sizes(node), [23, 23, 23]);
    assert.equal(diagram.edges[0].style.text.size, 23);
  }
});

test('a qualified Description font size includes the matching stereotype caption in either order', () => {
  const qualified = 'skinparam DefaultFontSize<<checked>> 23';
  const fallback = 'skinparam DefaultFontSize 19';
  for (const settings of [[qualified, fallback], [fallback, qualified]]) {
    const diagram = model([...settings, sheets.get('use-case')].join('\n'));
    assert.deepEqual(sizes(diagram.nodes[0]), [23, 23, 23]);
    assert.deepEqual(sizes(diagram.nodes[1]), [19, 19, 19]);
  }
});

test('the same mixed Class sheet uses a raw fallback for the box and ordinary size for its stencil', () => {
  const body = 'allowmixing\nclass Parcel <<Checked>>\nnode Depot <<Checked>>\nParcel -- Depot';
  const diagram = model('skinparam DefaultFontSize -23\n' + body);
  assert.equal(diagram.type, 'class');
  assert.deepEqual(sizes(diagram.nodes[0]), [23, 23, 12]);
  assert.deepEqual(sizes(diagram.nodes[1]), [23, 23, 23]);
});

test('an active Description overflow retains the original FontSize location', () => {
  const body = sheets.get('deployment');
  const bad = compileText('skinparam DefaultFontSize<<Checked>> 2147483648\n' + body);
  assert.equal(bad.ok, false);
  assert.match(bad.diagnostics.at(-1).message, /signed 32-bit/);
  assert.deepEqual(bad.diagnostics.at(-1).location, { line: 1, column: 1 });
  const inactive = compileText('skinparam DefaultFontSize<<Other>> 2147483648\n' + body);
  assert.ok(inactive.ok);
  assert.match(inactive.diagnostics[0].message, /unused or replaced/);
});

test('both drawing styles measure normalized Description captions and external notes', async () => {
  for (const renderer of rendererNames) {
    const view = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    for (const caption of ['Routing hub', 'Receipt printer', '«Checked»', '«Output»', 'sends receipt', 'verify cable']) {
      assert.equal(size(caption), '27', `${renderer} ${caption}`);
    }
    assert.ok(size('Dispatch desk') && size('Dispatch desk') !== '27');
  }
});
