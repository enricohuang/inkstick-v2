import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const example = JSON.parse(readFileSync(new URL('../examples/participant-head-background.json', import.meta.url)));
const readSvg = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const geometry = image => ({
  extent: [image.width, image.height],
  lifelines: image.layout.lifelines.map(({ x, width, start, end }) => [x, width, start, end]),
});

test('the Sequence builder preserves a canonical participant background', () => {
  const model = diagram('sequence').participant('Desk', 'Dispatch desk', { style: { background: 'lightblue' } }).build();
  assert.equal(model.participants[0].style.background, 'lightblue');
  assert.equal(validate({ ...example, participants: [{ id: 'Desk', style: { background: 'missing-paint' } }] }).ok, false);
});

for (const renderer of rendererNames) {
  test(`${renderer} repeats backgrounds on heads and footboxes with stable lifeline geometry`, async () => {
    const renderOptions = { renderer, metadata: true };
    const image = await render(example, renderOptions);
    const control = await render({
      ...example, participants: example.participants.map(({ style, ...participant }) => participant),
    }, renderOptions);
    assert.deepEqual(geometry(image), geometry(control));
    assert.deepEqual(extractDiagramMetadata(image.svg).model, validate(example).diagram);
    const elements = Array.from(readSvg(image.svg).getElementsByTagName('*'));
    for (const fill of ['#d6e8fa', '#edc3a680'])
      assert.ok(elements.filter(el => el.getAttribute('fill') === fill).length >= 2);
    for (const stop of ['#a6d5bd', '#4e826f'])
      assert.ok(elements.some(el => el.getAttribute('stop-color') === stop));
    assert.match(image.svg, /href="https:\/\/example\.org\/dispatch"/);
  });

  test(`${renderer} uses the sheet for actor link contrast and the painted panel inside a box`, async () => {
    const model = {
      type: 'sequence', textFormat: 'creole', pageStyle: { background: 'white' },
      linkOptions: { color: { kind: 'conditional-color', light: '#2a5482', dark: '#dfb56a' } },
      participants: [
        { id: 'Desk', label: '[[https://example.org/desk Desk]]', style: { background: 'black' } },
        { id: 'Gate', kind: 'actor', label: '[[https://example.org/gate Gate]]', style: { background: 'black' } },
      ],
      events: [{ type: 'message', from: 'Desk', to: 'Gate', label: 'review' }],
    };
    const { svg } = await render(model, { renderer });
    const anchors = Array.from(readSvg(svg).getElementsByTagName('a'));
    for (const [href, expected] of [['https://example.org/desk', '#dfb56a'], ['https://example.org/gate', '#2a5482']]) {
      const link = anchors.find(el => el.getAttribute('href') === href);
      assert.equal(link.getElementsByTagName('text').item(0).getAttribute('fill'), expected);
    }
  });
}
