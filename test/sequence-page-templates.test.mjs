import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  compileText, diagram, parseText, planDocumentExports, render, renderPage, renderPages, renderSvg,
} from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-page-templates.ink', import.meta.url), 'utf8');
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const block = (page, role) => page.document.blocks.find(row => row.role === role);

test('document margin text is canonical and retains physical source coordinates', () => {
  const compiled = compileText(source);
  const model = parseText(source);
  assert.ok(compiled.ok);
  assert.deepEqual(model.header, { alignment: 'left', text:'Parcel operations' });
  assert.deepEqual(model.footer, { alignment:'right', text:'Sheet %page% of %lastpage%' });
  assert.deepEqual(compiled.sourceMap['footer.text'], {line:4,column:14});
  assert.equal(model.events.find(row=>row.type==='page-break').title,'Route follow-up %page% of %lastpage%');
});

test('page title and margins interpolate independently while authored strings stay intact', async () => {
  const model = parseText(source);
  const canonical = JSON.stringify(model);
  const views = await renderPages(model);
  assert.deepEqual(views.map(page => page.page.logical.title ?? null), [
    'Dispatch review 1 of 3', 'Route follow-up 2 of 3', null,
  ]);
  for (const [index, view] of views.entries()) {
    assert.deepEqual(block(view,'header').lines,['Parcel operations']);
    assert.equal(block(view,'header').alignment,'left');
    assert.deepEqual(block(view,'footer').lines,[`Sheet ${index+1} of 3`]);
    assert.equal(block(view,'footer').alignment,'right');
    assert.ok(block(view,'footer').y >= view.document.body.y + view.document.body.height);
  }
  assert.equal(JSON.stringify(model), canonical);
  assert.match(await renderSvg(model), /Sheet %page% of %lastpage%/);
});

test('a single logical page template selects a view and keeps body labels literal', async () => {
  const input = 'footer Page %page% of %lastpage%\nA -> B: raw %page%';
  const plan = planDocumentExports(input);
  assert.equal(plan.count,1);
  assert.equal([...plan.descriptors()][0].page,1);
  const image = await renderPage(input,1);
  assert.deepEqual(block(image,'footer').lines,['Page 1 of 1']);
  assert.match(image.svg,/raw %page%/);
  assert.equal((await render(input)).pageExports.logicalCount,1);
  const process = spawnSync('node',[cli,'render','-','--format','svg'],{input,encoding:'utf8'});
  assert.equal(process.status,0,process.stderr);
  assert.equal(process.stdout,image.svg);
});

test('late footer controls apply to all page views and header syntax protects ordinary endpoints', async () => {
  const input = 'footer Earlier %page%\nheader -> B: label\nnewpage Next\nB --> header\nfooter Later %page%';
  const model = parseText(input);
  assert.equal(model.events[0].from,'header');
  assert.equal(model.footer.text,'Later %page%');
  const pages = await renderPages(model);
  assert.deepEqual(pages.map(page=>block(page,'footer').lines),[['Later 1'],['Later 2']]);
});

test('JSON and builder headers and footers use measured alignment across families', async () => {
  const options = { header: { text:'Dispatch guide', alignment:'right' }, footer: { text:'Reviewed locally', textAlignment:'left' } };
  const graph = diagram('class', options).class('Ticket').build();
  assert.equal(graph.footer.alignment,'center');
  for (const renderer of ['inkstick','excalidraw']) {
    const image = await render(graph,{renderer});
    assert.deepEqual(image.document.blocks.map(row=>[row.role,row.alignment]),[['header','right'],['footer','left']]);
    assert.deepEqual(image.layout,(await render(diagram('class').class('Ticket').build(),{renderer})).layout);
  }
  const literal = parseText('class Ticket {\n footer field remains local\n}');
  assert.equal(literal.footer,undefined);
});
