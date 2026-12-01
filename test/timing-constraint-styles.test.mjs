import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseDiagram, render, rendererNames, TimingSchema } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/timing-constraint-styles.json', import.meta.url), 'utf8'));
const constraintGroup = (svg, index) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(group => group.getAttribute('data-timing-constraint') === String(index));

test('Timing constraints inherit shared stroke and caption types through their builder', () => {
  const { type, tracks, constraints, ...options } = source;
  const builder = diagram(type, options);
  tracks.forEach(track => builder.signal(track));
  constraints.forEach(({ from, to, label, style }) => builder.constraint(from, to, label, style));
  assert.deepEqual(builder.build(), parseDiagram(source));
  assert.equal(TimingSchema.shape.constraints.unwrap().element.safeParse({ ...constraints[0], style: { headColor: 'none' } }).success, false);
});

test('the same-track range has muted guides and a separately styled stroke and caption', async () => {
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(source, { renderer });
    const range = constraintGroup(svg, 0);
    const paths = Array.from(range.getElementsByTagName('path'));
    const muted = renderer === 'inkstick' ? '#768295' : '#868e96';
    assert.equal(paths.filter(path => path.getAttribute('stroke') === muted).length, 2);
    assert.ok(paths.some(path => path.getAttribute('stroke') === '#000080' && path.getAttribute('stroke-dasharray') === '6 3'));
    assert.equal(range.getElementsByTagName('text')[0].getAttribute('font-size'), '19');
    assert.equal(range.getElementsByTagName('text')[0].getAttribute('fill'), '#800080');
    assert.ok(layout.constraints[0].from.x < layout.constraints[0].to.x);
    const cross = constraintGroup(svg, 1);
    assert.ok(Array.from(cross.getElementsByTagName('path')).every(path => path.getAttribute('stroke') === '#ff7f50'));
    assert.notEqual(layout.constraints[1].from.y, layout.constraints[1].to.y);
  }
});

test('hidden Timing constraint paint retains the caption and both measured anchors', async () => {
  const input = structuredClone(source);
  input.constraints[1].style.hidden = true;
  const { svg, layout } = await render(input);
  const group = constraintGroup(svg, 1);
  assert.equal(group.getElementsByTagName('path').length, 0);
  assert.equal(group.getElementsByTagName('text')[0].textContent, input.constraints[1].label);
  assert.ok(layout.constraints[1].to.x > layout.constraints[1].from.x);
});
