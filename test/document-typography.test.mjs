import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { FrameStyleSchema, StyleSchema, TextAlignmentSchema, TextStyleSchema, render, renderText } from '@inkstick/core';

const base={type:'class',title:'Review',nodes:[{id:'Manifest',kind:'class'}]};
const withText=(text,extra={})=>({...base,titleStyle:{text},...extra});
const parse=svg=>new DOMParser().parseFromString(svg,'image/svg+xml');
const block=(r,role)=>r.document.blocks.find(row=>row.role===role);
const all=(tree,name)=>Array.from(tree.getElementsByTagName(name));
const glyph=(r,value)=>all(parse(r.svg),'text').find(node=>node.textContent===value);

test('Canonical typography validates font names, size, emphasis and row alignment', () => {
  assert.equal(TextStyleSchema.parse({font:'Courier New'}).font,'Courier New');
  assert.equal(TextStyleSchema.safeParse({font:'Calibri <b>'}).success,false);
  assert.equal(TextAlignmentSchema.parse('center'),'center');
  const style={text:{font:'mono',size:24,bold:true,italic:false,alignment:'right',color:'teal'}};
  assert.deepEqual(StyleSchema.parse(style),style);
  assert.equal(FrameStyleSchema.safeParse(style).success,false);
  for (const invalid of [{size:-1},{size:2147483648},{font:' x '},{alignment:'justify'}])
    assert.equal(TextStyleSchema.safeParse(invalid).success,false);
});

test('A typography default chooses literal ink and measured size independently of the frame', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const view=await render(withText({size:48,color:'red'},{
      titleFrameStyle:{color:'#365b67',width:3,background:'ivory'},
    }),{renderer});
    const title=block(view,'title');
    const text=glyph(view,'Review');
    assert.deepEqual([title.padding,title.fontSize,title.height],[16,48,102]);
    assert.equal(text.getAttribute('font-size'),'48');
    assert.equal(text.getAttribute('fill'),'#ff0000');
    assert.match(view.svg,/stroke="#365b67" stroke-width="3"/);
    assert.deepEqual((await render(base,{renderer})).layout,view.layout);
  }
});

test('Plain and styled document titles report the measured size used for glyphs', async () => {
  const titles = [base, withText({ color: 'navy' }), withText({ font: 'mono' }),
    { ...base, title: 'Review\nDispatch list', titleAlignment: 'left' }];
  for (const renderer of ['inkstick', 'excalidraw']) {
    for (const input of titles) {
      const view = await render(input, { renderer });
      assert.equal(block(view, 'title').size, 28);
      assert.equal(glyph(view, 'Review').getAttribute('font-size'), '28');
      assert.ok(block(view, 'title').height >= 36);
    }
  }
});

test('Plain typography keeps literal marker characters and synthesizes measured emphasis', async () => {
  const r=await render(withText({size:24,bold:true,italic:true},{title:'**Review**'}));
  const text=glyph(r,'**Review**');
  assert.ok(text);
  assert.match(text.getAttribute('transform'),/skewX/);
  assert.ok(Number(text.getAttribute('stroke-width'))>0);
  assert.equal(block(r,'title').padding,0);
  assert.equal(block(r,'title').framed,false);
});

test('Creole runs override text defaults and passive links keep their own paint', async () => {
  for (const [renderer,linkColor] of [['inkstick','#315d91'],['excalidraw','#1971c2']]) {
    const source=withText({color:'red',size:28},{
      textFormat:'creole', title:'Review <color:green>Accepted</color> [[https://example.org Follow]]',
    });
    const r=await render(source,{renderer});
    assert.equal(glyph(r,'Review ').getAttribute('fill'),'#ff0000');
    assert.equal(glyph(r,'Accepted').getAttribute('fill'),'#008000');
    assert.equal(glyph(r,'Follow').getAttribute('fill'),linkColor);
    assert.equal(glyph(r,'Follow').parentNode.getAttribute('href'),'https://example.org');
  }
});

test('A zero text size keeps the row and explicit Creole size still paints a visible span', async () => {
  const zero=await render(withText({size:0}));
  assert.equal(glyph(zero,'Review'),undefined);
  assert.deepEqual([block(zero,'title').width,block(zero,'title').height],[0,26]);
  const marked=await render(withText({size:0},{textFormat:'creole',title:'<size:20>Visible</size> Label'}));
  assert.equal(glyph(marked,'Visible').getAttribute('font-size'),'20');
  assert.equal(glyph(marked,' Label'),undefined);
  assert.ok(block(marked,'title').width>0);
});

test('Portable mono aliases share the bundled face used for both measurement and SVG', async () => {
  const first=await render(withText({font:'mono',size:28}));
  const alias=await render(withText({font:'Courier New',size:28},{fontAliases:{'Courier New':'mono'}}));
  assert.equal(first.svg,alias.svg);
  assert.match(first.svg,/@font-face\{font-family:'Inkstick Mono'/);
  assert.equal(glyph(first,'Review').getAttribute('font-family'),'Inkstick Mono');
  assert.equal(block(first,'title').width,101);
});

test('Block placement and text row alignment allow a separate inline frame override', async () => {
  const r=await render({...base,title:'',legend:{
    text:'One\nLong legend',alignment:'right',textAlignment:'center',
    style:{color:'blue',background:'aliceblue',text:{alignment:'left',color:'maroon'}},
    frameStyle:{color:'#c09731',width:3},
  }});
  const box=block(r,'legend');
  assert.equal(box.alignment,'right');
  assert.equal(box.textAlignment,'center');
  assert.equal(box.x+box.width,r.document.width-32);
  assert.equal(glyph(r,'One').getAttribute('fill'),'#800000');
  assert.match(r.svg,/stroke="#c09731" stroke-width="3"/);
  assert.match(r.svg,/fill="#f0f8ff"/);
  const legacy=await render({...base,titleStyle:{color:'blue'},titleFrameStyle:{color:'teal'}});
  assert.equal(glyph(legacy,'Review').getAttribute('fill'),'#315d91');
  assert.match(legacy.svg,/stroke="#008080"/);
});

test('The typography example keeps readable text in SVG and terminal projections', async () => {
  const model=JSON.parse(await readFile(new URL('../examples/document-typography.json',import.meta.url),'utf8'));
  for (const renderer of ['inkstick','excalidraw']) {
    const result=await render(model,{renderer});
    assert.equal(glyph(result,'INTAKE / 042').getAttribute('font-family'),'Inkstick Mono');
    assert.equal(glyph(result,'Stock acceptance').getAttribute('fill'),'#2b5961');
    assert.equal(glyph(result,'accepted pallet').getAttribute('fill'),'#62592f');
  }
  const terminal=await renderText(model);
  assert.match(terminal.text,/Stock acceptance/);
  assert.match(terminal.text,/accepted pallet/);
});
