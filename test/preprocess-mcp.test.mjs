import assert from 'node:assert/strict';
import { test, after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createMemoryIncludeResolver, extractDiagramMetadata, parseText, renderDocuments, renderSvg, svgToPng } from '@inkstick/core';

const client = new Client({name:'source-module-controls',version:'1.0.0'});
const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const call = (method, args) => client.callTool({name:'inkstick_'+method,arguments:args});
const modules={
  'bundle/shared.ink':'class Locker',
  'bundle/views.ink':'class Intake\nnewpage\nclass Handoff',
  'bundle/bad.ink':'class Loop\n  Loop --|> Loop',
  'bundle/selection.ink':'@startuml(id=initial)\nclass Before\n@enduml\n@startuml(id=target)\nclass After\n@enduml',
  'bundle/open.ink':'@startuml(id=public)\nclass Parcel',
};
const supplied={sourceName:'bundle/source.ink',modules};
const preprocess={sourceName:supplied.sourceName,include:createMemoryIncludeResolver(modules)};
let sandbox;

before(async () => {
  sandbox=await mkdtemp(join(tmpdir(),'inkstick-passive-mcp-'));
  await writeFile(join(sandbox,'ambient.ink'),'class Unauthorized');
  await client.connect(new StdioClientTransport({command:process.execPath,args:[executable],cwd:sandbox,stderr:'pipe'}));
});
after(async () => { await client.close(); await rm(sandbox,{recursive:true,force:true}); });

test('live MCP discovers bound include policies and validates supplied module text', async () => {
  const checked = await call('validate',{diagram:'!include shared.ink\nclass Ticket',preprocess:supplied});
  assert.deepEqual(checked.structuredContent,{ok:true,diagnostics:[]});
  const discovery=(await call('notations',{})).structuredContent.preprocessing;
  assert.ok(discovery.includes.includes('includesub'));
  assert.deepEqual(discovery.includeBehaviors,['documented','plantuml-1.2026.8']);
  assert.equal(discovery.modules.maximum,1000);
});

test('live MCP validates physical locations in a supplied module and retains its include chain', async () => {
  const checked = await call('validate',{diagram:'!include bad.ink',preprocess:supplied});
  assert.equal(checked.structuredContent.ok,false);
  const row=checked.structuredContent.diagnostics[0];
  assert.equal(row.path,'edges.0');
  assert.equal(row.code,'self-generalization');
  assert.equal(row.sourceLine,'  Loop --|> Loop');
  assert.deepEqual(row.expansionTrace,[{line:1,column:1,file:supplied.sourceName}]);
  assert.equal(row.location.file,'bundle/bad.ink');
});

test('missing modules and invalid bundle identity are refused using only supplied input', async () => {
  const ambient=await call('render',{diagram:'!include ambient.ink',format:'svg'});
  assert.equal(ambient.isError,true);
  assert.match(ambient.structuredContent.diagnostics[0].message,/requires an include resolver/);
  const bundle=await call('validate',{diagram:'!include a.ink',preprocess:{modules:{'a.ink':'class A','./a.ink':'class B'}}});
  assert.equal(bundle.structuredContent.ok,false);
  assert.equal(bundle.structuredContent.diagnostics[0].path,'preprocess.modules');
});

test('direct authored rendering uses the same SVG, source and model as the SDK', async () => {
  const diagram='!include shared.ink\nclass Ticket\nLocker -- Ticket';
  const result=await call('render',{diagram,format:'svg',metadata:true,preprocess:supplied});
  assert.equal(result.isError,undefined);
  const svg=Buffer.from(result.content[1].resource.blob,'base64').toString();
  assert.equal(svg,await renderSvg(diagram,{preprocess,metadata:true}));
  assert.deepEqual(result.structuredContent.model,parseText(diagram,preprocess));
  assert.equal(extractDiagramMetadata(svg).source,diagram);
});

test('live MCP preserves an explicit Timing display zone through its supplied modules', async () => {
  const diagram = '!include day.ink';
  const day = 'robust Overnight\nuse date format "EEE HH:mm Z"\n@2024/03/09\nOvernight is Open\n@2024/03/11';
  const runtime = { timeZone: 'America/New_York' };
  const included = { modules: { 'day.ink': day }, runtime };
  const response = await call('render', { diagram, format: 'svg', preprocess: included });
  assert.equal(response.isError, undefined);
  assert.deepEqual(response.structuredContent.model, parseText(day, { runtime }));
  const svg = Buffer.from(response.content[1].resource.blob, 'base64').toString();
  assert.match(svg, /Sun 20:00 -0400/);
});

test('MCP expands clock calls with the same injected locale and instant as the SDK', async () => {
  const diagram = 'A -> B: %now() %date("EEEE HH:mm:ss.SSS")';
  const runtime = { now: 1710064800123, locale: 'de-DE', timeZone: 'America/New_York' };
  const response = await call('render', { diagram, format: 'svg', preprocess: { runtime } });
  assert.equal(response.isError, undefined);
  assert.deepEqual(response.structuredContent.model, parseText(diagram, { runtime }));
  assert.equal(response.structuredContent.model.events[0].label, '1710064800 Sonntag 06:00:00.123');
});

