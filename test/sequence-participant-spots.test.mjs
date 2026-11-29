import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, parseModel, render, rendererNames, renderPageFromResult, SpotSchema, validateModel,
} from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/sequence-participant-spots.json', import.meta.url), 'utf8'));
const register = input.participants[1];
const layoutLine = (image, id) => image.layout.lifelines.find(line => line.participant.id === id);

function participant(svg, id, attribute = 'data-participant') {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const group = Array.from(document.getElementsByTagName('g')).find(node => node.getAttribute(attribute) === id);
  assert.ok(group, `${attribute} ${id}`);
  return group;
}

function label(group, value) {
  return Array.from(group.getElementsByTagName('text')).find(node => node.textContent === value);
}

test('a spot accepts supported named and hexadecimal colors', () => {
  for (const color of ['salmon', '#ABC', '#add1b2']) {
    assert.deepEqual(SpotSchema.parse({ label: 'R', color }), { label: 'R', color });
  }
});

test('a supplementary Unicode code point is one spot label', () => {
  assert.equal(SpotSchema.parse({ label: '🚚', color: 'salmon' }).label, '🚚');
});

test('empty and multi-code-point spot labels have a schema diagnostic at the label', () => {
  for (const value of ['', 'RR', 'e\u0301']) {
    const result = validateModel({ ...input, participants: [{ ...input.participants[0],
      spot: { label: value, color: 'salmon' } }, register] });
    assert.ok(result.diagnostics.some(item => item.path === 'participants.0.spot.label' &&
      item.message === 'A spot contains one character.'));
  }
});

test('the spot requires a supported color and excludes unknown keys', () => {
  assert.equal(SpotSchema.safeParse({ label: 'R' }).success, false);
  assert.equal(SpotSchema.safeParse({ label: 'R', color: 'oatmilk' }).success, false);
  assert.equal(SpotSchema.safeParse({ label: 'R', color: 'green', kind: 'status' }).success, false);
});

test('the JavaScript builder and canonical input preserve the same spot', () => {
  const built = diagram('sequence').participant('Register', register.label, {
    spot: register.spot, stereotypes: register.stereotypes,
  }).build();
  assert.deepEqual(built.participants[0].spot, parseModel(input).participants[1].spot);
});

test('SVG recovery keeps a hidden spot and the visibility setting', async () => {
  const { svg } = await render({ ...input, view: { stereotypes: false } }, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.participants[1].spot, register.spot);
  assert.deepEqual(model.view, { stereotypes: false });
});

for (const renderer of rendererNames) {
  test(`${renderer} paints the colored spot beside the centered participant caption`, async () => {
    const result = await render(input, { renderer });
    const line = layoutLine(result, 'Register');
    const group = participant(result.svg, 'Register');
    const marker = label(group, 'R');
    assert.ok(marker);
    assert.equal(marker.getAttribute('font-size'), '14');
    assert.ok(Math.abs(Number(marker.getAttribute('x')) - (line.x - line.width / 2 + 22)) < 0.001);
    assert.ok(Math.abs(Number(label(group, register.label).getAttribute('x')) - (line.x + 15)) < 0.001);
    assert.ok(Array.from(group.getElementsByTagName('path')).some(path => path.getAttribute('fill') === register.spot.color));
  });

  test(`${renderer} reserves horizontal space with the measured caption and preserves the height`, async () => {
    const noSpots = { ...input, participants: input.participants.map(({ spot, ...other }) => other) };
    const plain = layoutLine(await render(noSpots, { renderer }), 'Register');
    const marked = layoutLine(await render(input, { renderer }), 'Register');
    assert.ok(marked.width > plain.width);
    assert.equal(marked.headerHeight, plain.headerHeight);
    const wrap = { ...input, participants: [input.participants[0], {
      ...register, label: 'A very long and measured dispatch title',
    }] };
    const wrapped = layoutLine(await render(wrap, { renderer }), 'Register');
    assert.equal(wrapped.label[0], 'A very long and');
  });

  test(`${renderer} keeps the spot vertically centered for top and bottom stereotypes`, async () => {
    const top = await render({ ...input, view: { stereotypePosition: 'top' } }, { renderer });
    const bottom = await render(input, { renderer });
    assert.equal(label(participant(top.svg, 'Register'), 'R').getAttribute('y'),
      label(participant(bottom.svg, 'Register'), 'R').getAttribute('y'));
  });

  test(`${renderer} paints a sole actor spot and repeats both spots on each selected page`, async () => {
    const result = await render(input, { renderer });
    for (const page of [1, 2]) {
      const { svg } = renderPageFromResult(result, page);
      for (const role of ['data-participant', 'data-footbox']) {
        assert.ok(label(participant(svg, 'Desk', role), 'D'));
        assert.ok(label(participant(svg, 'Register', role), 'R'));
      }
    }
  });

  test(`${renderer} hides both spot paint and reserved space with stereotype visibility`, async () => {
    const result = await render({ ...input, view: { stereotypes: false } }, { renderer });
    const plain = await render({ ...input, view: { stereotypes: false },
      participants: input.participants.map(({ spot, ...other }) => other) }, { renderer });
    assert.deepEqual(result.layout.lifelines.map(line => line.width), plain.layout.lifelines.map(line => line.width));
    assert.equal(label(participant(result.svg, 'Desk'), 'D'), undefined);
    assert.equal(label(participant(result.svg, 'Register', 'data-footbox'), 'R'), undefined);
  });

  test(`${renderer} keeps the circle and glyph inside the participant link`, async () => {
    const { svg } = await render(input, { renderer });
    const group = participant(svg, 'Register');
    const link = Array.from(group.getElementsByTagName('a')).find(node =>
      Array.from(node.getElementsByTagName('text')).some(text => text.textContent === 'R'));
    assert.ok(link);
    assert.equal(link.getAttribute('href'), register.link.href);
    const circle = Array.from(group.getElementsByTagName('path')).find(path => path.getAttribute('fill') === register.spot.color);
    assert.ok(circle);
    assert.equal(circle.parentNode.localName, 'a');
    assert.equal(circle.parentNode.getAttribute('href'), register.link.href);
  });
}
