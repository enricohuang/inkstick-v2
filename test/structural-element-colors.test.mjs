import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/structural-element-colors.ink', import.meta.url), 'utf8');

test('a dark shape paint shares its ordinary cascade slot and keeps its physical origin', () => {
  const result = compileText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const rules = result.input.styleRules;
  const named = rules.map((rule, index) => ({ ...rule, index }));
  const [ordinary, dark] = named.filter(rule => rule.selector.target === 'element' && rule.style.color);
  const arrow = named.find(rule => rule.selector.target === 'edge' && rule.style.color);
  assert.equal(ordinary.style.color, '#2b5685');
  assert.equal(dark.colorScheme, 'dark');
  assert.equal(dark.style.color, '#456abf');
  assert.ok(ordinary.index < dark.index && dark.index < arrow.index);
  assert.equal(result.sourceMap['styleRules.' + dark.index + '.style.color'].line, 13);
  assert.equal(result.sourceMap['styleRules.' + arrow.index + '.style.color'].line, 9);
});

for (const renderer of rendererNames) {
  const options = { renderer, metadata: false };

  test(`${renderer} paints common boxes and preserves the specific arrow in both schemes`, async () => {
    const model = parseText(source);
    const day = await render(model, options);
    const night = await render({ ...model, colorScheme: 'dark' }, options);
    for (const { svg } of [day, night]) assert.match(svg, /stroke="#bd4274"/);
    assert.match(day.svg, /stroke="#2b5685"/);
    assert.match(day.svg, /fill="#bedaee"/);
    assert.match(day.svg, /fill="#29743c"/);
    assert.match(night.svg, /stroke="#456abf"/);
    assert.match(night.svg, /fill="#233f4b"/);
    assert.match(night.svg, /fill="#cdefb9"/);
    assert.deepEqual(day.layout.edges[0].points, night.layout.edges[0].points);
    assert.equal(model.nodes[0].style, undefined);
  });

  test(`${renderer} uses matching generic paint on Map panels and retains explicit paint`, async () => {
    const object = {
      type: 'object', theme: 'clean',
      nodes: [
        { id: 'Dispatch', kind: 'object', objectNotation: 'map', mapEntries: [{ key: 'counter', value: 'West' }],
          style: { color: '#6f3512' } },
      ],
      edges: [],
      styleRules: [
        { selector: { target: 'element', kind: 'object' },
          style: { background: '#e9f0f7', color: '#365591', text: { color: '#353975' } } },
        { selector: { target: 'element', kind: 'component' }, style: { background: '#334412' } },
      ],
    };
    const { svg } = await render(object, options);
    assert.match(svg, /stroke="#6f3512"/);
    assert.match(svg, /fill="#e9f0f7"/);
    assert.match(svg, /fill="#353975"/);
    assert.doesNotMatch(svg, /#334412/);
  });
}
