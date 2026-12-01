import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, FrameStyleSchema, MessageLabelAlignmentSchema, render, renderPageFromResult,
  rendererNames, SequenceHeaderStyleSchema, StyleRuleSchema, StyleSchema, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-caption-alignment.json', import.meta.url), 'utf8'));
const measured = (result, id) => {
  const xml = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
  const group = Array.from(xml.getElementsByTagName('g')).find(group => group.getAttribute('data-message') === id);
  const text = Array.from(group.getElementsByTagName('text')).filter(node => node.getAttribute('aria-hidden') !== 'true');
  return { group, text };
};

for (const renderer of rendererNames) {
  test(`${renderer} places semantic source captions at opposite physical sides`, async () => {
    const whole = await render(example, { renderer, metadata: false });
    const [request, reply] = whole.layout.rows;
    const [desk] = whole.layout.lifelines;
    const source = measured(whole, 'request').text[0];
    const reverse = measured(whole, 'reply').text[0];
    assert.equal(Number(source.getAttribute('x')), desk.x + 8);
    assert.ok(Number(reverse.getAttribute('x')) > desk.x + 8);
    assert.equal(source.getAttribute('text-anchor'), 'start');
    assert.equal(reverse.getAttribute('text-anchor'), 'start');
    assert.deepEqual([request.event.from, request.event.to, reply.event.from, reply.event.to], ['Desk', 'Tray', 'Tray', 'Desk']);
  });

  test(`${renderer} right-aligns rows inside the selected left block across pages`, async () => {
    const options = { renderer, metadata: false };
    const whole = await render(example, options);
    const selected = renderPageFromResult(whole, 2);
    const { group, text: [first, second] } = measured(selected, 'ledger');
    assert.equal(first.getAttribute('text-anchor'), 'end');
    assert.equal(second.getAttribute('text-anchor'), 'end');
    assert.equal(first.getAttribute('x'), second.getAttribute('x'));
    const atSource = { ...example, events: example.events.map(event =>
      event.id === 'ledger' ? { ...event, labelAlignment: 'source' } : event) };
    const opposite = measured(await render(atSource, options), 'ledger').text[0];
    assert.ok(Number(first.getAttribute('x')) < Number(opposite.getAttribute('x')));
    assert.equal(group.getElementsByTagName('text').length, measured(whole, 'ledger').group.getElementsByTagName('text').length);
  });

  test(`${renderer} selects the side of a self-loop's outgoing leg`, async () => {
    const model = diagram('sequence').participant('Desk')
      .message('Desk', 'Desk', 'File the copy', { id: 'loop', selfLoopSide: 'left', labelAlignment: 'source' }).build();
    const options = { renderer, metadata: false };
    const source = await render(model, options);
    const target = await render({ ...model, events: [{ ...model.events[0], labelAlignment: 'target' }] }, options);
    assert.ok(Number(measured(source, 'loop').text[0].getAttribute('x')) > Number(measured(target, 'loop').text[0].getAttribute('x')));
    assert.equal(source.layout.lifelines[0].x, target.layout.lifelines[0].x);
  });
}

test('the SDK accepts semantic caption placements and retains them in drawing XMI', () => {
  assert.equal(MessageLabelAlignmentSchema.parse('target'), 'target');
  const result = exportXmi(example);
  assert.equal(result.messageCount, 3);
  assert.deepEqual(result.model.events.filter(event => event.type === 'message').map(event => event.labelAlignment), ['source', 'source', 'target']);
  const checked = validateModel({ ...example, events: [{ ...example.events[0], labelAlignment: 'start' }] });
  assert.equal(checked.ok, false);
  assert.equal(checked.diagnostics[0].path, 'events.0.labelAlignment');
});

test('shared Style preserves contextual alignment and the rule restricts its role', () => {
  const style = { messageLabelAlignment: 'target', text: { alignment: 'left' } };
  assert.deepEqual(StyleSchema.parse(style), style);
  assert.deepEqual(SequenceHeaderStyleSchema.parse(style), style);
  assert.equal(FrameStyleSchema.safeParse({ messageLabelAlignment: 'source' }).success, false);
  for (const target of ['message', 'element']) {
    assert.deepEqual(StyleRuleSchema.parse({ selector: { target }, style }).style, style);
  }
  for (const target of ['caption', 'note', 'duration', 'edge', 'frame', 'association-attachment']) {
    assert.equal(StyleRuleSchema.safeParse({ selector: { target }, style }).success, false, target);
  }
});
