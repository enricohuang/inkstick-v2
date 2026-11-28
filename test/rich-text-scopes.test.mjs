import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, render, renderText, renderTextPage, terminalWidth, textExportFormats, validate } from '@inkstick/core';

const svg = value => new DOMParser().parseFromString(value, 'image/svg+xml');
const texts = value => [...Array.from(svg(value).getElementsByTagName('text'))].map(node => node.textContent);
const byRole = (result, role) => result.document.blocks.find(block => block.role === role);

test('an explicit Creole header does not interpret plain graph captions', async () => {
  const model = diagram('class', { header: { textFormat: 'creole', text: '<b>Manifest list</b>', alignment: 'left' } })
    .class('Parcel', '**Parcel**');
  const result = await render(model);
  assert.ok(texts(result.svg).includes('Manifest list'));
  assert.ok(texts(result.svg).includes('**Parcel**'));
  const marked = Array.from(svg(result.svg).getElementsByTagName('text')).find(node => node.textContent === 'Manifest list');
  assert.equal(marked.getAttribute('data-rich-run'), 'true');
  assert.ok(Number(marked.getAttribute('stroke-width')) > 0);
  assert.equal(byRole(result, 'header').alignment, 'left');
  assert.equal(byRole(result, 'header').textFormat, 'creole');
});

test('a plain margin override does not open embedded links in a Creole document', async () => {
  const raw = '[[javascript:blocked Copy]]';
  const model = diagram('class', { textFormat: 'creole', footer: { textFormat: 'plain', text: raw } })
    .class('Parcel', '**Parcel**');
  const result = await render(model);
  const captions = texts(result.svg).join(' ');
  assert.match(captions, /Parcel/);
  assert.ok(captions.includes(raw), captions);
  assert.doesNotMatch(result.svg, /<a href=/);
});

test('tall margin spans reserve their measured row heights before the diagram body', async () => {
  const root = { type:'class', textFormat:'creole', nodes:[{ id:'Parcel', kind:'class' }] };
  const plain = await render({ ...root, header: { text: 'Manifest' } });
  const rich = await render({ ...root, header: { text: '<size:44>Manifest</size>' } });
  assert.ok(rich.document.body.y > plain.document.body.y);
  const header = byRole(rich, 'header');
  assert.equal(header.height, header.rowHeights.reduce((height, row) => height + row, 16));
  assert.equal(rich.document.body.y, header.height);
  assert.match(rich.svg, /font-size="44"/);
});

test('terminal view projects relevant captions from Creole and interprets formatting in projected links', async () => {
  const source = [
    'participant "**貨物**" as Cargo', 'participant Desk',
    'Cargo -> Desk: <color:red>Scan</color> <U+221E> at bay',
    'Desk --> Cargo: [[https://example.org/trace **Read** ticket]]',
  ].join('\n');
  for (const format of textExportFormats) {
    const result = await renderText(source, { format });
    assert.ok(result.text.includes('貨物'));
    assert.ok(result.text.includes('Scan ∞ at bay'));
    assert.ok(result.text.includes('Read ticket'));
    assert.doesNotMatch(result.text, /<color|https:\/\/|\*\*Read/);
    assert.equal(result.model.events[1].label, '[[https://example.org/trace **Read** ticket]]');
    assert.equal(result.columns, Math.max(...result.text.trimEnd().split('\n').map(terminalWidth)));
  }
});

test('formatted terminal lines project display syntax decoded by an earlier pass', async () => {
  const result = await renderText('Crew -> Desk: <U+002A><U+002A>Parcel<U+002A><U+002A>');
  assert.match(result.text, /Parcel/);
  assert.doesNotMatch(result.text, /\*\*Parcel/);
});

test('terminal margins can select either format independently of the body', async () => {
  const input = diagram('class', { header: { textFormat:'creole', text:'**Dispatch**' }, footer:{ text:'**Review**' } })
    .class('Parcel','**Parcel**');
  const { text } = await renderText(input);
  assert.match(text, /^\s*Dispatch\s*$/m);
  assert.match(text, /\*\*Parcel\*\*/);
  assert.match(text, /\*\*Review\*\*/);
});

test('selected logical page resolves rich caption variables with the same mode', async () => {
  const source = 'title **Pickup %page%**\nfooter **Sheet %page% of %lastpage%**\nCrew -> Desk: Load\nnewpage **Confirm %page%**\nDesk --> Crew: Ready';
  const result = await renderTextPage(source, 2);
  assert.match(result.text, /Confirm 2/);
  assert.match(result.text, /Sheet 2 of 2/);
  assert.doesNotMatch(result.text, /\*\*/);
  assert.equal(result.model.title,'**Pickup %page%**');
});

test('invalid Creole in an overridden margin is diagnosed on its canonical text path', () => {
  const result = validate({
    type:'class', nodes:[{ id:'Parcel', kind:'class' }], header: { text: 'Read <font color>warning', textFormat:'creole' },
  });
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].path,'header.text');
  assert.equal(result.diagnostics[0].code,'rich-text-syntax');
});
