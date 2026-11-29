import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/participant-stereotype-typography.json', import.meta.url), 'utf8'));
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const textRows = (root, label) => Array.from(root.getElementsByTagName('text')).filter(node => node.textContent === label);

test('an unknown stereotype face points to the stereotype font slot', () => {
  const example = { ...sample, participants: sample.participants.map(participant =>
    ({ ...participant, stereotypeTextStyle: { font: 'Missing Certification Typeface' } })) };
  const verdict = validate(example);
  assert.equal(verdict.ok, false);
  assert.ok(verdict.diagnostics.some(row => row.code === 'font-unregistered' && row.path === 'participants.0.stereotypeTextStyle.font'));
});

for (const renderer of rendererNames) {
  test(renderer + ' composes stereotype typography and leaves header underlines on the caption', async () => {
    const result = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(result.svg).model, validate(sample).diagram);
    const root = xml(result.svg);
    const decorated = Array.from(root.getElementsByTagName('g'))
      .filter(row => row.getAttribute('data-participant-underline') === 'true');
    assert.deepEqual(decorated.map(row => Array.from(row.getElementsByTagName('text')).map(text => text.textContent)),
      [['Manifest desk'], ['Manifest desk']]);
    const label = textRows(root, '«certified»');
    assert.equal(label.length, 2);
    assert.ok(label.every(row => row.getAttribute('font-family') === 'Inkstick Mono' &&
      row.getAttribute('font-size') === '19' && row.getAttribute('fill') === '#8e3a60' &&
      !(row.getAttribute('transform') ?? '').includes('skewX')));
    const inherited = textRows(root, '«gate»');
    assert.equal(inherited.length, 2);
    assert.ok(inherited.every(row => row.getAttribute('font-size') === '22' && row.getAttribute('fill') === '#275746'));
    assert.ok(inherited.every(row => (row.getAttribute('transform') ?? '').includes('skewX')));
    const hidden = await render({ ...sample, view: { ...sample.view, stereotypes: false } }, { renderer });
    assert.equal(textRows(xml(hidden.svg), '«certified»').length, 0);
    assert.ok(hidden.layout.lifelines[0].headerHeight < result.layout.lifelines[0].headerHeight);
  });
}
