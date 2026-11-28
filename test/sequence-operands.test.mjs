import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, render, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-operands.json', import.meta.url)));
const msg = (from, to, kind = 'sync') => ({ type: 'message', from, to, kind });
const scenario = (...events) => ({ type: 'sequence', participants: [{ id: 'Client' }, { id: 'Session' }], events });
const alt = (operator, ...eventLists) => ({
  type: 'fragment', operator, operands: eventLists.map((events, index) => ({
    guard: ['cached', 'else'][index], events,
  })),
});

test('the builder carries distinct operands and qualified presentation spans', () => {
  const built = diagram('sequence').participant('Client').participant('Session').mainframe('Session checkout')
    .fragment('alt', [
      { guard: 'cached', build: operand => operand.message('Client', 'Session', 'resume') },
      { guard: 'else', build: operand => operand.reference(['Client', 'Session'], 'Cold start') },
    ], 'Choose a path').build();
  assert.deepEqual(built.mainframe, { label: 'Session checkout' });
  assert.deepEqual(built.events, [{
    type: 'fragment', operator: 'alt', label: 'Choose a path', operands: [
      { guard: 'cached', events: [{ ...msg('Client', 'Session'), label: 'resume' }] },
      { guard: 'else', events: [{ type: 'reference', over: ['Client', 'Session'], label: 'Cold start' }] },
    ],
  }]);
});

test('recursive validation keeps operand, reference and duplicate message paths', () => {
  const withDuplicates = scenario(
    { ...msg('Client', 'Session'), id: 'call' },
    alt('opt', [{ ...msg('Client', 'Unexpected'), id: 'call' }],
      [{ type: 'reference', over: ['Session', 'Session'], label: 'duplicated' }]),
  );
  const result = validateModel(withDuplicates);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['fragment-operands', 'events.1'],
    ['duplicate-id', 'events.1.operands.0.events.0.id'],
    ['unknown-participant', 'events.1.operands.0.events.0.to'],
    ['sequence-annotation-participants', 'events.1.operands.1.events.0.over'],
  ]);
});

test('the finite layout nests frame bands and keeps reference captions passive and escaped', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const [outer, inner] = layout.frames;
    const [reference] = layout.references;
    assert.ok(outer.y < inner.y && inner.y + inner.height < outer.y + outer.height);
    assert.ok(inner.x > outer.x);
    assert.equal(outer.guards.length, 2);
    assert.ok(outer.guards[1].start + 30 < inner.y && reference.y < outer.guards[1].end);
    assert.ok(reference.x > layout.lifelines[0].x);
    assert.ok(reference.x < layout.lifelines[1].x);
    assert.ok(reference.x + reference.width > layout.lifelines[2].x);
    assert.match(svg, /data-sequence-mainframe="true"/);
    assert.match(svg, /data-sequence-fragment="loop"/);
    assert.match(svg, /data-sequence-reference="true"/);
    assert.match(svg, /attempts &lt; 3/);
  }
});

test('alternative branches can each create the same previously unborn lifeline', async () => {
  const source = scenario(alt('alt', [msg('Client', 'Session', 'create'), { type: 'destroy', participant: 'Session' }],
    [msg('Client', 'Session', 'create')]));
  assert.equal(validateModel(source).ok, true);
  const { layout, svg } = await render(source);
  const line = layout.lifelines[1];
  assert.equal(line.headers.length, 2);
  assert.ok(line.segments[0].end < line.segments[1].start);
  assert.equal(layout.destructions.length, 1);
  assert.equal((svg.match(/data-participant="Session"/g) ?? []).length, 2);
  assert.match(svg, /data-sequence-destruction="Session"/);
});

test('display-order lifetime policy retains located advice while allowing its authored view', () => {
  const source = scenario({ type: 'destroy', participant: 'Session' }, msg('Client', 'Session'));
  assert.equal(validateModel(source).ok, false);
  const display = validateModel({ ...source, lifetimePolicy: 'display' });
  assert.equal(display.ok, true);
  assert.deepEqual(display.diagnostics.map(({ code, severity, path }) => [code, severity, path]), [
    ['sequence-lifetime-view', 'warning', 'lifetimePolicy'],
    ['destroyed-lifeline', 'warning', 'events.1.to'],
  ]);
});

test('a named mainframe can render a diagram with no Lifelines', async () => {
  const { layout, svg } = await render(diagram('sequence').mainframe('Unscheduled interaction'));
  assert.equal(layout.lifelines.length, 0);
  assert.match(svg, /Unscheduled interaction/);
  assert.match(svg, /data-sequence-mainframe="true"/);
});
