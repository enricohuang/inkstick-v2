import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { DocumentLegendSchema, diagram, parseDiagram, render, renderPage, renderDocuments, renderText, validate } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/document-captions.json', import.meta.url), 'utf8'));
const base = { version:1, type:'class', nodes:[{ id:'Permit', kind:'class' }] };
const legendBox = svg => /<g data-document-block="legend">([\s\S]*?)<\/g>/.exec(svg)?.[1];

test('Document legend defaults and builder caption options produce the same canonical fields', () => {
  assert.deepEqual(DocumentLegendSchema.parse({ text:'One item' }), { text:'One item', alignment:'center', position:'bottom' });
  for (const invalid of [{ position:'left' }, {alignment:'top'}, { textAlignment:'justify' }])
    assert.equal(DocumentLegendSchema.safeParse({ text:'One item', ...invalid }).success, false);
  const options = { caption:{text:'Inspection'},legend:{text:'Passed'} };
  const authored = diagram('class', options).class('Permit').build();
  const parsed = parseDiagram({ ...base, ...options });
  assert.deepEqual(authored.caption, parsed.caption);
  assert.deepEqual(authored.legend, parsed.legend);
  assert.equal(validate({ ...base, caption:'Inspection' }).ok, false);
});

test('Captions reserve a measured bottom region and leave family-local geometry alone', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const [before, after] = await Promise.all([render(base,{renderer}), render({ ...base, caption:{text:'Reviewed',alignment:'left'} },{renderer})]);
    const block = after.document.blocks[0];
    assert.deepEqual(after.layout, before.layout);
    assert.equal(after.document.height-before.document.height,106);
    assert.equal(after.document.body.y-before.document.body.y,32);
    assert.deepEqual([block.role,block.x,block.height,block.padding,block.textAlignment], ['caption',32,26,0,'left']);
    assert.equal(block.y,after.document.body.y+after.document.body.height+16);
    assert.match(after.svg, /data-document-block="caption">\n<text [^>]*text-anchor="start"[^>]*>Reviewed<\/text>/);
  }
});

test('Top and bottom legends share a measured outline and move the body only when placed above it', async () => {
  const legend = { text:'Priority\nReady', alignment:'right', textAlignment:'center' };
  for (const renderer of ['inkstick','excalidraw']) {
    const [before, below, above] = await Promise.all([
      render(base,{renderer}), render({ ...base, legend },{renderer}), render({ ...base, legend:{ ...legend, position:'top' } },{renderer}),
    ]);
    const block = above.document.blocks[0];
    assert.equal(block.height,84);
    assert.deepEqual(block.lines,['Priority','Ready']);
    assert.equal(above.document.height,below.document.height);
    assert.equal(above.document.body.y-below.document.body.y,100);
    assert.equal(above.document.height-before.document.height,164);
    assert.equal(block.x+block.width,above.document.width-32);
    assert.match(legendBox(above.svg), /<path [^>]*fill="none"/);
    assert.match(legendBox(above.svg), /text-anchor="middle"[^>]*>Priority<\/text>/);
  }
});

test('Header, title, legend, caption and footer retain their relative order around the body and page margin', async () => {
  const input = { ...example, header:{text:'Warehouse audit'}, footer:{text:'Internal checklist'},
    pageStyle:{margin:{top:5,right:9,bottom:11,left:13},border:{width:3,color:'red'}} };
  const result = await render(input);
  const [header, title, legend, caption, footer] = result.document.blocks;
  assert.deepEqual([header,title,legend,caption,footer].map(block=>block.role),['header','title','legend','caption','footer']);
  assert.equal(header.y,37);
  assert.ok(legend.y+legend.height<result.document.body.y);
  assert.ok(caption.y>result.document.body.y+result.document.body.height);
  assert.ok(footer.y>caption.y+caption.height);
  assert.equal(result.document.pageBorder.style.width,3);
});

test('Explicitly empty metadata still owns a measured row and legends retain independent text alignment', async () => {
  const result = await render({ ...base, caption:{text:''}, legend:{text:'',alignment:'right'} });
  const [legend, caption] = result.document.blocks;
  assert.deepEqual(legend.lines,['']);
  assert.deepEqual(caption.lines,['']);
  assert.deepEqual([legend.width,legend.height,legend.textAlignment,caption.width,caption.height],[32,58,'left',0,26]);
});

test('Logical Sequence pages measure expanded captions and legend text without modifying the whole model', async () => {
  const source = parseDiagram('A -> B : First\nnewpage Follow-up\nB --> A : Second');
  const input = { ...source, caption:{text:'Figure %page% of %lastpage%'}, legend:{text:'Page %page%',position:'top'} };
  const [whole, selected, terminal] = await Promise.all([render(input), renderPage(input,2), renderText(input)]);
  assert.match(whole.svg, /Figure %page% of %lastpage%/);
  assert.match(terminal.text, /Figure %page% of %lastpage%/);
  assert.match(selected.svg, /Figure 2 of 2/);
  assert.deepEqual(selected.document.blocks.map(block=>block.lines[0]),['Follow-up','Page 2','Figure 2 of 2']);
  const ordinary = parseDiagram('A -> B : Audit');
  const [single] = await renderDocuments({ ...ordinary, caption:{text:'Review %page%'} });
  assert.match(single.svg, /Review 1/);
});

test('Both vector and terminal surfaces draw structured legend text with complete rows', async () => {
  const source = { ...base, textFormat:'creole', legend:{text:'|=Code|=Meaning|\n|A|Ready|\n|B|Pending|'} };
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(source,{renderer});
    const image = new DOMParser().parseFromString(result.svg,'image/svg+xml');
    const legend = Array.from(image.getElementsByTagName('g')).find(node=>node.getAttribute('data-document-block')==='legend');
    assert.match(legend.textContent, /Meaning/);
    assert.match(legend.textContent, /Pending/);
    assert.ok(result.document.blocks[0].height>58);
  }
  const terminal = await renderText(source,{format:'utxt'});
  assert.match(terminal.text,/Code \| Meaning/);
  assert.match(terminal.text,/B \| Pending/);
});
