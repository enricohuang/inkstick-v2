import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, render, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-receive-rows.json', import.meta.url)));
const message = (from, to, options = {}) => ({ type: 'message', from, to, ...options });
const point = name => ({ type: 'space', height: 0, point: name });
const control = (type, participant, execution) => ({ type, participant, execution });
const scenario = (...events) => ({ type: 'sequence', participants: [{ id: 'A' }, { id: 'B' }], events });
const at = (layout, name) => layout.rows.find(row => row.event.point === name).y;
const row = (layout, name) => layout.rows.find(row => row.event.type === 'message' && row.event.id === name);

test('separate receive rows retain the ordering of intervening sent messages', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    assert.equal(row(layout, 'check').receiveY, at(layout, 'codeArrives'));
    assert.equal(row(layout, 'accepted').receiveY, at(layout, 'replyArrives'));
    assert.ok(row(layout, 'check').y < row(layout, 'audit').y &&
      row(layout, 'audit').y < row(layout, 'check').receiveY);
    const messageGroup = svg.match(/data-receive-at="codeArrives"[^]*?<\/g>/)[0];
    const shaft = messageGroup.match(/<path d="([^"]+)"/)[1];
    const coordinates = [...shaft.matchAll(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)].map(match => Number(match[0]));
    const vertical = coordinates.filter((_, index) => index % 2 === 1);
    assert.ok(Math.abs(Math.max(...vertical) - at(layout, 'codeArrives')) < 5);
    assert.match(svg, /data-execution-key="verification"/);
  }
});

test('overlapping executions finish by their keys on the selected measured point', async () => {
  const { layout } = await render(fixture);
  const [outer, inner] = layout.executions;
  assert.deepEqual([outer.execution, outer.start, outer.end, outer.depth],
    ['controlWindow', at(layout, 'controlStart'), at(layout, 'controlFinish'), 0]);
  assert.deepEqual([inner.execution, inner.start, inner.end, inner.depth],
    ['verification', at(layout, 'codeArrives'), at(layout, 'replyArrives'), 1]);
  assert.ok(outer.start < inner.start && inner.start < outer.end && outer.end < inner.end);
});

test('creation, destruction and self-message geometry bind to the actual named receive rows', async () => {
  const { layout, svg } = await render(scenario(
    message('A', 'B', { id: 'birth', kind: 'create', receiveAt: 'born' }),
    message('A', 'A', { id: 'self', receiveAt: 'finishSelf' }),
    point('born'), point('finishSelf'),
    message('A', 'B', { id: 'remove', kind: 'destroy', receiveAt: 'gone' }), point('gone'),
  ));
  const child = layout.lifelines[1];
  assert.equal(child.headerY + child.headerHeight / 2, at(layout, 'born'));
  assert.equal(child.end, at(layout, 'gone'));
  assert.equal(row(layout, 'self').receiveY, at(layout, 'finishSelf'));
  assert.ok(row(layout, 'self').receiveY > row(layout, 'self').y + 28);
  assert.match(svg, /data-receive-at="gone" data-lifecycle="destroy"/);
});

test('named receive rows refuse duplicate, earlier, missing and cross-operand points', () => {
  const nested = { type: 'fragment', operator: 'opt', operands: [{ events: [point('elsewhere')] }] };
  const bad = scenario(point('early'), message('A', 'B', { receiveAt: 'early' }), point('early'),
    message('A', 'B', { receiveAt: 'missing' }), message('A', 'B', { receiveAt: 'elsewhere' }), nested);
  assert.deepEqual(validateModel(bad).diagnostics.map(({ code, path }) => [code, path]), [
    ['sequence-point-duplicate', 'events.2.point'],
    ['sequence-receive-point-order', 'events.1.receiveAt'],
    ['sequence-receive-point-missing', 'events.3.receiveAt'],
    ['sequence-receive-point-scope', 'events.4.receiveAt'],
  ]);
  assert.equal(validateModel(scenario(message('A', 'B', { receiveAt: 'later', slant: 0 }), point('later')))
    .diagnostics[0].code, 'sequence-receive-point-options');
});

test('execution keys refuse a conflicting participant or an unpaired interval', () => {
  const wrong = validateModel(scenario(control('activate', 'A', 'same'), control('deactivate', 'B', 'same')));
  assert.equal(wrong.ok, false);
  assert.equal(wrong.diagnostics.find(item => item.code === 'sequence-execution-key').path, 'events.1.execution');
  assert.equal(validateModel(scenario(control('activate', 'A', 'alone'))).diagnostics[0].code, 'sequence-execution-key');
});

test('an unkeyed open execution stays visible with a located warning', async () => {
  const source = scenario(point('start'), { type: 'activate', participant: 'A' }, message('A', 'B'));
  const result = validateModel(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(({ code, severity }) => [code, severity]), [['open-activation', 'warning']]);
  const { layout } = await render(source);
  assert.equal(layout.executions[0].end, layout.lifelines[0].end);
});

test('the SDK point builder yields byte-identical SVG for canonical JSON', async () => {
  const builder = diagram('sequence').participant('A').participant('B').space(0, { point: 'started' })
    .activate('A', undefined, 'scope').message('A', 'B', 'track', { receiveAt: 'received' })
    .space(0, { point: 'received' }).deactivate('A', 'scope');
  assert.equal((await render(builder)).svg, (await render(JSON.parse(JSON.stringify(builder)))).svg);
});
