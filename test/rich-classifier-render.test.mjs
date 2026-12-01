import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, render, rendererNames } from '@inkstick/core';
import { memberRowBand } from '../dist/render/members.js';

const body = ['<#aliceblue,#navy>|=Parcel|=State|\n|Box 17|Loaded|', '<code>\n  lookup(reference)\n</code>', 'After'];
const model = diagram('class', { textFormat: 'creole' }).class('Manifest', '= Transfer manifest', {
  attributes: [{ name:'reference',type:'String',visibility:'protected' }],
  body,
});
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const tagged = (node, tag, attr, value) =>
  Array.from(node.getElementsByTagName(tag)).filter(item => item.getAttribute(attr) === value);
const baselineOf = element => Number(element.getAttribute('transform').match(/^translate\([^ ]+ ([^)]+)/)[1]);

test('large inline heading rows reserve their measured height in the classifier box', async () => {
  const normal = await render(diagram('class').class('Manifest','Transfer manifest'));
  const expanded = await render(diagram('class',{textFormat:'creole'}).class('Manifest','<size:44>Transfer manifest</size>'));
  const view = expanded.layout.nodes[0];
  assert.ok(view.headerHeight > normal.layout.nodes[0].headerHeight);
  assert.ok(view.header[0].height > 26);
  assert.equal(view.headerHeight,view.header.reduce((total,row)=>total+(row.height??26),22));
});

test('classifier heading and full member blocks remain associated with their original entries', async () => {
  for(const renderer of rendererNames) {
    const result = await render(model,{renderer});
    const dom = xml(result.svg);
    const [classifier] = tagged(dom,'g','data-node','Manifest');
    assert.ok(tagged(classifier,'g','data-rich-block','heading').length);
    const table = tagged(classifier,'g','data-member-key','body.0')[0];
    const code = tagged(classifier,'g','data-member-key','body.1')[0];
    assert.equal(tagged(table,'g','data-rich-block','table').length,2);
    assert.equal(tagged(code,'g','data-rich-block','code').length,1);
    assert.deepEqual(result.layout.nodes[0].node.body, body);
  }
});

test('member projection bands use the actual block heights and stay within their classifier', async () => {
  const result = await render(model);
  const node = result.layout.nodes[0];
  const table = memberRowBand(node,'body.0');
  const code = memberRowBand(node,'body.1');
  const after = memberRowBand(node,'body.2');
  assert.equal(table.height, 68);
  assert.equal(code.top, table.top + table.height);
  assert.equal(after.top, code.top + code.height);
  assert.ok(after.top + after.height < node.height);
});

test('table column widths reserve enough horizontal space in the measured classifier', async () => {
  const text='|=Long reference field|=Long shipping description|\n|Box|Released|';
  const input=diagram('class',{textFormat:'creole'}).class('Parcel','Parcel',{body:[text]});
  const {layout}=await render(input);
  const node=layout.nodes[0];
  const row=node.compartments.flat().find(row=>row.key==='body.0');
  assert.equal(row.structured,true);
  assert.ok(row.width>192);
  assert.ok(node.width>=row.width+40);
});

test('the Class visibility mark survives a structured caption in the same node', async () => {
  const result=await render(model);
  const dom=xml(result.svg);
  const feature=tagged(dom,'g','data-member-key','attributes.0')[0];
  const glyph=tagged(feature,'g','data-visibility-icon','protected')[0];
  assert.ok(glyph.getElementsByTagName('path').length);
  assert.equal(result.layout.nodes[0].compartments[0][0].glyph.shape,'diamond');
  assert.equal(tagged(feature,'g','data-rich-block','list').length,0);
  assert.equal(Array.from(feature.getElementsByTagName('text'))[0].textContent,'reference: String');
});

test('large member text advances the following member and stays inside its compartment', async () => {
  const input=diagram('class',{textFormat:'creole'}).class('Parcel','Parcel',{body:['<size:40>Reference</size>','Next']});
  const result=await render(input);
  const [node]=result.layout.nodes;
  const leading=memberRowBand(node,'body.0');
  const next=memberRowBand(node,'body.1');
  assert.ok(leading.height>42);
  assert.equal(next.top-leading.top,leading.height);
  const dom=xml(result.svg);
  const first=tagged(dom,'g','data-member-key','body.0')[0].getElementsByTagName('text')[0];
  const last=tagged(dom,'g','data-member-key','body.1')[0].getElementsByTagName('text')[0];
  assert.ok(Number(last.getAttribute('y'))>baselineOf(first));
});

test('Class relation roles stay canonical when advanced captions change dimensions', async () => {
  const input=diagram('class',{textFormat:'creole'}).class('Part','|Part|role|\n|A|B|').class('Whole').compose('Whole','Part');
  const result=await render(input);
  const [route]=result.layout.edges;
  assert.deepEqual([route.edge.from,route.edge.to,route.edge.kind],['Whole','Part','composition']);
  assert.match(result.svg,/data-source-marker="diamond-filled"/);
});
