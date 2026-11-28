import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { extractDiagramMetadata, fontFace, fontFamily, renderSvg, rendererNames } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const sample = await readFile(new URL('./fixtures/fonts/sample-catalog.otf',import.meta.url));
const fonts = {Catalogue:fontFamily([sample],{license:'Catalog source font sample.'})};
const family = fontExportName(fontFace(sample));
const authored = '<font:Catalogue>Ri</font>';
const source = 'class "'+authored+'" as Shelf';
const client = new Client({name:'font-wire-check',version:'1.0.0'});
before(async () => {
  await client.connect(new StdioClientTransport({
    command:process.execPath,
    args:[fileURLToPath(new URL('../dist/mcp-cli.js',import.meta.url))],
    stderr:'pipe',
  }));
});
after(async () => client.close());

const ask = (name,args={}) => client.callTool({name,arguments:args});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function resource(response, mime) {
  assert.ok(!response.isError,JSON.stringify(response.structuredContent));
  const entry = response.content.find(node=>node.type==='resource'&&node.resource.mimeType===mime);
  assert.ok(entry,'Expected '+mime);
  return Buffer.from(entry.resource.blob,'base64');
}
const svg = (response) => resource(response,'image/svg+xml').toString();
const rendering = (diagram,settings={}) => ask('inkstick_render',{diagram,preprocess:{fonts},format:'svg',...settings});

test('publishes font snapshot input properties for live validation and render tools', async () => {
  const discovery = await client.listTools();
  for (const name of ['inkstick_validate','inkstick_render']) {
    const tool = discovery.tools.find(row=>row.name===name);
    assert.match(tool.description,/preprocess\.fonts/);
    assert.match(JSON.stringify(tool.inputSchema),/"fonts".*"Fonts"/);
  }
});

test('advertises bounded font formats and limits in notation discovery', async () => {
  const result = await ask('inkstick_notations');
  const inputs = result.structuredContent.preprocessing.fonts;
  assert.equal(inputs.mcp,'preprocess.fonts');
  assert.deepEqual(inputs.formats,['static TTF','OpenType CFF OTF']);
  assert.deepEqual(inputs.limits,{families:64,faceBytes:16_000_000,totalBytes:64_000_000,facesPerFamily:18});
});

test('validates captured source font requests in the live tool', async () => {
  const result = await ask('inkstick_validate',{diagram:source,preprocess:{fonts}});
  assert.deepEqual(result.structuredContent,{ok:true,diagnostics:[]});
});

test('matches direct SDK SVG bytes for captured fonts in both drawing styles', async () => {
  for(const renderer of rendererNames) {
    const expected = await renderSvg(source,{renderer,metadata:false,preprocess:{fonts}});
    const actual = svg(await rendering(source,{renderer,metadata:false}));
    assert.equal(digest(actual),digest(expected));
    assert.ok(actual.includes('font-family="'+family+'"'));
  }
});

test('retains supplied fonts when compiling an in-memory included module', async () => {
  const result = await rendering('!include review.ink',{preprocess:{fonts,modules:{'review.ink':source}}});
  assert.ok(svg(result).includes('font-family="'+family+'"'));
});

test('shares source font resources with captured configuration values', async () => {
  const result = await rendering('class "<font:$family>Ri</font>" as Shelf',{
    preprocess:{fonts,configurations:[{id:'setup.cfg',source:'!$family="Catalogue"'}]},
  });
  assert.ok(svg(result).includes('font-family="'+family+'"'));
});

test('returns a PDF resource with the captured CFF subset and its notice attachment', async () => {
  const result = await rendering(source,{format:'pdf'});
  const pdf = resource(result,'application/pdf').toString('latin1');
  assert.match(pdf,/\/FontFile3/);
  assert.ok(pdf.includes(family));
  assert.match(pdf,/inkstick-registered-font-notices\.txt/);
});

test('preserves captured canonical bytes and the authored label through the SVG metadata option', async () => {
  const data = extractDiagramMetadata(svg(await rendering(source,{metadata:true})));
  assert.equal(data.source,source);
  assert.equal(data.model.nodes[0].label,authored);
  assert.deepEqual(data.model.fonts,fonts);
});

test('returns an input error for malformed Base64 in a captured face', async () => {
  const setup = {fonts:{Catalogue:{faces:[{data:'Bad bytes'}]}}};
  const result = await ask('inkstick_validate',{diagram:source,preprocess:setup});
  assert.ok(result.isError);
  assert.match(JSON.stringify(result.content),/Base64/);
});

test('requires font data in the request and refuses a file-name placeholder', async () => {
  const setup = {fonts:{Catalogue:{faces:[{path:'typeface.otf'}]}}};
  const result = await ask('inkstick_render',{diagram:source,preprocess:setup,format:'svg'});
  assert.ok(result.isError);
  assert.match(JSON.stringify(result.content),/(?:data|path)/);
});

test('reports fallback with a physical location when the named face is unavailable', async () => {
  const result = await ask('inkstick_validate',{diagram:source,preprocess:{sourceName:'request.ink'}});
  assert.equal(result.structuredContent.ok,true);
  const [fallback] = result.structuredContent.diagnostics;
  assert.equal(fallback.code,'font-fallback');
  assert.deepEqual(fallback.location,{file:'request.ink',line:1,column:8});
});

test('selects one named document with its captured font snapshot', async () => {
  const packet = '@startuml(id=BOOK)\n'+source+'\n@enduml\n@startuml(id=INDEX)\nclass Index\n@enduml';
  const result = await rendering(packet,{document:'BOOK',metadata:true});
  const image = svg(result);
  assert.ok(image.includes('font-family="'+family+'"'));
  assert.deepEqual(extractDiagramMetadata(image).model.fonts,fonts);
  assert.equal(extractDiagramMetadata(image).document.sourceId,'BOOK');
});
