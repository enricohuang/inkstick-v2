import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, MessageSchema, parseModel, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-self-loop-sides.json', import.meta.url), 'utf8'));
const label = 'Review the dispatch cards under the revised catalogue signoff';
const lifelines = ['Counter', 'Clerk', 'Register'];

function layoutInput(side, index = 0, extra = {}) {
  const id = lifelines[index];
  return {
    version: 1, type: 'sequence', seed: 14,
    participants: lifelines.map(id => ({ id })),
    events: [{ id: 'loop', type: 'message', from: id, to: id, label, ...(side && { selfLoopSide: side }), ...extra }],
  };
}

function route(svg, id = 'loop') {
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const group = Array.from(xml.getElementsByTagName('g')).find(node => node.getAttribute('data-message') === id);
  assert.ok(group, id);
  const path = group.getElementsByTagName('path')[0];
  const values = path.getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
  const x = values.filter((_, index) => index % 2 === 0);
  const tip = Number(group.getElementsByTagName('polygon')[0].getAttribute('points').split(',')[0]);
  return { min: Math.min(...x), max: Math.max(...x), start: x[0], finish: tip };
}

for (const side of ['left', 'right']) {
  test(`the canonical schema retains the ${side} loop choice`, () => {
    const model = parseModel(layoutInput(side));
    assert.equal(model.events[0].selfLoopSide, side);
    assert.deepEqual([model.events[0].from, model.events[0].to], ['Counter', 'Counter']);
  });
}

test('the schema rejects a side outside the two drawing choices', () => {
  assert.equal(MessageSchema.safeParse({ type: 'message', from: 'Counter', to: 'Counter', selfLoopSide: 'inside' }).success, false);
});

test('the builder and JSON retain the same canonical self loop', () => {
  const builder = diagram('sequence').participant('Counter', 'Intake counter')
    .message('Counter', 'Counter', 'Verify the case file', { selfLoopSide: 'left' }).build();
  const json = parseModel({
    version: 1, type: 'sequence', participants: [{ id: 'Counter', label: 'Intake counter' }],
    events: [{ type: 'message', from: 'Counter', to: 'Counter', label: 'Verify the case file', selfLoopSide: 'left' }],
  });
  assert.deepEqual(builder, json);
});

for (const renderer of rendererNames) {
  test(`${renderer} keeps the default right loop and explicit right rendering identical`, async () => {
    const options = { renderer, metadata: false };
    const [normal, explicit] = await Promise.all([render(layoutInput(), options), render(layoutInput('right'), options)]);
    assert.equal(explicit.svg, normal.svg);
    assert.ok(route(normal.svg).max - route(normal.svg).start > 75);
  });

  for (const index of [0, 1, 2]) {
    test(`${renderer} keeps a measured left loop inside the available side of axis ${index + 1}`, async () => {
      const result = await render(layoutInput('left', index), { renderer, metadata: false });
      const bounds = route(result.svg);
      const previous = result.layout.lifelines[index - 1];
      const minimum = previous ? previous.x + previous.width / 2 : 0;
      assert.ok(bounds.min > minimum, JSON.stringify({ bounds, minimum }));
      assert.ok(bounds.start - bounds.min > 75, JSON.stringify(bounds));
      assert.ok(Math.abs(bounds.finish - bounds.start) < 10, JSON.stringify(bounds));
    });
  }

  test(`${renderer} leaves a message between distinct participants unchanged`, async () => {
    const options = { renderer, metadata: false };
    const [normal, explicit] = await Promise.all([
      render(layoutInput(undefined, 0, { to: 'Register' }), options),
      render(layoutInput('left', 0, { to: 'Register' }), options),
    ]);
    assert.equal(explicit.svg, normal.svg);
  });

  test(`${renderer} keeps both self occurrences on the selected execution face`, async () => {
    const data = layoutInput('left');
    data.events.unshift({ type: 'activate', participant: 'Counter' });
    data.events.push({ type: 'deactivate', participant: 'Counter' });
    const result = await render(data, { renderer, metadata: false });
    const bounds = route(result.svg);
    const axis = result.layout.lifelines[0].x;
    assert.ok(bounds.start < axis, JSON.stringify({ axis, bounds }));
    assert.ok(bounds.finish < axis, JSON.stringify({ axis, bounds }));
  });

  test(`${renderer} keeps the selected side on a logical page after a page break`, async () => {
    const data = layoutInput('left', 1);
    data.events.unshift({ type: 'message', from: 'Counter', to: 'Clerk' }, { type: 'page-break', title: 'Dispatch review' });
    const result = await render(data, { renderer, metadata: false });
    assert.equal(result.pageExports.logicalCount, 2);
    const bounds = route(renderPageFromResult(result, 2).svg);
    assert.ok(bounds.start - bounds.min > 75);
  });

  test(`${renderer} renders the example and recovers left and right loop metadata`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.events.filter(event => event.from === event.to).map(event => event.selfLoopSide),
      ['left', 'right', 'left']);
    assert.ok(result.svg.includes('Verify the case file'));
  });
}
