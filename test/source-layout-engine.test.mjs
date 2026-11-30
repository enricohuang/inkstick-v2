import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText,compileTextAsync,createMemoryIncludeResolver,parseText,renderSvg } from '@inkstick/core';

const body='class Intake\nclass Dispatch\nIntake --> Dispatch : manifest';

test('engine requests accumulate and keep the first winning physical source location', async () => {
  const include = createMemoryIncludeResolver({'provider.iuml':'!pragma layout elk\n!pragma layout ELK'});
  const result=await compileTextAsync('!pragma layout vizjs\n!include provider.iuml\nskinparam ranksep 76\n'+body,{ include });
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.layoutOptions,{ engine:'elk',rankSpacing:76 });
  assert.equal(result.sourceMap['layoutOptions.engine'].file,'provider.iuml');
  assert.equal(result.sourceMap['layoutOptions.engine'].line,1);
  const viz = parseText('!pragma layout vizjs\n'+body);
  assert.equal(viz.layoutOptions.engine,'graphviz');
  assert.match(await renderSvg(viz),/manifest/);
});

test('recognized inactive and unknown requests warn; missing or obsolete names fail', () => {
  const sequence=compileText('!pragma layout vizjs\nparticipant Dock\nparticipant Intake\nDock -> Intake: manifest');
  assert.ok(sequence.ok);
  assert.deepEqual(sequence.diagnostics.map(row=>row.code),['text-pragma-noop']);
  const unknown=compileText('!pragma layout vizjs\n!pragma layout "elk"\n'+body);
  assert.ok(unknown.ok);
  assert.equal(unknown.input.layoutOptions.engine,'graphviz');
  assert.equal(unknown.diagnostics[0].code,'text-pragma-noop');
  for(const setting of ['!pragma layout','!pragma graphviz_dot dot']) {
    const result=compileText(setting+'\n'+body);
    assert.equal(result.ok,false);
    assert.equal(result.diagnostics[0].code,'text-syntax');
    assert.equal(result.diagnostics[0].location.line,1);
  }
});

test('an engine-only sheet is a valid empty Class and a member stays literal', () => {
  const empty=parseText('@startuml\n!pragma layout vizjs\n@enduml');
  assert.equal(empty.type,'class');
  assert.equal(empty.emptyView,true);
  assert.equal(empty.layoutOptions.engine,'graphviz');
  const own=parseText('class Intake {\n!pragma layout elk\n}\n!pragma layout vizjs');
  assert.equal(own.layoutOptions.engine,'graphviz');
  assert.ok([...own.nodes[0].body,...own.nodes[0].attributes].includes('!pragma layout elk'));
});
