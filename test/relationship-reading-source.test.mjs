import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const base = 'class Reader\nclass Loan\n';
const edge = line => parseDiagram(base + line).edges[0];
const svgRoot = view => new DOMParser().parseFromString(view.svg, 'image/svg+xml');
const triangle = view => Array.from(svgRoot(view).getElementsByTagName('g')).find(node => node.hasAttribute('data-label-direction'));
const xOfTip = view => Number(/^M\s*(-?[\d.]+)/.exec(triangle(view).getElementsByTagName('path')[0].getAttribute('d'))[1]);

test('The first separated marker defines a reading direction beside the central name', () => {
  const left = edge('Reader --> Loan : < holds');
  const right = edge('Reader --> Loan : "source" holds > "target"');
  assert.deepEqual([left.label, left.labelDirection], ['holds', 'source']);
  assert.deepEqual([right.label, right.labelDirection, right.sourceRole, right.targetRole], ['holds', 'target', 'source', 'target']);
});

test('Reversed semantic endpoints remap a reading marker and retain its physical location', () => {
  const relation = '  Reader <-- Loan : < links';
  const source = base + '!include arrow.ink';
  const result = compileText(source, { sourceName: 'report.ink', include: createMemoryIncludeResolver({ 'arrow.ink': relation }) });
  assert.ok(result.ok);
  assert.deepEqual([result.input.edges[0].from, result.input.edges[0].to, result.input.edges[0].labelDirection], ['Loan', 'Reader', 'target']);
  assert.deepEqual(result.sourceMap['edges.0.labelDirection'], { file: 'arrow.ink', line: 1, column: relation.lastIndexOf('<') + 1,
    expansionTrace: [{ file: 'report.ink', line: 3, column: 1 }] });
});

test('An isolated marker creates a measured center label without ordinary name text', async () => {
  const model = parseDiagram(base + 'Reader --> Loan : >');
  assert.equal(model.edges[0].label, '');
  const view = await render(model);
  const [label] = view.layout.edges[0].labels;
  assert.equal(label.position, 'center');
  assert.ok(label.width >= 32 && label.height > 0);
  assert.equal(triangle(view).getAttribute('data-label-direction'), 'target');
});

test('Angles within text and on later lines keep their literal meaning', () => {
  for (const [value, expected] of [['typed<', 'typed<'], ['<>', '<>'], ['>>', '>>'], ['main\\nsecond >', 'main\nsecond >']]) {
    const result = edge('Reader -- Loan : ' + value);
    assert.equal(result.label, expected);
    assert.equal(result.labelDirection, undefined);
  }
  for (const [diagram, caption] of [
    ['Reader -> Loan: holds >', d => d.events[0].label],
    ['state Ready\nstate Read\nReady --> Read : holds >', d => d.edges[0].trigger],
  ]) assert.equal(caption(parseDiagram(diagram)), 'holds >');
});

test('Canonical reading choices reserve the same space and reverse the visible triangle only', async () => {
  const model = { type: 'class', direction: 'right',
    nodes: [{ id: 'Reader', kind: 'class' }, { id: 'Loan', kind: 'class' }],
    edges: [{ from: 'Reader', to: 'Loan', kind: 'directed-association', label: 'holds' }] };
  for (const renderer of ['inkstick', 'excalidraw']) {
    const ordinary = await render(model, { renderer });
    const targetModel = { ...model, edges: [{ ...model.edges[0], labelDirection: 'target' }] };
    const sourceModel = { ...model, edges: [{ ...model.edges[0], labelDirection: 'source' }] };
    const target = await render(targetModel, { renderer });
    const source = await render(sourceModel, { renderer });
    const label = target.layout.edges[0].labels[0];
    assert.ok(Math.abs(label.width - ordinary.layout.edges[0].labels[0].width - 20) < 1e-8);
    assert.deepEqual(label, source.layout.edges[0].labels[0]);
    assert.deepEqual(target.layout.edges[0].points, source.layout.edges[0].points);
    assert.ok(xOfTip(target) > xOfTip(source));
    assert.equal(triangle(ordinary), undefined);
    assert.equal(target.svg, (await render(targetModel, { renderer })).svg);
  }
});

test('Reading direction uses canonical end names in the schema', () => {
  const model = parseDiagram(base + 'Reader --> Loan : borrows >');
  assert.equal(validate(model).ok, true);
  model.edges[0].labelDirection = 'right';
  assert.equal(validate(model).ok, false);
});

test('Canonical directions reserve and paint name triangles in lane and State Region layouts', async () => {
  for (const fixture of ['activity-swimlanes', 'state-regions']) {
    const input = JSON.parse(await readFile(new URL('../examples/' + fixture + '.json', import.meta.url), 'utf8'));
    const target = input.edges.find(edge => edge.label || edge.trigger) ?? input.edges[0];
    target.labelDirection = 'source';
    const view = await render(input, { renderer: 'excalidraw' });
    assert.equal(triangle(view).getAttribute('data-label-direction'), 'source');
  }
});

test('The runnable example keeps reading triangles away from both relationship heads', async () => {
  const source = await readFile(new URL('../examples/relationship-reading.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    const groups = Array.from(svgRoot(view).getElementsByTagName('g'));
    assert.equal(groups.filter(node => node.hasAttribute('data-label-direction')).length, 2);
    assert.equal(groups.filter(node => node.getAttribute('data-target-marker') === 'open').length, 2);
  }
});
