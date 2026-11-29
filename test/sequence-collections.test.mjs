import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, parseModel, ParticipantSchema, render, rendererNames, renderPageFromResult,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-collections.json', import.meta.url), 'utf8'));
const collection = example.participants[1];
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const target = result => result.layout.lifelines.find(line => line.participant.id === 'Register');
const xpath = path => path.getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
function group(svg, role, id = 'Register') {
  const item = Array.from(xml(svg).getElementsByTagName('g')).find(group => group.getAttribute(role) === id);
  assert.ok(item, `${role} ${id}`);
  return item;
}
function near(actual, want) {
  assert.ok(Math.abs(actual - want) < 0.001, `${actual} != ${want}`);
}

test('the canonical participant schema supports a collection head', () => {
  assert.equal(ParticipantSchema.parse(collection).kind, 'collections');
});

test('a collection head retains its existing link, spot and stereotype', () => {
  const result = parseModel(example);
  const actual = result.participants[1];
  for (const field of ['link', 'spot', 'stereotypes']) assert.deepEqual(actual[field], collection[field]);
});

test('the Sequence builder treats a collection as one participant', () => {
  const result = diagram('sequence').participant('Desk')
    .participant('Register', collection.label, { kind: 'collections' })
    .message('Desk', 'Register', 'Check the stock cards').build();
  assert.equal(result.participants.length, 2);
  assert.equal(result.participants[1].kind, 'collections');
  assert.deepEqual([result.events[0].from, result.events[0].to], ['Desk', 'Register']);
});

test('collection metadata preserves both message directions on source recovery', async () => {
  const { svg } = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.equal(model.participants[1].kind, 'collections');
  assert.deepEqual(model.events.filter(event => event.type === 'message').map(event => [event.from, event.to]),
    [['Desk', 'Register'], ['Register', 'Desk']]);
});

test('collection canvas paint repeats deterministically with the same seed', async () => {
  const first = await render({ ...example, seed: 37 });
  const second = await render({ ...example, seed: 37 });
  assert.equal(first.svg, second.svg);
  const path = svg => group(svg, 'data-participant').getElementsByTagName('path')[1].getAttribute('d');
  assert.notEqual(path(first.svg), path((await render({ ...example, seed: 41 })).svg));
});

test('a hidden collection caption marker keeps its canonical color and identity', async () => {
  const { svg } = await render({ ...example, view: { stereotypes: false } }, { metadata: true });
  assert.deepEqual(extractDiagramMetadata(svg).model.participants[1].spot, collection.spot);
  const labels = Array.from(group(svg, 'data-participant').getElementsByTagName('text'), node => node.textContent);
  assert.deepEqual(labels, [collection.label]);
});

for (const renderer of rendererNames) {
  const [ink, fill] = renderer === 'inkstick' ? ['#327560', '#edf8ef'] : ['#2f9e44', '#b2f2bb'];

  test(`${renderer} offsets two cards by eight pixels around one header area`, async () => {
    const result = await render(example, { renderer });
    const axis = target(result);
    const boxes = Array.from(group(result.svg, 'data-participant').getElementsByTagName('path'))
      .filter(path => path.getAttribute('stroke') === ink).slice(0, 2);
    assert.equal(boxes.length, 2);
    const [rearX, rearY] = xpath(boxes[0]);
    const [frontX, frontY] = xpath(boxes[1]);
    near(rearX - frontX, 8);
    near(frontY - rearY, 8);
    assert.equal(axis.headerHeight, 82);
  });

  test(`${renderer} puts an opaque backing behind the front card`, async () => {
    const { svg } = await render(example, { renderer });
    const paths = Array.from(group(svg, 'data-participant').getElementsByTagName('path'));
    const front = paths.findLast(path => path.getAttribute('fill') === fill);
    assert.ok(front);
    assert.equal(front.getAttribute('stroke'), 'none');
    assert.equal(Array.from(paths).filter(path => path.getAttribute('fill') === fill).length, renderer === 'inkstick' ? 2 : 1);
  });

  test(`${renderer} centers the caption on the front card while preserving the time axis`, async () => {
    const plain = { ...example, participants: [example.participants[0], { id: 'Register', kind: 'collections', label: 'Cards' }] };
    const result = await render(plain, { renderer });
    const axis = target(result);
    const label = group(result.svg, 'data-participant').getElementsByTagName('text')[0];
    near(+label.getAttribute('x'), axis.x - 4);
    assert.equal(axis.width, 130);
    assert.equal(axis.headerHeight, 56);
    near(axis.start, axis.headerY + axis.headerHeight);
  });

  test(`${renderer} reserves frame offset outside the measured text width`, async () => {
    const label = 'Collected and verified warehouse inventory for the loading desk';
    const serial = { ...example, participants: [example.participants[0], { id: 'Register', kind: 'collections', label }] };
    const box = { ...serial, participants: [example.participants[0], { id: 'Register', label }] };
    const [cards, rectangle] = await Promise.all([serial, box].map(input => render(input, { renderer })));
    assert.deepEqual(target(cards).label, target(rectangle).label);
    near(target(cards).width - target(rectangle).width, 8);
    near(target(cards).headerHeight - target(rectangle).headerHeight, 8);
    const repeated = { ...serial, participants: [example.participants[0], { id: 'Register', kind: 'collections', label: 'x'.repeat(44) }] };
    const scoped = await render(repeated, { renderer });
    assert.equal(target(scoped).label[0].length, renderer === 'inkstick' ? 28 : 20);
  });

  test(`${renderer} attaches a creation arrow at the front card's vertical center`, async () => {
    const input = { ...example, events: [{ type: 'message', from: 'Desk', to: 'Register', kind: 'create', label: 'Make cards' }] };
    const result = await render(input, { renderer });
    const axis = target(result);
    const path = group(result.svg, 'data-message', '0').getElementsByTagName('path')[0];
    const [x, y] = xpath(path).slice(-2);
    near(x, axis.x - axis.width / 2);
    near(y, axis.headerY + (axis.headerHeight + 8) / 2);
  });

  test(`${renderer} repeats card outlines and linked spot in the selected page footbox`, async () => {
    const result = await render(example, { renderer });
    const { svg } = renderPageFromResult(result, 2);
    const foot = group(svg, 'data-footbox');
    const paths = Array.from(foot.getElementsByTagName('path'));
    assert.equal(paths.filter(path => path.getAttribute('stroke') === ink).length, 3);
    const marker = Array.from(foot.getElementsByTagName('text')).find(text => text.textContent === 'R');
    assert.equal(marker.parentNode.getAttribute('href'), collection.link.href);
    assert.ok(svg.includes('Dispatch details verified'));
    assert.ok(!svg.includes('Check the stock cards'));
  });
}
