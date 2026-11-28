import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileDocumentSet, compileText, isDocumentSetInput, parseDiagram, render, renderPage, validate, validateDocumentSet } from '@inkstick/core';

const graph = settings => settings + '\nclass Review';

test('Inline captions and literal legend spellings lower into canonical document fields', () => {
  for (const [input, expected] of [
    ['legend left top', 'left top'], ['LEGEND : TOP RIGHT', 'TOP RIGHT'],
    ['legend "top"', 'top'], ['legend Left Side', 'Left Side'], ['legend "One\\nTwo"', 'One\nTwo'],
  ]) {
    const model = parseDiagram(graph('CapTiOn: "Review"\n' + input));
    assert.deepEqual(model.caption, { text:'"Review"', alignment:'center' });
    assert.deepEqual(model.legend, { text:expected, position:'bottom', alignment:'center' });
  }
});

test('Placed and multiline fields retain trimmed rows, blank lines and physical source locations', () => {
  const source = graph('legend TOP RIGHT\n  One   \n    Two\n \nEndLegend\ncaption\n Figure 1\nSecond\\nLiteral\nEND CAPTION');
  const result=compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.input.legend,{text:'One\nTwo\n',position:'top',alignment:'right'});
  assert.deepEqual(result.input.caption,{text:'Figure 1\nSecond\nLiteral',alignment:'center'});
  assert.deepEqual(result.sourceMap['legend.text.$display.1'], {line:3,column:5});
  assert.deepEqual(result.sourceMap['caption.text.$display.1'], {line:8,column:1});
  assert.deepEqual(result.sourceMap['caption.text.$display.2'], {line:8,column:9});
  assert.deepEqual(result.sourceMap['legend.position'], {line:1,column:1});
  const blank = parseDiagram(graph('caption\n\nend caption'));
  assert.equal(blank.caption.text,'');
});

test('Metadata replaces earlier values and no longer references the earlier display row', () => {
  const source=graph('legend top left\n  First\n  Extra\nend legend\nlegend "Current"\ncaption Prior\ncaption Next\\nFinal');
  const result=compileText(source);
  assert.ok(result.ok);
  assert.deepEqual(result.input.legend,{text:'Current',alignment:'center',position:'bottom'});
  assert.equal(result.input.caption.text,'Next\nFinal');
  assert.deepEqual(result.sourceMap['legend.text'],{line:5,column:9});
  assert.equal(result.sourceMap['legend.text.$display.1'],undefined);
  assert.deepEqual(result.sourceMap['caption.text.$display.1'],{line:7,column:15});
});

test('Malformed metadata reports the authored opener, closer or empty colon', () => {
  for (const [input, message, column] of [
    ['caption', /Unclosed caption block/,1], ['legend top right\nend legend', /needs display text/,1],
    ['legend:', /colon-separated/,7], ['caption :', /colon-separated/,9],
    ['left legend Current', /Alignment before legend/,1], ['endcaption', /Unexpected metadata block closer/,1],
  ]) {
    const result=compileText(graph(input));
    assert.equal(result.ok,false);
    assert.equal(result.diagnostics[0].code,'text-syntax');
    assert.equal(result.diagnostics[0].location.column,column);
    assert.match(result.diagnostics[0].message,message);
  }
});

test('Metadata bodies neither choose a reader nor create a structural page', () => {
  const source = 'legend top\nclass Passive\nnewpage\n<style>\nend legend\nstart\n:Review;\nstop';
  const model=parseDiagram(source);
  assert.equal(model.type,'activity');
  assert.equal(model.legend.text,'class Passive\nnewpage\n<style>');
  assert.equal(isDocumentSetInput(source),false);
  const graphs = compileDocumentSet('caption\nnewpage\nendcaption\nclass First\nnewpage\nclass Later');
  assert.ok(graphs.ok);
  assert.equal(graphs.input.documents.length,2);
  assert.equal(graphs.input.documents[0].diagram.caption.text,'newpage');
  assert.equal(graphs.input.documents[1].diagram.caption,undefined);
});

test('Literal Class members and Sequence reference rows retain metadata-like spellings', () => {
  const graph=compileText('class Review {\n legend top\n caption Authored\n}\nclass Next\nReview --> Next');
  assert.ok(graph.ok);
  assert.deepEqual(graph.input.nodes[0].attributes,['legend top','caption Authored']);
  assert.equal(graph.input.caption,undefined);
  const seq=parseDiagram('ref over A, B\nlegend top\ncaption Reserved\nend ref\nA -> B: Send\nCAPTION Actual');
  assert.equal(seq.events[0].label,'legend top\ncaption Reserved');
  assert.deepEqual(seq.caption,{text:'Actual',alignment:'center'});
  const arrow=parseDiagram('caption -> Legend: Sends');
  assert.equal(arrow.events[0].from,'caption');
});

test('Rich display errors find their physical text inside included blocks', () => {
  const source = '!include labels.ink\nclass Review';
  const include = ({ target }) => ({ id:target, source:'legend top\n Ready\n  Confirm <font color>Broken\nend legend' });
  const result=validate(source,{sourceName:'review.ink',include});
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].path,'legend.text');
  assert.deepEqual(result.diagnostics[0].location,{
    file:'labels.ink',line:3,column:11,expansionTrace:[{file:'review.ink',line:1,column:1}],
  });
  const set=validateDocumentSet('class First\nnewpage\n' + source,{sourceName:'review.ink',include});
  assert.equal(set.diagnostics[0].path,'documents.1.diagram.legend.text');
  assert.equal(set.diagnostics[0].location.column,11);
  const model={type:'class',nodes:[{id:'Review',kind:'class'}],caption:{textFormat:'creole',text:'<font color>Broken'}};
  assert.equal(validate(model).diagnostics[0].path,'caption.text');
});

test('The runnable source renders both styles and numbered page captions select the right view', async () => {
  const source=await readFile(new URL('../examples/document-captions.ink',import.meta.url),'utf8');
  for (const renderer of ['inkstick','excalidraw']) {
    const result=await render(source,{renderer});
    assert.match(result.svg,/data-document-block="legend"/);
    assert.match(result.svg,/Figure 1\. The inventory handoff/);
    assert.equal(result.document.blocks.find(row=>row.role==='legend').alignment,'right');
  }
  const numbered = 'caption Figure %page% of %lastpage%\nlegend Page %page%\nA -> B: Request\nnewpage Follow-up\nB --> A: Reply';
  const second=await renderPage(numbered,2);
  assert.match(second.svg,/Figure 2 of 2/);
  assert.match(second.svg,/Page 2/);
});
