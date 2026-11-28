import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, render, rendererNames, renderPng } from '@inkstick/core';

const parse = svg => new DOMParser().parseFromString(svg,'image/svg+xml');
const tags = (node, name) => Array.from(node.getElementsByTagName(name));
const groups = (node, kind) => tags(node,'g').filter(tag => tag.getAttribute('data-rich-block')===kind);
const text = node => tags(node,'text').map(tag=>tag.textContent);
const at = node => Number(node.getAttribute('transform').match(/^translate\(([^ ]+)/)[1]);
const draw = (header, settings = {}) => render(diagram('class', { header: { textFormat:'creole',text:header } }).class('Parcel'), settings);

test('table rows share stable measured column edges for ragged cells', async () => {
  const rendered = await draw('<#aliceblue,#navy>|=Parcel|=State|\n|Box 17|<r>Loaded|\n|Spare');
  const dom = parse(rendered.svg);
  const rows = groups(dom,'table');
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(text),[['Parcel','State'],['Box 17','Loaded'],['Spare']]);
  const vertical = row => tags(row,'line').filter(line=>line.getAttribute('x1')===line.getAttribute('x2'))
    .map(line=>line.getAttribute('x1'));
  assert.deepEqual(vertical(rows[1]),vertical(rows[0]));
  assert.deepEqual(vertical(rows[2]),vertical(rows[0]));
  assert.ok(tags(rows[0],'line').every(line=>line.getAttribute('stroke')==='#000080'));
});

test('cell fills override row fills and right-aligned short cells leave measured inset', async () => {
  const input = '<#aliceblue>|=Reference|=Status|\n|note|<#yellow><r>OK|\n|note|Left side|';
  const rows = groups(parse((await draw(input)).svg),'table');
  assert.ok(tags(rows[0],'rect').every(tag=>tag.getAttribute('fill')==='#f0f8ff'));
  assert.ok(tags(rows[1],'rect').some(tag=>tag.getAttribute('fill')==='#ffff00'));
  assert.ok(at(tags(rows[1],'text')[1]) > at(tags(rows[2],'text')[1]));
});

test('tree stems and list rows keep a common horizontal origin', async () => {
  const input = '# Verify the parcel\n## Label\n# Confirm\n|_ Ship\n  |_ Longer instruction\n  |_ Bay';
  const dom = parse((await draw(input)).svg);
  const list = groups(dom,'list');
  const tree = groups(dom,'tree');
  assert.deepEqual(list.map(row=>text(row).slice(0,1)),[['1. '],['1. '],['2. ']]);
  assert.ok(at(tags(list[1],'text')[0])>at(tags(list[0],'text')[0]));
  assert.deepEqual(tree.map(text),[['Ship'],['Longer instruction'],['Bay']]);
  assert.equal(at(tags(tree[1],'text')[0]),at(tags(tree[2],'text')[0]));
  const left = row => tags(row,'line')[0].getAttribute('x1');
  assert.equal(left(tree[1]),left(tree[2]));
});

test('legacy code uses the bundled mono face and preserves printed markup and tabs', async () => {
  const input = '<code>\n\tread(<file>)\n  **literal**\n</code>';
  const rows = groups(parse((await draw(input)).svg),'code');
  assert.deepEqual(rows.map(text),[['        read(<file>)'],['  **literal**']]);
  const faces=rows.flatMap(row=>tags(row,'text')).map(tag=>tag.getAttribute('font-family'));
  assert.deepEqual(faces,['Inkstick Mono','Inkstick Mono']);
  assert.equal(at(tags(rows[0],'text')[0]),at(tags(rows[1],'text')[0]));
});

test('headings and ruled gaps reserve the complete measured outer caption', async () => {
  const input='= Handoff\n--Receipt--\n==Schedule==\n..Status..\n____';
  const result=await draw(input);
  const dom=parse(result.svg);
  const heading=groups(dom,'heading')[0];
  const rules=groups(dom,'rule');
  assert.equal(text(heading)[0],'Handoff');
  assert.equal(Number(tags(heading,'text')[0].getAttribute('font-size')),18);
  assert.deepEqual(rules.map(row=>tags(row,'line').length),[2,4,2,1]);
  assert.ok(tags(rules[2],'line').every(line=>line.getAttribute('stroke-dasharray')==='2 3'));
  const header=result.document.blocks.find(block=>block.role==='header');
  assert.equal(result.document.body.y,header.height);
  assert.ok(header.height>5*25);
});

test('both normal graphical backends render the same structured document inputs', async () => {
  const model=diagram('sequence',{textFormat:'creole',title:'|=Lane|=Action|\n|Desk|Hand off|'})
    .participant('Crew').participant('Desk').message('Crew','Desk','Load');
  for(const renderer of rendererNames){
    const result=await render(model,{renderer});
    assert.deepEqual(groups(parse(result.svg),'table').map(text),[['Lane','Action'],['Desk','Hand off']]);
    const png=await renderPng(model,{renderer});
    assert.equal(png.subarray(1,4).toString(),'PNG');
  }
});

test('a plain margin can print table delimiters in a Creole document', async () => {
  const model=diagram('class',{textFormat:'creole',footer:{text:'|=State|=Time|',textFormat:'plain'}}).class('Parcel');
  const result=await render(model);
  const dom=parse(result.svg);
  assert.equal(groups(dom,'table').length,0);
  assert.ok(text(dom).includes('|=State|=Time|'));
});
