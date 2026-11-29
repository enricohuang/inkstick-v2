import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames, renderPageFromResult } from '@inkstick/core';

const fixture=JSON.parse(await readFile(new URL('../examples/sequence-initial-occurrence.json',import.meta.url),'utf8'));
const input=(events,options={})=>({version:1,type:'sequence',participants:[{id:'Desk'},{id:'Tray'}],events,...options});
const incoming={type:'message',from:'Desk',to:'Tray',label:'Check receipt'};
const outgoing={type:'message',from:'Tray',to:'Desk',label:'Confirm receipt'};
const activate={type:'activate',participant:'Tray'};
const deactivate={type:'deactivate',participant:'Tray'};
const destroy={type:'destroy',participant:'Tray'};
const interval=result=>result.layout.executions.map(({start,end})=>[start,end]);

for(const [name,events,expected] of [
  ['first activation', [activate,incoming,deactivate], [[150,150]]],
  ['two adjacent controls before the first message', [activate,deactivate,incoming], [[150,150]]],
  ['unclosed execution', [activate,incoming], [[150,234]]],
  ['ordinary execution after a message', [incoming,activate,outgoing,deactivate], [[150,222]]],
  ['unnamed spacing before the first message', [{type:'space',height:35},activate,incoming,deactivate], [[150,185]]],
  ['named receiving row before the first message', [{type:'space',height:35,point:'Seen'},activate,incoming,deactivate], [[185,227]]],
  ['group that contains the first execution', [{type:'group',label:'Review',events:[activate,incoming]},deactivate], [[150,232]]],
  ['numbering before the first span', [{type:'numbering',action:'start',start:5},activate,incoming,deactivate], [[150,150]]],
  ['slanted receiving occurrence', [activate,{...incoming,slant:15},deactivate], [[150,165]]],
]) {
  test(`${name} has the measured interaction anchor`,async()=>{
    assert.deepEqual(interval(await render(input(events))),expected);
  });
}

test('the initial anchor follows the tallest participant head',async()=>{
  const result=await render(input([activate,incoming,deactivate],{participants:[{id:'Desk',kind:'actor'},{id:'Tray'}]}));
  const first=result.layout.rows.find(row=>row.event.type==='message');
  assert.equal(result.layout.executions[0].start,first.y);
  const headerBottom=Math.max(...result.layout.lifelines.map(row=>row.headerY+row.headerHeight));
  assert.equal(first.y,headerBottom+70);
});

test('explicit destruction before the first message uses the original interaction row',async()=>{
  const result=await render(input([activate,destroy,{...incoming,to:'Desk'}]));
  assert.deepEqual(interval(result),[[150,150]]);
  assert.deepEqual(result.layout.destructions.map(({participant,y})=>({participant,y})),[{participant:'Tray',y:150}]);
  assert.equal(result.layout.rows.find(row=>row.event.type==='message').y,186);
});

test('an initial execution can appear on the first authored logical page with messages',async()=>{
  const result=await render(input([{type:'page-break',title:'Receipt'},activate,incoming,deactivate]));
  assert.equal(result.pageExports.logicalCount,2);
  const page=renderPageFromResult(result,2);
  assert.ok(page.svg.includes('Check receipt'));
  assert.deepEqual(interval(result),[[150,150]]);
});

for(const renderer of rendererNames){
  test(`${renderer} renders the prepared execution above its first receiving message`,async()=>{
    const result=await render(fixture,{renderer});
    const rows=result.layout.rows.filter(row=>row.event.type==='message');
    assert.deepEqual(rows.map(row=>row.y),[232,358]);
    assert.deepEqual(interval(result),[[150,232]]);
  });
}
