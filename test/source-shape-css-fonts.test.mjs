import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-shape-css-fonts.ink', import.meta.url), 'utf8');

test('shared shape CSS emits its typed, stencil and Sequence caption rules', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  const { styleRules } = result.input;
  const at = styleRules.findIndex(({ selector, style }) =>
    selector.descriptionShape === 'actor' && selector.target === 'node-header' && style.text?.font === 'mono');
  assert.ok(at >= 0);
  assert.deepEqual(result.sourceMap['styleRules.' + at + '.style.text.font'], { line: 5, column: 12 });
  assert.ok(styleRules.some(({ selector }) => selector.kind === 'actor' && selector.target === 'node-header'));
  assert.ok(styleRules.some(({ selector }) => selector.kind === 'actor' && selector.target === 'participant'));
  assert.ok(styleRules.some(({ selector }) => selector.descriptionShape === 'queue' &&
    selector.stereotypeCase === 'insensitive' && selector.stereotypePriority === 'first'));
});

test('a Sequence family block emits only its shape caption roles, including Collections', () => {
  const result = compileText('<style>\nsequenceDiagram {\n  collections {\n    FontSize 23\n  }\n}\n</style>\ncollections Orders\nOrders -> Review');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.styleRules.map(({ selector, style }) => [selector.target, selector.kind, selector.diagram, style.text.size]),
    [['participant', 'collections', 'sequence', 23], ['participant-stereotype', 'collections', 'sequence', 23]]);
});

test('an active Component family scope keeps object captions independent in a Deployment view', () => {
  const result = compileText('<style>\ncomponentDiagram {\n  actor {\n    FontStyle bold\n  }\n}\n</style>\nnode Gate\nactor Guard\nGate -- Guard');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const { styleRules } = result.input;
  const shapeRules = styleRules.filter(({ selector }) => selector.descriptionShape === 'actor');
  assert.deepEqual(shapeRules.map(({ selector }) => [selector.diagram, selector.excludeKinds]), [
    ['component', undefined], ['component', undefined], ['deployment', ['object']], ['deployment', ['object']],
  ]);
});

for (const renderer of rendererNames) {
  test(renderer + ' paints shared shape CSS in the selected Description view', async () => {
    const { svg } = await render(source, { renderer });
    const labels = Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
    const guard = labels.find(label => label.textContent === 'Dispatch guard');
    const queue = labels.find(label => label.textContent === 'Ready loads');
    assert.equal(guard.getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(guard.getAttribute('font-size'), '21');
    assert.equal(queue.getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(queue.getAttribute('fill'), '#8e3a60');
  });
}
