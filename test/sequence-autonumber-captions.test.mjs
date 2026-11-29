import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, diagram, extractDiagramMetadata, parseRichText, render, rendererNames, richPlainText, validate } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/sequence-autonumber-captions.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray : Check %autonumber%';
const reply = 'Tray --> Desk : Receipt %autonumber%';
const inline = (label, statement = 'autonumber') => [statement, 'Desk -> Tray : ' + label].join('\n');
const rows = result => result.layout.rows.filter(row => ['message','note'].includes(row.event.type));
const visible = result => rows(result).map(row => row.lines.map(richPlainText).join(' ').replace(/\s+/g, ' ').trim());

for (const [numbering, caption, text] of [
  ['autonumber 7 3', 'Check %autonumber%', '7. Check 7'],
  ['autonumber 0 0', 'Check %autonumber%', '0. Check 0'],
  ['autonumber 3', 'No substitution requested', '3. No substitution requested'],
  ['autonumber 9007199254740993', 'Value: %autonumber%', '9007199254740993. Value: 9007199254740993'],
  ['autonumber 3.9', 'Current %autonumber%', '3.9 Current 3.9'],
  ['autonumber 4', 'Current %Autonumber% and expected %autonumber%', '4. Current %Autonumber% and expected 4'],
  ['autonumber 9', 'File %autonumber% and duplicate %autonumber%', '9. File 9 and duplicate 9'],
  ["autonumber 7 \"'$&'000\"", 'Check %autonumber%', '$&007 Check $&007'],
  ["autonumber 7 \"'%autonumber%'000\"", 'Ticket %autonumber%', '%autonumber%007 Ticket %autonumber%007'],
]) {
  test(`${numbering} expands ${caption}`, async () => {
    const result = await render(inline(caption, numbering));
    assert.deepEqual(visible(result), [text]);
    assert.equal(rows(result)[0].event.label, caption);
  });
}

test('the initial message and note see the empty counter', async () => {
  const result = await render(['note over Desk : Previous %autonumber%', send, 'autonumber 8', reply].join('\n'));
  assert.deepEqual(visible(result), ['Previous', 'Check', '8. Receipt 8']);
});

test('pausing and restarting keep the last display until another message is numbered', async () => {
  const source = ['autonumber 7', send, 'autonumber stop', reply, 'autonumber 20',
    'note over Desk : Last %autonumber%', send].join('\n');
  assert.deepEqual(visible(await render(source)), ['7. Check 7','Receipt 7','Last 7','20. Check 20']);
});

test('a generated return keeps its caption literal and still advances the counter', async () => {
  const source = ['autonumber 12','Desk -> Tray++ : Check %autonumber%','return Receipt %autonumber%',send].join('\n');
  const result = await render(source, { metadata: true });
  assert.deepEqual(visible(result), ['12. Check 12','13. Receipt %autonumber%','14. Check 14']);
  const model = extractDiagramMetadata(result.svg).model;
  const returned = model.events.find(event => event.kind === 'reply');
  assert.equal(returned.numberInterpolation, false);
});

test('JSON and the builder can explicitly leave a placeholder literal', async () => {
  const result = await render(diagram('sequence').participant('Desk').participant('Tray').numbering({ start: 15 })
    .message('Desk','Tray','Literal %autonumber%', { numberInterpolation: false })
    .message('Tray','Desk','Expanded %autonumber%').build());
  assert.deepEqual(visible(result), ['15. Literal %autonumber%','16. Expanded 16']);
});

test('numbering controls remain invisible to aligned note placement', async () => {
  const source = ['autonumber 6',send,'note left of Desk : Left %autonumber%','autonumber stop',
    '/ note right of Tray : Right %autonumber%',reply].join('\n');
  assert.equal(validate(source).ok,true);
  const result = await render(source);
  const notes = rows(result).filter(row => row.event.type==='note');
  assert.equal(notes[0].y, notes[1].y);
  assert.deepEqual(visible(result), ['6. Check 6','Left 6','Right 6','Receipt 6']);
});

test('the counter continues between logical pages', async () => {
  const source=['autonumber 10',send,'newpage Closing receipt','note over Tray : Previous %autonumber%',reply].join('\n');
  const result=await render(source);
  assert.equal(result.pageExports.logicalCount,2);
  assert.deepEqual(visible(result), ['10. Check 10','Previous 10','11. Receipt 11']);
});

test('the last count is visible in the next authored operand', async () => {
  const source=['autonumber 10','alt Available',send,'else Delayed','note over Tray : Previous %autonumber%',reply,'end'].join('\n');
  assert.deepEqual(visible(await render(source)), ['10. Check 10','Previous 10','11. Receipt 11']);
});

test('titles, references and operand guards retain the literal spelling', async () => {
  const source=['title Receipt %autonumber%', 'autonumber', send, 'alt Wait %autonumber%',
    'ref over Tray : Refer %autonumber%', reply, 'end'].join('\n');
  const result=await render(source,{metadata:true});
  const model=extractDiagramMetadata(result.svg).model;
  assert.equal(model.title,'Receipt %autonumber%');
  assert.equal(result.layout.references[0].lines.join(' '), 'Refer %autonumber%');
  assert.equal(result.layout.frames[0].guards[0].lines.join(' '), '[Wait %autonumber%]');
});

for (const [format, secondBold] of [['<b>000</b>',false],['<B>000</B>',true],['**000**',true]]) {
  test(`${format} applies only its documented bold replacement semantics`, async () => {
    const result=await render(inline('Check %autonumber%', 'autonumber 7 '+JSON.stringify(format)));
    const rich=parseRichText(rows(result)[0].lines[0]).runs;
    assert.equal(rich[0].style.bold,true);
    assert.equal(Boolean(rich.at(-1).style.bold),secondBold);
    assert.equal(rich.map(row=>row.text).join(''),'007 Check 007');
  });
}

test('large substitutions reserve space for a side note without changing its canonical text', async () => {
  const source=['autonumber 7 "Receipt 00000000000000000000000000"',send,'note left of Desk : Current %autonumber%'].join('\n');
  const result=await render(source);
  const [note]=rows(result).filter(row=>row.event.type==='note');
  assert.equal(note.event.label,'Current %autonumber%');
  assert.ok(note.lines.join(' ').includes('0000000007'));
  assert.ok(note.bounds.x >= 0 && note.bounds.x + note.bounds.width <= result.layout.width);
});

for (const renderer of rendererNames) {
  test(`${renderer} reuses the formatted counter in the runnable note and message example`, async () => {
    const result=await render(fixture,{renderer});
    assert.deepEqual(visible(result), [
      '[012] File the dispatch as [012]', 'Signed dispatch receipt [012]',
      'Verify the previously filed receipt [012]', '[013] Close the record at [013]',
    ]);
    assert.ok(compileText(fixture).input.events.some(event=>event.type==='note'&&event.label.includes('%autonumber%')));
  });
}
