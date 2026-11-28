import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileDocumentSet, compileText, parseDiagram, render, renderDocuments, renderPage, validate } from '@inkstick/core';

test('The compact mainframe preserves display spelling, line breaks and physical sources', () => {
  const result=compileText('  MainFrame : "North"\\nShelf\nclass Pallet');
  assert.ok(result.ok);
  assert.deepEqual(result.input.mainframe,{label:': "North"\nShelf'});
  assert.deepEqual(result.sourceMap.mainframe,{line:1,column:3});
  assert.deepEqual(result.sourceMap['mainframe.label'],{line:1,column:13});
  assert.deepEqual(result.sourceMap['mainframe.label.$display.1'],{line:1,column:24});
});

test('An empty command and invalid formatted labels locate the originating file', () => {
  const absent=compileText('class Pallet\nmainframe');
  assert.equal(absent.ok,false);
  assert.deepEqual(absent.diagnostics[0].location,{line:2,column:10});
  assert.match(absent.diagnostics[0].message,/needs a display label/);
  const result=validate('!include headings.ink\nclass Pallet',{
    sourceName:'review.ink',include:({target})=>({id:target,source:'mainframe North\\nCheck <font color>Bad'}),
  });
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].path,'mainframe.label');
  assert.deepEqual(result.diagnostics[0].location,{
    file:'headings.ink',line:1,column:24,expansionTrace:[{file:'review.ink',line:1,column:1}],
  });
});

test('A later label replaces earlier content and clears retired display locations', () => {
  const result=compileText('mainframe Earlier\\nMore\nmainframe Latest\nclass Pallet');
  assert.ok(result.ok);
  assert.deepEqual(result.input.mainframe,{label:'Latest'});
  assert.deepEqual(result.sourceMap['mainframe.label'],{line:2,column:11});
  assert.equal(result.sourceMap['mainframe.label.$display.1'],undefined);
});

test('Classifier members and inline reference captions retain their literal mainframe text', () => {
  const graph=compileText('class Pallet {\nmainframe Label\n}');
  assert.ok(graph.ok);
  assert.equal(graph.input.mainframe,undefined);
  assert.deepEqual(graph.input.nodes[0].attributes,['mainframe Label']);
  const sequence=parseDiagram('ref over Clerk, Dock\nmainframe Label\nend ref\nClerk -> Dock: Move');
  assert.equal(sequence.mainframe,undefined);
  assert.equal(sequence.events[0].label,'mainframe Label');
});

test('The active reader distinguishes documented commands from literal endpoints', () => {
  const graph=parseDiagram('class mainframe\nclass Dock\nmainframe --> Dock');
  assert.equal(graph.mainframe,undefined);
  assert.equal(graph.edges[0].from,'mainframe');
  const seq=parseDiagram('mainframe -> Dock : Title syntax\nmainframe->Dock: Move');
  assert.deepEqual(seq.mainframe,{label:'-> Dock : Title syntax'});
  assert.deepEqual(seq.events.map(event=>[event.from,event.to,event.label]),[['mainframe','Dock','Move']]);
  const description=parseDiagram('component Service\nmainframe -> Dock');
  assert.equal(description.type,'component');
  assert.deepEqual(description.mainframe,{label:'-> Dock'});
});

test('Structural pages have individual frames and can start with heading-only content', async () => {
  const source='mainframe First\nnewpage\nmainframe Second';
  const result=compileDocumentSet(source);
  assert.ok(result.ok);
  assert.deepEqual(result.input.documents.map(row=>row.diagram.mainframe.label),['First','Second']);
  const pages=await renderDocuments(source);
  assert.deepEqual(pages.map(row=>row.document.mainframe.lines[0]),['First','Second']);
  assert.ok(pages.every(row=>row.document.body.width===0));
  const separate=compileDocumentSet('mainframe Outer\nclass One\nnewpage\nclass Two');
  assert.equal(separate.input.documents[1].diagram.mainframe,undefined);
});

test('Workflow and Sequence views retain global frames through their own scope boundaries', async () => {
  const workflow='mainframe Process\nstart\nif (Ready) then (yes)\nmainframe Current\n:Move;\nendif\nstop';
  assert.equal(parseDiagram(workflow).type,'activity');
  assert.match((await render(workflow)).svg,/data-mainframe="activity"[\s\S]*Current/);
  const sequence='mainframe Receiving\nClerk -> Dock: Intake\nnewpage Then\nDock --> Clerk: Verify';
  const [first,second]=await Promise.all([renderPage(sequence,1),renderPage(sequence,2)]);
  assert.equal(first.layout.mainframe.labelLines[0],'Receiving');
  assert.equal(second.layout.mainframe.labelLines[0],'Receiving');
});

test('The runnable compact example paints its rich heading in both styles', async () => {
  const source=await readFile(new URL('../examples/document-mainframe.ink',import.meta.url),'utf8');
  for (const renderer of ['inkstick','excalidraw']) {
    const result=await render(source,{renderer});
    assert.equal(result.document.mainframe.lines.length,2);
    assert.match(result.svg,/data-rich-run="true"[^>]*>Receiving model<\/text>/);
    assert.match(result.svg,/Figure 1\. Each manifest lists its containers/);
  }
});
