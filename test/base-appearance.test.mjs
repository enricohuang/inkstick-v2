import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseModel, parseText, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/base-appearance.json', import.meta.url), 'utf8'));

const backgrounds = { paper: '#fcfaf5', pastel: '#ffffff', blueprint: '#122d48', chalk: '#22352e', clean: '#ffffff' };
const inkOnDark = { blueprint: '#eff7ff', chalk: '#f4f4e9' };
const paths = layout => layout.edges.map(({ points }) => points);

test('all installed base themes validate, with paper as the default', () => {
  const { theme, ...withoutTheme } = example;
  assert.equal(parseModel(withoutTheme).theme, 'paper');
  for (const name of Object.keys(backgrounds)) assert.equal(parseModel({ ...example, theme: name }).theme, name);
  assert.equal(validateModel({ ...example, theme: 'absent' }).ok, false);
});

for (const renderer of rendererNames) {
  const options = { renderer, metadata: false };
  test(`${renderer} applies themes to the measured graph without moving its routes`, async () => {
    const ordinary = await render({ ...example, theme: 'paper' }, options);
    for (const [theme, background] of Object.entries(backgrounds)) {
      const { svg, layout } = await render({ ...example, theme }, options);
      assert.match(svg, new RegExp(`<rect[^>]+width="100%"[^>]+fill="${background}"`));
      assert.deepEqual(paths(layout), paths(ordinary.layout));
      const ink = inkOnDark[theme] ?? (renderer === 'inkstick' ? '#263449' : '#1e1e1e');
      assert.match(svg, new RegExp(`<text[^>]+fill="${ink}"`));
    }
  });

  test(`${renderer} keeps explicit page and classifier paint on a dark theme`, async () => {
    const styled = {
      ...example,
      pageStyle: { background: '#aaccee' },
      nodes: [{ ...example.nodes[0], style: { color: '#3b3434', fill: 'solid', background: '#efe4dd', text: { color: '#482918' } } }],
      edges: [],
    };
    const { svg } = await render(styled, options);
    assert.match(svg, /<rect[^>]+width="100%"[^>]+fill="#aaccee"/);
    assert.match(svg, /fill="#efe4dd"/);
    assert.match(svg, /fill="#482918"/);
    assert.match(svg, /stroke="#b1aeae"/);
  });

  test(`${renderer} applies Chalk's muted ink to Sequence lifelines`, async () => {
    const interaction = parseText('Loader -> Desk: Request manifest\n... Waiting for inspection ...\nDesk --> Loader: Ready');
    const { svg, layout } = await render({ ...interaction, theme: 'chalk' }, options);
    assert.match(svg, /stroke="#afc2b6"/);
    assert.match(svg, /fill="#f4f4e9"/);
    assert.equal(layout.lifelines.length, 2);
  });
}