test('MCP uses the supplied seed for integer sampling and preserves its diagnostics', async () => {
  const diagram = 'A -> B: %random(1, %intval("12") + 1)';
  const runtime = { seed: 91 };
  const result = await call('render', { diagram, format: 'svg', preprocess: { runtime } });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.model, parseText(diagram, { runtime }));
  const invalid = await call('validate', { diagram: 'A -> B: %random("12")', preprocess: { runtime } });
  assert.equal(invalid.structuredContent.ok, false);
  assert.match(invalid.structuredContent.diagnostics[0].message, /%intval/);
});

test('MCP keeps explicit variables and frontend version in its selected source document', async () => {
  const diagram = '!include values.ink';
  const runtime = { environment: { ROUTE: 'Evening' }, version: '1.2.3' };
  const modules = { 'values.ink': 'A -> B: %getenv("ROUTE") %version() [%getenv("PATH")]' };
  const result = await call('render', { diagram, format: 'svg', preprocess: { runtime, modules } });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.model, parseText(modules['values.ink'], { runtime }));
  assert.equal(result.structuredContent.model.events[0].label, 'Evening 1.2.3 []');
});

test('MCP lowers nested string builtins before compiling the source diagram', async () => {
  const diagram = 'A -> B: %upper(%substr("zone/locker", 0, %strpos("zone/locker", "/")))';
  const result = await call('render', { diagram, format: 'svg' });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.model, parseText(diagram));
  assert.equal(result.structuredContent.model.events[0].label, 'ZONE');
});

test('MCP inspects ordered JSON data and reports the same canonical message as the SDK', async () => {
  const diagram = '!$data = {"bay": 1, "bay": 2}\nA -> B: %size($data) %get_json_keys($data) %json_key_exists($data,"bay")';
  const answer = await call('render', { diagram, format: 'svg' });
  assert.equal(answer.isError, undefined);
  assert.deepEqual(answer.structuredContent.model, parseText(diagram));
  assert.equal(answer.structuredContent.model.events[0].label, '2 ["bay","bay"] 1');
});

test('MCP edits explicitly supplied JSON and preserves its previous values', async () => {
  const diagram = '!$update = %json_add($data,"lane","west")\n' +
    '!$revert = %json_remove($update,"lane")\nA -> B: $data.lane $update.lane $revert.lane';
  const variables = { $data: { lane: 'east' } };
  const answer = await call('render', { diagram, format: 'svg', preprocess: { variables } });
  assert.equal(answer.isError, undefined);
  assert.deepEqual(answer.structuredContent.model, parseText(diagram, { variables }));
  assert.equal(answer.structuredContent.model.events[0].label, 'east west east');
});

test('MCP distinguishes a recursive JSON patch from a whole-field merge', async () => {
  const diagram = '!$patch = {"site":{"shift":"night"}}\n!$recursive = %json_set($data,$patch)\n' +
    '!$shallow = %json_merge($data,$patch)\nA -> B: %size($recursive.site) %size($shallow.site)';
  const variables = { $data: { site: { lane: 'north', shift: 'day' } } };
  const answer = await call('render', { diagram, format: 'svg', preprocess: { variables } });
  assert.equal(answer.isError, undefined);
  assert.deepEqual(answer.structuredContent.model, parseText(diagram, { variables }));
  assert.equal(answer.structuredContent.model.events[0].label, '2 1');
});

test('MCP preserves numeric scalar evaluation and canonical controls in a rendered model', async () => {
  const diagram = 'A -> B: %hex2dec("ａ") %ord(%chr(129517)) west%chr(0)east';
  const answer = await call('render', { diagram, format: 'svg', metadata: true });
  assert.equal(answer.isError, undefined);
  assert.equal(answer.structuredContent.model.events[0].label, '10 129517 west\0east');
  const svg = Buffer.from(answer.content[1].resource.blob, 'base64').toString();
  assert.match(svg, /westeast/);
  assert.deepEqual(extractDiagramMetadata(svg).model, parseText(diagram));
});

test('MCP expands physical breaks and retains escaped function spelling', async () => {
  const diagram = 'A -> B: %percent()date(today)%breakline()B --> A: %dollar()done';
  const response = await call('render', { diagram, format: 'svg', metadata: true });
  assert.equal(response.isError, undefined);
  assert.deepEqual(response.structuredContent.model.events.map(event => event.label), ['%date(today)', '$done']);
  const svg = Buffer.from(response.content[1].resource.blob, 'base64').toString();
  assert.deepEqual(extractDiagramMetadata(svg).model, parseText(diagram));
});

