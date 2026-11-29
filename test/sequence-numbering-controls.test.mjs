import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, parseModel, render, rendererNames, renderPageFromResult, SequenceNumberingSchema, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-numbering-controls.json', import.meta.url), 'utf8'));
const start = options => ({ type: 'numbering', action: 'start', ...options });
const stop = { type: 'numbering', action: 'stop' };
const resume = options => ({ type: 'numbering', action: 'resume', ...options });
const message = (label = 'Confirm') => ({ type: 'message', from: 'Desk', to: 'Tray', label });
const input = (events, numbering = false) => ({
  version: 1, type: 'sequence', numbering, participants: [{ id: 'Desk' }, { id: 'Tray' }], events,
});
const messageRows = result => result.layout.rows.filter(row => row.event.type === 'message');
const numbers = result => messageRows(result).map(row => row.number);

for (const [control, expected] of [
  [start(), true], [start({ start: 0, increment: 0 }), true], [start({ start: Number.MAX_SAFE_INTEGER }), true],
  [start({ start: -1 }), false], [start({ increment: 1.5 }), false], [resume({ increment: -1 }), false],
]) {
  test(`the integer numbering schema checks ${JSON.stringify(control)}`, () => {
    assert.equal(SequenceNumberingSchema.safeParse(control).success, expected);
  });
}

test('the integer input rejects values beyond the exact JSON range', () => {
  const checked = SequenceNumberingSchema.safeParse(start({ start: Number.MAX_SAFE_INTEGER + 1 }));
  assert.equal(checked.success, false);
});

test('the builder and canonical numbering control sequence agree', () => {
  const built = diagram('sequence').participant('Desk', 'Receiving desk').participant('Tray', 'Review tray')
    .numbering({ start: 4, increment: 2 }).message('Desk', 'Tray', 'First')
    .stopNumbering().message('Desk', 'Tray', 'Pause')
    .resumeNumbering({ increment: 3 }).message('Desk', 'Tray', 'Next').build();
  const model = parseModel({
    ...input([start({ start: 4, increment: 2 }), message('First'), stop, message('Pause'), resume({ increment: 3 }), message('Next')]),
    participants: [{ id: 'Desk', label: 'Receiving desk' }, { id: 'Tray', label: 'Review tray' }],
  });
  assert.deepEqual(built, model);
});

test('a resume before the first numbering start is located on its control', () => {
  const checked = validateModel(input([resume(), message()]));
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.diagnostics.map(row => [row.code, row.path]), [['numbering-context', 'events.0']]);
});

test('an unstarted pause neither starts nor invalidates a plain Sequence', async () => {
  assert.deepEqual(numbers(await render(input([stop, message()]))), [undefined]);
});

test('the numbering boolean still numbers the existing diagram from one', async () => {
  const result = await render(input([message(), message()], true));
  assert.deepEqual(numbers(result), [1, 2]);
  assert.deepEqual(messageRows(result).map(row => row.lines), [['1. Confirm'], ['2. Confirm']]);
});

test('a restart replaces the current count and increment', async () => {
  const result = await render(input([start({ start: 5, increment: 3 }), message(), start({ start: 20 }), message(), message()]));
  assert.deepEqual(numbers(result), [5, 20, 21]);
});

test('an explicit zero increment leaves each numbered row at the same value', async () => {
  assert.deepEqual(numbers(await render(input([start({ start: 0, increment: 0 }), message(), message()]))), [0, 0]);
});

test('the numbering boolean can pause and then resume with a new step', async () => {
  const result = await render(input([message(), stop, message(), resume({ increment: 3 }), message(), message()], true));
  assert.deepEqual(numbers(result), [1, undefined, 2, 5]);
});

test('the measured number stays exact after its running sum leaves the safe integer range', async () => {
  const data = input([start({ start: Number.MAX_SAFE_INTEGER, increment: 2 }), message(), message()]);
  const result = await render(data);
  assert.deepEqual(numbers(result), [Number.MAX_SAFE_INTEGER, '9007199254740993']);
  assert.ok(result.svg.includes('9007199254740993. Confirm'));
});

test('an empty numbered message still renders its number', async () => {
  const result = await render(input([start(), message('')]));
  assert.deepEqual(numbers(result), [1]);
  assert.match(result.svg, /data-number="1"/);
  assert.ok(messageRows(result)[0].lines[0].startsWith('1.'));
});

for (const renderer of rendererNames) {
  test(`${renderer} does not allocate rows for starting, pausing or resuming`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.events.filter(row => row.type === 'numbering').map(row => row.action),
      ['start', 'stop', 'resume']);
    assert.equal(result.layout.rows.length, 4);
    assert.deepEqual(numbers(result), [10, undefined, 13, 18]);
    const xml = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const visible = Array.from(xml.getElementsByTagName('g')).filter(node => node.hasAttribute('data-message'));
    assert.deepEqual(visible.map(node => node.getAttribute('data-number')), ['10', null, '13', '18']);
  });

  test(`${renderer} numbers both operands in authored order and continues after them`, async () => {
    const result = await render(input([start({ start: 5, increment: 3 }), {
      type: 'fragment', operator: 'alt', operands: [
        { guard: 'ready', events: [message(), message()] },
        { guard: 'waiting', events: [message()] },
      ],
    }, message()]), { renderer });
    assert.deepEqual(numbers(result), [5, 8, 11, 14]);
  });

  test(`${renderer} carries the measured number across a logical page break`, async () => {
    const result = await render(input([start({ start: 5, increment: 3 }), message(),
      { type: 'page-break', title: 'Confirmation' }, message('Release complete')]), { renderer });
    const page = renderPageFromResult(result, 2);
    assert.deepEqual(numbers(result), [5, 8]);
    assert.match(page.svg, /data-number="8"/);
    assert.ok(page.svg.includes('8. Release complete'));
  });

  test(`${renderer} renders a different step after resuming without changing the pending number`, async () => {
    const result = await render(input([start({ start: 4, increment: 2 }), message(), stop, message(),
      resume({ increment: 5 }), message(), message()]), { renderer });
    assert.deepEqual(numbers(result), [4, undefined, 6, 11]);
  });
}
