import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, render, rendererNames, SequenceSchema } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/sequence-numbered-event-captions.json', import.meta.url), 'utf8'));
const count = '%autonumber%';
const message = (label = 'Check ' + count, numberInterpolation) => ({
  type: 'message', from: 'Desk', to: 'Tray', label, ...(numberInterpolation !== undefined && { numberInterpolation }),
});
const tick = start => ({ type: 'numbering', action: 'start', start });
const reference = (label = 'Receipt ' + count) => ({ type: 'reference', over: ['Desk','Tray'], label });
const fragment = (label, ...operands) => ({ type: 'fragment', operator: 'alt', label, operands });
const input = (events, numberingText = 'all-events') => ({
  version: 1, type: 'sequence', participants: [{ id: 'Desk' }, { id: 'Tray' }], numberingText, events,
});
const lines = rows => rows.join(' ').trim();
const references = result => (result.layout.references ?? []).map(row => lines(row.lines).replace(/%autonumber\s+%/g, '%autonumber%'));
const headers = result => result.layout.frames.map(row => [lines(row.labelLines), row.guards.map(guard => lines(guard.lines))]);

for (const [numberingText, expected] of [['all-events', true], ['messages-and-notes', true], ['all', false]]) {
  test(`the Sequence schema checks numberingText ${numberingText}`, () => {
    assert.equal(SequenceSchema.safeParse(input([message()], numberingText)).success, expected);
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} expands captions at the entry of each authored operand`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    assert.deepEqual(headers(result), [['Transfer for receipt 7', ['[Receipt 7 is ready]','[Receipt 8 needs checks]']]]);
    assert.deepEqual(references(result), ['See dispatch record 8']);
    const model = extractDiagramMetadata(result.svg).model;
    assert.equal(model.numberingText, 'all-events');
    assert.equal(model.events[2].operands[0].guard, 'Receipt %autonumber% is ready');
  });
  for (const numberingText of [undefined, 'messages-and-notes']) {
    test(`${renderer} retains literal headers with ${numberingText ?? 'default caption scope'}`, async () => {
      const { numberingText: _sourceOption, ...model } = fixture;
      const result = await render({ ...model, ...(numberingText && { numberingText }) }, { renderer });
      assert.deepEqual(headers(result), [['Transfer for receipt %autonumber%',
        ['[Receipt %autonumber% is ready]', '[Receipt %autonumber% needs checks]']]]);
      assert.deepEqual(references(result), ['See dispatch record %autonumber%']);
    });
  }
  test(`${renderer} observes the latest displayed number across a restart and nested operands`, async () => {
    const events = [tick(7), message(), tick(12),
      fragment('Retain '+count, { guard:'First '+count, events:[message(), reference()] },
        { guard:'Second '+count, events:[fragment('Nested '+count,{ events:[message()] }), reference()] })];
    const result = await render(input(events), {renderer});
    assert.deepEqual(headers(result), [['Retain 7',['[First 7]','[Second 12]']],['Nested 12',['']]]);
    assert.deepEqual(references(result), ['Receipt 12','Receipt 13']);
  });
  test(`${renderer} treats a reference before the first number as an empty substitution`, async () => {
    const result = await render(input([reference(), tick(7), message(), reference()]), {renderer});
    assert.deepEqual(references(result), ['Receipt', 'Receipt 7']);
  });
  test(`${renderer} honors literal message captions with the wider scope`, async () => {
    const result = await render(input([tick('5.7'), message('Retain '+count, false), reference()]), {renderer});
    assert.deepEqual(result.layout.rows.filter(row=>row.event.type==='message').map(row=>lines(row.lines)), ['5.7 Retain %autonumber%']);
    assert.deepEqual(references(result), ['Receipt 5.7']);
  });
}
test('builder options opt in without changing the authored reference', async () => {
  const model = diagram('sequence',{numberingText:'all-events'}).participant('Desk').participant('Tray')
    .numbering({start:15}).message('Desk','Tray','Open').reference(['Desk','Tray'],'Record '+count).build();
  const result = await render(model);
  assert.equal(model.events.at(-1).label,'Record %autonumber%');
  assert.deepEqual(references(result),['Record 15']);
});
test('document and participant captions remain ordinary metadata', async () => {
  const model = {...input([tick(4),message()]),title:'Ledger '+count,participants:[{id:'Desk',label:'Desk '+count},{id:'Tray'}]};
  const result = await render(model,{metadata:true});
  assert.equal(extractDiagramMetadata(result.svg).model.title,'Ledger %autonumber%');
  assert.equal(result.layout.lifelines[0].label.join(' '),'Desk %autonumber%');
});
