import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, render, rendererNames, renderPageFromResult, SequenceViewSchema, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-hidden-unlinked.json', import.meta.url), 'utf8'));
const { events, ...base } = example;
const [request, across] = events;
const roster = ['Desk', 'Archive', 'Register'];
const printOrder = image => image.layout.lifelines.map(line => line.participant.id);
const issuePaths = input => validateModel(input).diagnostics.map(issue => [issue.code, issue.path]);
const renderEvents = events => render({ ...base, events });

test('the Sequence view schema accepts unlinked display settings', () => {
  assert.deepEqual(SequenceViewSchema.parse({ unlinked: 'show' }), { unlinked: 'show' });
  assert.deepEqual(SequenceViewSchema.parse({ unlinked: 'hide', footbox: false }), { unlinked: 'hide', footbox: false });
  assert.equal(SequenceViewSchema.safeParse({ unlinked: true }).success, false);
});

test('the builder accepts an unlinked selector and retains its participant roster', () => {
  const model = diagram('sequence', { view: { unlinked: 'hide' } }).participant('Desk').participant('Archive').participant('Register')
    .message('Desk', 'Register', 'Keep the record').build();
  assert.deepEqual(model.participants.map(participant => participant.id), roster);
  assert.deepEqual(model.view, { unlinked: 'hide' });
});

test('an authored roster emptied by the selector has a view diagnostic', () => {
  assert.deepEqual(issuePaths({ ...base, events: [] }), [['sequence-empty-view', 'view.unlinked']]);
});

test('empty and mainframe-only drawings can carry the selector', () => {
  const source = { ...base, participants: [], events: [] };
  assert.ok(validateModel({ ...source, emptyView: true }).ok);
  assert.ok(validateModel({ ...source, mainframe: { label: 'Dispatch' } }).ok);
});

test('unknown identifiers still produce their ordinary participant diagnostics', () => {
  const input = { ...base, events: [{ ...request, from: 'Missing', to: 'Other' }] };
  assert.deepEqual(issuePaths(input), [
    ['sequence-empty-view', 'view.unlinked'], ['unknown-participant', 'events.0.from'], ['unknown-participant', 'events.0.to'],
  ]);
});

test('explicit note targets and reference targets both keep their participants visible', async () => {
  const image = await renderEvents([
    { type: 'note', over: ['Desk'], label: 'Review' }, { type: 'reference', over: ['Register'], label: 'Archive' },
  ]);
  assert.deepEqual(printOrder(image), ['Desk', 'Register']);
});

test('a found message keeps only its actual participant', async () => {
  const image = await renderEvents([{ ...request, from: { kind: 'boundary', side: 'left' } }]);
  assert.deepEqual(printOrder(image), ['Register']);
});

test('execution and destruction statements keep their named participants', async () => {
  const image = await renderEvents([{ type: 'activate', participant: 'Desk' }, { type: 'deactivate', participant: 'Desk' },
    { type: 'destroy', participant: 'Archive' }]);
  assert.deepEqual(printOrder(image), ['Desk', 'Archive']);
});

test('references and messages nested in different operands keep their participant axes', async () => {
  const image = await renderEvents([{ type: 'fragment', operator: 'alt', operands: [
    { guard: 'Verified', events: [request] }, { guard: 'Exception', events: [{ type: 'reference', over: ['Archive'], label: 'Review' }] },
  ] }]);
  assert.deepEqual(printOrder(image), roster);
});

test('an across note alone leaves an unlinked roster empty', () => {
  assert.deepEqual(issuePaths({ ...base, events: [across] }), [['sequence-empty-view', 'view.unlinked']]);
});

test('canonical across coverage requires the complete authored roster', () => {
  const reduced = { ...across, over: ['Desk', 'Register'] };
  assert.deepEqual(issuePaths({ ...base, events: [request, reduced] }), [['sequence-annotation-participants', 'events.1.over']]);
});

test('recoverable drawing metadata retains hidden participants and the authored across note', async () => {
  const image = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(image.svg);
  assert.deepEqual(model.participants.map(participant => participant.id), roster);
  assert.deepEqual(model.events[1].over, roster);
});

for (const renderer of rendererNames) {
  test(`${renderer} measures the visible projection in original participant order`, async () => {
    const view = await render(example, { renderer });
    const shown = await render({ ...example, view: { unlinked: 'show' } }, { renderer });
    assert.deepEqual(printOrder(view), ['Desk', 'Register']);
    assert.deepEqual(printOrder(shown), roster);
    assert.ok(view.layout.width < shown.layout.width);
    assert.deepEqual(view.layout.rows.find(row => row.event.type === 'note').event.over, ['Desk', 'Register']);
  });

  test(`${renderer} excludes an unlinked participant's header and footbox on every logical page`, async () => {
    const view = await render(example, { renderer });
    for (const page of [1, 2]) {
      const part = renderPageFromResult(view, page);
      assert.deepEqual(printOrder(part), ['Desk', 'Register']);
      assert.match(part.svg, /data-footbox="Register"/);
      assert.doesNotMatch(part.svg, /data-(?:footbox|participant)="Archive"/);
    }
  });

  test(`${renderer} can combine hidden unlinked participants and hidden footboxes`, async () => {
    const view = await render({ ...example, view: { unlinked: 'hide', footbox: false } }, { renderer });
    assert.deepEqual(printOrder(view), ['Desk', 'Register']);
    assert.doesNotMatch(view.svg, /data-footbox=/);
  });
}
