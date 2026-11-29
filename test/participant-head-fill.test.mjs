import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, parseText, participantKinds, render, rendererNames, validate } from '@inkstick/core';

const sample = {
  type: 'sequence',
  seed: 19,
  participants: participantKinds.map((kind, index) => ({
    id: 'Head' + index, kind, link: { href: 'https://example.org/' + kind },
    style: { background: '#ecb6ad', fill: 'dots' },
  })),
  events: [{ type: 'message', from: 'Head0', to: 'Head7', label: 'Release receipt' }],
};
const readSvg = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const geometry = image => [
  image.width, image.height, image.layout.lifelines.map(({ x, width, start, end }) => [x, width, start, end]),
];
const participantFills = (root, kind) => Array.from(root.getElementsByTagName('a'))
  .filter(anchor => anchor.getAttribute('href') === 'https://example.org/' + kind)
  .flatMap(anchor => Array.from(anchor.getElementsByTagName('*'))
    .filter(node => node.localName === 'path' || node.localName === 'rect')
    .map(node => node.getAttribute('fill')));

test('canonical builders and compact participant paint retain the selected fill', () => {
  const drawing = diagram('sequence').participant('Desk', 'Release desk', { style: { fill: 'cross-hatch' } }).build();
  assert.equal(drawing.participants[0].style.fill, 'cross-hatch');
  const source = 'participant Desk #Pink [\nEndorsement desk\n]\nactor Lead #lavender\nDesk -> Lead : Review';
  assert.deepEqual(parseText(source).participants.map(({ style }) => style), [
    { background: '#ffc0cb', fill: 'solid' }, { background: '#e6e6fa', fill: 'solid' },
  ]);
  assert.equal(validate({ ...drawing, participants: [{ id: 'Desk', style: { fill: 'colorful' } }] }).ok, false);
});

for (const renderer of rendererNames) {
  test(renderer + ' fills each actual silhouette while keeping the lifeline geometry stable', async () => {
    const clear = { ...sample, participants: sample.participants.map(item => ({
      ...item, style: { ...item.style, fill: 'none' },
    })) };
    const options = { renderer, metadata: true };
    const [patterned, hidden, repeat, alternate] = await Promise.all([
      render(sample, options), render(clear, options), render(sample, options), render({ ...sample, seed: 23 }, options),
    ]);
    assert.deepEqual(geometry(patterned), geometry(hidden));
    assert.equal(patterned.svg, repeat.svg);
    const root = readSvg(patterned.svg), unfilled = readSvg(hidden.svg);
    const patterns = node => Array.from(node.getElementsByTagName('pattern')).map(row => row.getAttribute('id'));
    assert.ok(patterns(root).length >= participantKinds.length * 2);
    assert.notDeepEqual(patterns(root), patterns(readSvg(alternate.svg)));
    assert.deepEqual(extractDiagramMetadata(patterned.svg).model, validate(sample).diagram);
    for (const kind of participantKinds) {
      const head = participantFills(root, kind), bare = participantFills(unfilled, kind);
      assert.ok(head.length >= 2 && bare.length >= 2, kind);
      assert.ok(head.filter(fill => /^url\(#/.test(fill)).length >= 2, kind);
      assert.ok(head.filter(fill => fill === '#ecb6ad').length >= 2, kind);
      assert.ok(bare.every(fill => fill !== '#ecb6ad' && !/^url\(#/.test(fill)), kind);
    }
  });
}
