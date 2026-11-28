import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkImageFreshness, checkRenderFingerprint, createMemoryIncludeResolver, createRenderFingerprint, extractDiagramMetadata,
  parseDocumentSet, parseText, renderSvg, svgToPng, withRenderFingerprint, withSvgMetadata,
} from '@inkstick/core';

const diagram = 'Desk -> Locker: Request\nLocker --> Desk: Recorded';
const fresh = { fresh: true, reason: 'fresh', sourceMatches: true };
const attach = async (model, options = {}) => {
  const image = await renderSvg(model, { ...options, metadata: true });
  return withRenderFingerprint(image, createRenderFingerprint(model, options));
};

test('SVG and PNG share the correct render receipt while validating the actual carrier format', async () => {
  const options = { renderer: 'excalidraw', format: 'png', scale: 2 };
  const svg = await attach(diagram, options);
  assert.deepEqual(checkImageFreshness(svgToPng(svg,{scale:2}),diagram,options),fresh);
  assert.equal(checkImageFreshness(svg,diagram,options).reason,'render-options-changed');
  assert.equal(checkImageFreshness(svgToPng(svg,{scale:2}),diagram,{...options,scale:1}).reason,'render-options-changed');
  const usual = await attach(diagram);
  assert.deepEqual(checkImageFreshness(usual,diagram,{scale:3}),fresh);
});

test('source hashes normalize BOM and newlines but detect an interior passive edit', async () => {
  const svg = await attach(diagram + '\n');
  assert.deepEqual(checkImageFreshness(svg,'\uFEFF'+diagram.replaceAll('\n','\r\n')+'\r\n'),fresh);
  const changed = diagram.replace('\n','\n\' Revised note\n');
  assert.equal(checkImageFreshness(svg,changed).reason,'source-changed');
  assert.equal(checkImageFreshness(svg,diagram.replace('Recorded','Cancelled')).reason,'model-changed');
  assert.deepEqual(checkImageFreshness(svg,JSON.parse(JSON.stringify(parseText(diagram)))),fresh);
});

test('comparison reports missing, malformed, detached and unstamped legacy metadata', async () => {
  const current=createRenderFingerprint(diagram);
  assert.deepEqual(checkRenderFingerprint(await renderSvg(diagram),current),{fresh:false,reason:'metadata-missing'});
  const legacy=await renderSvg(diagram,{metadata:true});
  assert.deepEqual(checkRenderFingerprint(legacy,current),{fresh:false,reason:'render-unverified',sourceMatches:true});
  assert.equal(checkRenderFingerprint(legacy.replace('deflate-base64','broken'),current).diagnostic.code,'metadata-unsupported');
  const altered=extractDiagramMetadata(legacy);
  altered.model={type:'different'};
  const forged=withSvgMetadata(legacy,{...altered,renderFingerprint:current});
  assert.equal(checkRenderFingerprint(forged,current).reason,'metadata-invalid');
  assert.throws(()=>withRenderFingerprint(forged,current),/matching Inkstick model/);
});

test('calculated build and selected page or document changes have distinct outcomes', async () => {
  const model=parseText(diagram);
  const options={page:2,document:{id:'document-2',sourceId:'pickup',number:2,count:3}};
  const current=createRenderFingerprint(model,options);
  assert.equal(current.document,'id:pickup');
  const svg=await attach(model,options);
  assert.equal(checkRenderFingerprint(svg,{...current,page:3}).reason,'render-options-changed');
  assert.equal(checkRenderFingerprint(svg,{...current,document:'name:other'}).reason,'render-options-changed');
  const alternate=(current.engine[0]==='f'?'e':'f')+current.engine.slice(1);
  assert.equal(checkRenderFingerprint(svg,{...current,engine:alternate}).reason,'engine-changed');
  assert.equal(checkRenderFingerprint(svg,{...current,cachePolicy:'live'}).reason,'live-view');
});

test('each named scope compares independently while sharing the original packet receipt', async () => {
  const packet='@startuml(id=first)\nclass Ticket\n@enduml\n@startuml(id=second)\nclass Locker\n@enduml';
  const a=parseDocumentSet(packet).documents.map(row=>row.diagram);
  const b=parseDocumentSet(packet.replace('class Locker','class Record')).documents.map(row=>row.diagram);
  const first=await attach(a[0]);
  const second=await attach(a[1]);
  assert.deepEqual(checkImageFreshness(first,b[0]),fresh);
  assert.equal(checkImageFreshness(second,b[1]).reason,'model-changed');
  assert.equal(extractDiagramMetadata(first).source,packet);
});

test('already expanded module snapshots reuse context and compare consumed include changes', async () => {
  const source='!include module.ink\nclass Locker';
  let loads=0;
  const before=createMemoryIncludeResolver({'module.ink':'class Ticket'});
  const compiled=parseText(source,{include:request=>{loads++;return before(request);}});
  const svg=await attach(compiled);
  assert.deepEqual(checkImageFreshness(svg,compiled),fresh);
  assert.equal(loads,1);
  const same=createMemoryIncludeResolver({'module.ink':'class Ticket\n'});
  assert.deepEqual(checkImageFreshness(svg,source,{preprocess:{include:same}}),fresh);
  const changed=createMemoryIncludeResolver({'module.ink':'class Record'});
  assert.equal(checkImageFreshness(svg,source,{preprocess:{include:changed}}).reason,'model-changed');
});
