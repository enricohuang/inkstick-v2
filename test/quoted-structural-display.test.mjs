import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';
import { DOMParser } from '@xmldom/xmldom';

test('quoted headings decode display controls after their identities are bound', () => {
  const source = String.raw`class "Bay\tCargo"
class "Crew\tBoard<T>" as Crew
class "Manifest%tab()Review%newline()Complete" as Clerk
"Bay\tCargo" --> Crew`;
  const compiled = compileText(source);
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  const [bay, crew, clerk] = compiled.input.nodes;
  assert.equal(bay.label, 'Bay\tCargo');
  assert.deepEqual(bay.qualifiedName, [String.raw`Bay\tCargo`]);
  assert.equal(crew.label, 'Crew\tBoard');
  assert.deepEqual(crew.templateParameters, ['T']);
  assert.equal(clerk.label, 'Manifest\tReview\nComplete');
  assert.deepEqual(compiled.input.edges.map(({ from, to }) => [from, to]), [[bay.id, crew.id]]);
  assert.equal(compiled.sourceMap['nodes.2.label.$display.1'].line, 3);
});

test('a quoted circle keeps the lexical endpoint while the title displays a tab', () => {
  const source = String.raw`() "Bay\tCargo"
class Ledger
"Bay\tCargo" --> Ledger`;
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.nodes.length, 2);
  const [circle] = result.input.nodes;
  assert.equal(circle.label, 'Bay\tCargo');
  assert.equal(circle.classifierSymbol, 'circle');
  assert.deepEqual(circle.qualifiedName, [String.raw`Bay\tCargo`]);
  assert.equal(result.input.edges[0].from, circle.id);
});

test('aligned rows preserve physical origins and compose with explicit foreground paint', async () => {
  const source = String.raw`class "Bay\lCargo\rDispatch" as Dock #text:blue
class "Literal\\tControl" as Literal`;
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [dock, literal] = result.input.nodes;
  assert.equal(dock.label, 'Bay\nCargo\rDispatch');
  assert.equal(dock.headerTextStyle.alignment, 'right');
  assert.equal(dock.style.text.color, '#0000ff');
  assert.equal(literal.label, String.raw`Literal\tControl`);
  assert.deepEqual(result.sourceMap['nodes.0.headerTextStyle.alignment'], { line: 1, column: 18 });
  assert.equal(result.sourceMap['nodes.0.label.$display.1'].column, 13);
  assert.equal(result.sourceMap['nodes.0.label.$display.2'].column, 20);
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const visible = Array.from(xml.getElementsByTagName('text')).map(row => row.textContent);
    for (const row of ['Bay', 'Cargo', 'Dispatch']) assert.ok(visible.includes(row));
  }
});

test('Package and Description captions keep the authored heading and their own stencil rules', () => {
  const p = compileText(String.raw`diagram package
package "Bay\rCargo" as Archive {
  package Inner
}`);
  assert.ok(p.ok, JSON.stringify(p.diagnostics));
  assert.equal(p.input.nodes[0].label, 'Bay\rCargo');
  assert.equal(p.input.nodes[0].id, 'Archive');
  assert.equal(p.input.nodes[0].headerTextStyle.alignment, 'right');
  const c = compileText(String.raw`component "Bay\lCargo" as Archive`);
  assert.ok(c.ok, JSON.stringify(c.diagnostics));
  assert.equal(c.input.nodes[0].label, 'Bay\nCargo');
  assert.equal(c.input.nodes[0].headerTextStyle, undefined);
});
