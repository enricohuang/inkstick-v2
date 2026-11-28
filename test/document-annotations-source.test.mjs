import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileDocumentSet, compileText, parseDiagram, render, renderPage, validate } from '@inkstick/core';

const body = 'class Manifest';

test('Headers default right and footers default center with explicit prefixes supported', async () => {
  let model = parseDiagram('Header Operations\nFooter Check\n' + body);
  assert.deepEqual(model.header,{text:'Operations',alignment:'right'});
  assert.deepEqual(model.footer,{text:'Check',alignment:'center'});
  assert.match((await render(model)).svg,/text-anchor="end"[^>]*>Operations<\/text>/);
  model = parseDiagram('left HEADER: Receiving\nright footer Revision\n' + body);
  assert.deepEqual(model.header,{text:'Receiving',alignment:'left'});
  assert.deepEqual(model.footer,{text:'Revision',alignment:'right'});
});

test('Inline title text and multiline margins preserve separate block and content locations', () => {
  const source = '  Title: "Incoming stock"\nleft header\n  First\n  Second\nEndHeader\nright footer\n  Final\nend footer\n' + body;
  const result = compileText(source);
  assert.ok(result.ok);
  assert.equal(result.input.title,'"Incoming stock"');
  assert.deepEqual(result.input.header,{text:'First\nSecond',alignment:'left'});
  assert.deepEqual(result.input.footer,{text:'Final',alignment:'right'});
  assert.deepEqual(result.sourceMap.title,{line:1,column:3});
  assert.deepEqual(result.sourceMap['title.$display.0'],{line:1,column:10});
  assert.deepEqual(result.sourceMap['header.text'],{line:3,column:1});
  assert.deepEqual(result.sourceMap['header.text.$display.1'],{line:4,column:3});
});

test('Later text replaces earlier title/header fields, including display origins and defaults', () => {
  const result=compileText('title\nEarlier\nSecond\nendtitle\nTITLE New\\nShipment\nleft header Earlier\nheader New\n' + body);
  assert.ok(result.ok);
  assert.equal(result.input.title,'New\nShipment');
  assert.deepEqual(result.input.header,{text:'New',alignment:'right'});
  assert.equal(result.sourceMap['title.$display.1'].line,5);
  assert.equal(result.sourceMap['header.text'].line,7);
});

test('Literal title rows cannot choose a dialect, start page styles or consume a newpage boundary', () => {
  const source='title\nclass Passive\nnewpage\n<style>\nENDTITLE\nstart\n:Inspect;\nstop';
  const model=parseDiagram(source);
  assert.equal(model.type,'activity');
  assert.equal(model.title,'class Passive\nnewpage\n<style>');
  const result=compileDocumentSet('title\nnewpage\nend title\nclass One\nnewpage\nclass Two');
  assert.ok(result.ok);
  assert.equal(result.input.documents.length,2);
  assert.equal(result.input.documents[0].diagram.title,'newpage');
  assert.equal(result.input.documents[1].diagram.title,undefined);
});

test('Active graph containers and workflow branches can set whole-document metadata', () => {
  const packageBody='package Bay {\ntitle Inspection\nHeader Intake\nCaption Figure\nclass Manifest\n}';
  const activity='start\nif (Ready) then (yes)\ntitle Inspection\nHeader Intake\nCaption Figure\n:Scan;\nendif\nstop';
  for (const source of [packageBody,activity]) {
    const result=compileText(source);
    assert.ok(result.ok);
    assert.equal(result.input.title,'Inspection');
    assert.deepEqual(result.input.header,{text:'Intake',alignment:'right'});
    assert.deepEqual(result.input.caption,{text:'Figure',alignment:'center'});
  }
  const members=compileText('class Manifest {\nTitle Inspection\nHeader Intake\nCaption Figure\n}');
  assert.ok(members.ok);
  assert.equal(members.input.title,undefined);
  assert.deepEqual(members.input.nodes[0].attributes,['Title Inspection','Header Intake','Caption Figure']);
});

test('Malformed heading bodies and unsupported prefix report their physical tokens', () => {
  for (const [source, message, column] of [
    ['right title Review',/Alignment before title/,1], ['header:',/colon-separated/,7],
    ['footer\nend footer',/needs display text/,1], ['endtitle',/Unexpected metadata block closer/,1],
  ]) {
    const result=compileText(source+'\n'+body);
    assert.equal(result.ok,false);
    assert.equal(result.diagnostics[0].location.column,column);
    assert.match(result.diagnostics[0].message,message);
  }
  const result = compileText('@startuml\nclass Item\nfooter\nDraft\n@enduml');
  assert.equal(result.ok,false);
  assert.match(result.diagnostics[0].message,/Unclosed footer block/);
  assert.equal(result.diagnostics[0].location.line,3);
});

test('Rich heading diagnostics locate the exact token in a physical include row', () => {
  const include = ({target}) => ({id:target,source:'title\n Ready\n  Confirm <font color>Broken\nend title'});
  const result=validate('!include heading.ink\n'+body,{sourceName:'review.ink',include});
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].path,'title');
  assert.deepEqual(result.diagnostics[0].location,{
    file:'heading.ink',line:3,column:11,expansionTrace:[{file:'review.ink',line:1,column:1}],
  });
});

test('The runnable example renders all five fields and Sequence selection uses multiline margins', async () => {
  const example=await readFile(new URL('../examples/document-annotations.ink',import.meta.url),'utf8');
  for (const renderer of ['inkstick','excalidraw']) {
    const drawing=await render(example,{renderer});
    assert.deepEqual(drawing.document.blocks.map(row=>row.role),['header','title','legend','caption','footer']);
    assert.match(drawing.svg,/Verification workflow/);
    assert.match(drawing.svg,/Printed for review/);
  }
  const sequence='title First\nheader\nRoute %page% of %lastpage%\nendheader\nA -> B: Request\nnewpage Follow-up\nB --> A: Reply';
  const second=await renderPage(sequence,2);
  assert.match(second.svg,/Follow-up/);
  assert.match(second.svg,/Route 2 of 2/);
});
