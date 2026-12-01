import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { fontFace, fontFamily, render, rendererNames, validateModel } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const sample = JSON.parse(await readFile(new URL('../examples/canonical-monospaced-face.json', import.meta.url), 'utf8'));
const readText = svg => [...new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text')];
const fontOf = (rows, value) => rows.find(row => row.textContent.trim() === value)?.getAttribute('font-family');

test('Creole mono spans resolve an independent face through Classifier and document captions', async () => {
  for (const renderer of rendererNames) {
    const model = structuredClone(sample);
    model.caption.text += '\n[[https://example.org ""Gate19""]]\n<code>\nCode15\n</code>\n<font:mono>Manual20</font>';
    const { svg } = await render(model, { renderer });
    const rows = readText(svg);
    const diagramFace = renderer === 'excalidraw' ? 'Inkstick Excalifont' : 'Kalam';
    for (const value of ['Cargo17', 'Bay42']) assert.equal(fontOf(rows, value), diagramFace, value);
    for (const value of ['Stock', 'Released', 'Code15', 'Manual20', '""Gate19""']) assert.equal(fontOf(rows, value), 'Inkstick Mono', value);
    model.caption.text = '""Gate19"" <font:mono>Manual20</font>';
    const inline = readText((await render(model, { renderer })).svg);
    assert.equal(fontOf(inline, 'Gate19'), diagramFace);
    assert.equal(fontOf(inline, 'Manual20'), 'Inkstick Mono');
    delete model.nodes[0].headerTextStyle.monospacedFont;
    const ordinary = await render(model, { renderer });
    assert.equal(fontOf(readText(ordinary.svg), 'Cargo17'), 'Inkstick Mono');
  }
});

test('a captured font supplies span metrics and its selectable SVG face', async () => {
  const model = structuredClone(sample);
  const fixture = await readFile(new URL('./fixtures/fonts/sample-catalog.otf', import.meta.url));
  const face = fontFace(fixture);
  model.fonts = { Catalog: fontFamily([face]) };
  model.fontAliases['Dispatch Face'] = 'Catalog';
  model.nodes[0].label = 'Stock ""Ri""';
  for (const renderer of rendererNames) {
    const { svg } = await render(model, { renderer });
    assert.equal(fontOf(readText(svg), 'Ri'), fontExportName(face));
  }
});

test('unknown canonical mono faces are reported at the typed style field', () => {
  const model = {
    type: 'sequence', participants: [{ id: 'A' }, { id: 'B' }],
    events: [{ type: 'group', label: 'Review', events: [
      { type: 'message', from: 'A', to: 'B', label: '""Ri""', style: { text: { monospacedFont: 'Missing Face' } } },
    ] }],
  };
  const result = validateModel(model);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['font-unregistered', 'events.0.events.0.style.text.monospacedFont'],
  ]);
});
