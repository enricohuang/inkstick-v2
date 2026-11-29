import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DiagramError, parseSequenceText, parseText, render } from '@inkstick/core';

const message='Desk -> Review : Check the receipt';
const reply='Review --> Desk : Signed receipt';

for (const [name,source] of [
  ['bare',message],
  ['wrapped','@startuml\n'+message+'\n@enduml'],
  ['new page',message+'\nnewpage Receipt\n'+reply],
  ['participant visibility','hide footbox\n'+message],
  ['macro expansion','!procedure $check()\n'+message+'\n!endprocedure\n$check()'],
  ['empty interaction','@startuml\n@enduml'],
]) {
  test(`the typed Sequence parser agrees with parseText for ${name} input`, () => {
    const result=parseSequenceText(source);
    assert.equal(result.type,'sequence');
    assert.deepEqual(result,parseText(source,{}));
  });
}

for (const [source,family] of [['class Desk','class'],['robust Timer\n@0\nTimer is Ready','timing']]) {
  test(`the typed Sequence parser reports the ${family} family`, () => {
    assert.throws(()=>parseSequenceText(source),error=>{
      assert.ok(error instanceof DiagramError);
      assert.deepEqual(error.diagnostics,[{severity:'error',code:'text-diagram-type',path:'type',
        message:`Expected a sequence diagram, received ${family}.`}]);
      return true;
    });
  });
}

test('the typed Sequence parser keeps exact nested numbering and formatting',async()=>{
  const source=['autonumber 1700 "¤¤ #,##0.00"',message,'autonumber stop',reply,'autonumber resume',message].join('\n');
  const model=parseSequenceText(source,{runtime:{locale:'de-DE'}});
  assert.deepEqual(model.numberingFormat,{locale:'de-DE'});
  const result=await render(model);
  assert.deepEqual(result.layout.rows.map(row=>row.numberLabel),['EUR 1.700,00',undefined,'EUR 1.701,00']);
});

test('invalid Sequence commands retain the physical source diagnostic',()=>{
  const source='  autonumber inc C\n'+message;
  assert.throws(()=>parseSequenceText(source,{sourceName:'receipt.ink'}),error=>{
    assert.ok(error instanceof DiagramError);
    const [diagnostic]=error.diagnostics;
    assert.equal(diagnostic.code,'text-unsupported');
    assert.deepEqual(diagnostic.location,{line:1,column:18,file:'receipt.ink'});
    return true;
  });
});
test('a numbering context error identifies the canonical event and original source',()=>{
  const source='  autonumber resume 3\n'+message;
  assert.throws(()=>parseSequenceText(source,{sourceName:'receipt.ink'}),error=>{
    assert.ok(error instanceof DiagramError);
    const [diagnostic]=error.diagnostics;
    assert.equal(diagnostic.code,'numbering-context');
    assert.equal(diagnostic.path,'events.0');
    assert.deepEqual(diagnostic.location,{line:1,column:3,file:'receipt.ink'});
    return true;
  });
});