test('MCP keeps display-only rows within a single message', async () => {
  const diagram = 'A -> B: More%n()detail %backslash()n';
  const response = await call('render', { diagram, format: 'svg' });
  assert.equal(response.isError, undefined);
  assert.deepEqual(response.structuredContent.model, parseText(diagram));
  assert.deepEqual(response.structuredContent.model.events.map(event => event.label), ['More\ndetail \\n']);
});

test('MCP keeps horizontal tabs in the canonical caption and draws separate runs', async () => {
  const diagram = 'A -> B: Start%tab()Checked';
  const response = await call('render', { diagram, format: 'svg', metadata: true });
  assert.equal(response.isError, undefined);
  assert.deepEqual(response.structuredContent.model, parseText(diagram));
  assert.equal(response.structuredContent.model.events[0].label, 'Start\tChecked');
  const svg = Buffer.from(response.content[1].resource.blob, 'base64').toString();
  assert.match(svg, /data-rich-run="true"[^>]*>Checked<\/text>/);
  assert.deepEqual(extractDiagramMetadata(svg).model, parseText(diagram));
});

test('MCP preserves document box and row alignments for display captions', async () => {
  const diagram = 'left header Desk%right_align()Map\nclass A';
  const response = await call('render', { diagram, format: 'svg' });
  assert.equal(response.isError, undefined);
  assert.deepEqual(response.structuredContent.model.header, {
    text: 'Desk\rMap', alignment: 'left', textAlignment: 'right',
  });
  const svg = Buffer.from(response.content[1].resource.blob, 'base64').toString();
  assert.match(svg, /text-anchor="end"[^>]*>Map<\/text>/);
});

test('MCP keeps message caption alignment and directional endpoints independent', async () => {
  const diagram = 'participant A\nparticipant B\nA <-- B: Review%right_align()Done';
  const response = await call('render', { diagram, format: 'svg' });
  assert.equal(response.isError, undefined);
  const [message] = response.structuredContent.model.events;
  assert.deepEqual([message.from, message.to, message.style.text.alignment], ['B', 'A', 'right']);
  const svg = Buffer.from(response.content[1].resource.blob, 'base64').toString();
  assert.match(svg, /text-anchor="end"[^>]*>Done<\/text>/);
});

test('MCP preserves each CombinedFragment operand caption alignment', async () => {
  const diagram = 'alt Main%right_align()Window\nA -> B: Send\nelse Wait%left_align()Here\nB --> A: Hold\nend';
  const result = await call('render', { diagram, format: 'svg' });
  assert.equal(result.isError, undefined);
  const operands = result.structuredContent.model.events[0].operands;
  assert.deepEqual(operands.map(operand => operand.style.text.alignment), ['right', 'left']);
  assert.deepEqual(result.structuredContent.model, parseText(diagram));
});

test('MCP preserves multiline document captions and literal code control spellings', async () => {
  const diagram = ['title', 'North%right_align()Gate', 'end title', 'legend', '<code>',
    'item%n()entry', '</code>', 'end legend', 'class Parcel'].join('\n');
  const result = await call('render', { diagram, format: 'svg' });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.model.title, 'North\rGate');
  assert.equal(result.structuredContent.model.legend.text, '<code>\nitem↵entry\n</code>');
  assert.deepEqual(result.structuredContent.model, parseText(diagram));
});

test('structural pages can come from a module and output selection keeps original identity', async () => {
  const source='!include views.ink';
  const first=await call('render',{diagram:source,format:'svg',preprocess:supplied});
  assert.equal(first.structuredContent.outputCount,2);
  assert.equal(first.structuredContent.model.type,'document-set');
  const [view]=await renderDocuments(source,{preprocess,format:'png',page:2,metadata:true});
  const result=await call('render',{diagram:source,format:'png',preprocess:supplied,page:2,metadata:true});
  assert.equal(result.isError,undefined);
  const png=Buffer.from(result.content[1].data,'base64');
  assert.deepEqual(png,svgToPng(view.svg));
  assert.deepEqual(result.structuredContent.outputs[0].sourceDocument,view.sourceDocument);
  assert.equal(extractDiagramMetadata(png).document.sourcePage.number,2);
});

test('multiple selected documents retain warning receipts and include policy', async () => {
  const diagram='@startuml(id=first)\n!include open.ink!public\n@enduml\n@startuml(id=second)\n!include selection.ink!target\n@enduml';
  const result=await call('render',{diagram,format:'svg',document:'second',preprocess:{...supplied,includeBehavior:'plantuml-1.2026.8'}});
  assert.equal(result.isError,undefined);
  const source=Buffer.from(result.content[1].resource.blob,'base64').toString();
  assert.match(source,/Before/);
  assert.doesNotMatch(source,/>After</);
  assert.ok(result.structuredContent.diagnostics.some(row=>row.code==='text-include-compatibility'));
  assert.ok(result.structuredContent.diagnostics.some(row=>row.code==='text-include-unclosed'));
});
