import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, diagram, exportXmi, extractDiagramMetadata, render, rendererNames, renderText, validate } from '@inkstick/core';

test('historical Par caption has its own spelling while preserving guards and origins', async () => {
  const source = await readFile(new URL('../examples/sequence-par2-tab.ink', import.meta.url), 'utf8');
  const compiled = compileText(source.replace('par2', 'PaR2'));
  assert.equal(compiled.ok, true);
  const [frame] = compiled.input.events;
  assert.equal(frame.operator, 'par');
  assert.equal(frame.notation, 'par2');
  assert.deepEqual(frame.operands.map(operand => operand.guard), ['Manual check', 'Automated check']);
  for (const field of ['operator', 'notation']) assert.deepEqual(compiled.sourceMap[`events.0.${field}`], { line: 4, column: 1 });
  for (const renderer of rendererNames) {
    const [historical, regular] = await Promise.all([
      render(source, { renderer, metadata: true }), render(source.replace('par2', 'par'), { renderer }),
    ]);
    assert.deepEqual(historical.layout.frames[0].headerLines, ['par2']);
    assert.deepEqual(regular.layout.frames[0].headerLines, ['par']);
    assert.equal(historical.layout.frames[0].operator, 'par');
    assert.ok(historical.layout.frames[0].tabWidth > regular.layout.frames[0].tabWidth);
    assert.deepEqual(historical.layout.rows.map(row => row.y), regular.layout.rows.map(row => row.y));
    assert.equal(extractDiagramMetadata(historical.svg).model.events[0].notation, 'par2');
  }
  assert.match((await renderText(source, { format: 'utxt' })).text, /par2/);
});

test('builders keep the Par XMI operator and reject the tab on other operators', () => {
  const sequence = diagram('sequence').participant('Weighbridge').participant('Customs')
    .fragment('par', [{ build: branch => branch.message('Weighbridge', 'Customs', 'Send weight') }], { notation: 'par2' });
  const model = sequence.build();
  assert.equal(model.events[0].notation, 'par2');
  const { xml } = exportXmi(model, { metadata: true });
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  const fragment = Array.from(document.getElementsByTagName('fragment')).find(element => element.hasAttribute('interactionOperator'));
  assert.equal(fragment.getAttribute('interactionOperator'), 'par');
  assert.match(xml, /par2/);
  const invalid = validate({ ...model, events: [{ ...model.events[0], operator: 'loop' }] });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.diagnostics.some(diagnostic => diagnostic.path === 'events.0.notation'));
});
