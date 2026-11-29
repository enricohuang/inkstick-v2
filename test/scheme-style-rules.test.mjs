import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/scheme-style-rules.json', import.meta.url), 'utf8'));

test('scheme-qualified rules remain ordered in the canonical model', () => {
  const diagram = parseModel(example);
  assert.deepEqual(diagram.styleRules.map(rule => rule.colorScheme), [undefined, 'dark', 'light', 'dark']);
  const bad = validateModel({ ...example, styleRules: [{ ...example.styleRules[0], colorScheme: 'dusk' }] });
  assert.equal(bad.ok, false);
});

for (const renderer of rendererNames) {
  const options = { renderer, metadata: false };
  test(`${renderer} selects page and relationship rules by scheme`, async () => {
    const night = await render(example, options);
    const day = await render({ ...example, colorScheme: 'light' }, options);
    assert.match(night.svg, /fill="#19392c"/);
    assert.match(night.svg, /stroke="#8af4b4"/);
    assert.doesNotMatch(night.svg, /#26563e/);
    assert.match(day.svg, /fill="#f6fff9"/);
    assert.match(day.svg, /stroke="#26563e"/);
    assert.deepEqual(night.layout.edges[0].points, day.layout.edges[0].points);
    const { colorScheme, ...implicit } = example;
    const blueprint = await render({ ...implicit, theme: 'blueprint' }, options);
    assert.match(blueprint.svg, /fill="#f6fff9"/);
    assert.match(blueprint.svg, /stroke="#26563e"/);
  });

  test(`${renderer} selects document rules before measuring and tie-breaking`, async () => {
    const scoped = {
      ...example,
      title: 'Receiving audit and related inspection documents at Quay Seven',
      styleRules: [...example.styleRules,
        { colorScheme: 'light', selector: { target: 'title' }, style: { text: { size: 18 } } },
        { colorScheme: 'dark', selector: { target: 'title' }, style: { text: { size: 62 } } },
        { selector: { target: 'page' }, style: { background: '#8876aa' } },
      ],
    };
    const night = await render(scoped, options);
    const day = await render({ ...scoped, colorScheme: 'light' }, options);
    assert.ok(night.width > day.width);
    assert.match(night.svg, /fill="#8876aa"/);
    const explicit = await render({ ...scoped, pageStyle: { background: '#b87333' } }, options);
    assert.match(explicit.svg, /fill="#b87333"/);
  });
}
