import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram,layoutGraph } from '@inkstick/core';
const base=(uniformClassifierWidth)=>diagram('class',{direction:'right',layoutOptions:{uniformClassifierWidth}})
  .class('Gate','Gate').interface('Ledger','Warehouse Storage Ledger')
  .object('crate','Parcel instance').realize('Gate','Ledger');

test('both backends share type body widths while instances keep independent measurement',async()=>{
 for(const renderer of ['inkstick','excalidraw']){
  const natural=await layoutGraph(base(false).build(),{renderer});
  const normalized=await layoutGraph(base(true).build(),{renderer});
  assert.ok(natural.nodes[0].width<natural.nodes[1].width);
  assert.equal(normalized.nodes[0].width,normalized.nodes[1].width);
  assert.equal(normalized.nodes[2].width,natural.nodes[2].width);
  assert.deepEqual(normalized.edges.map(row=>[row.edge.kind,row.edge.from,row.edge.to]),[['realization','Gate','Ledger']]);
 }
});

test('a removed wide classifier still reserves the common width',async()=>{
 const original=await layoutGraph(base(true).build());
 const removed=await layoutGraph(base(true).view({action:'remove',selector:{kind:'id',value:'Ledger'}}).build());
 assert.deepEqual(removed.nodes.map(row=>row.node.id),['Gate','crate']);
 assert.equal(removed.nodes[0].width,original.nodes[1].width);
});

test('templates retain a separate overhang and compact interface symbols keep their size',async()=>{
 const model = (uniformClassifierWidth) => diagram('class',{layoutOptions:{uniformClassifierWidth}})
   .class('Gate','Gate',{templateParameters:['Item']})
   .class('Ledger','Warehouse Storage Ledger')
   .interface('Token','Token',{interfaceNotation:'circle'}).build();
 const [natural,normalized]=await Promise.all([layoutGraph(model(false)),layoutGraph(model(true))]);
 assert.ok(normalized.nodes[0].template);
 assert.equal(normalized.nodes[0].width-normalized.nodes[1].width,20);
 assert.equal(normalized.nodes[2].width,natural.nodes[2].width);
});
