import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  compileDocumentSet, createRenderFingerprint, extractDiagramMetadata, parseDocumentSet, parseText,
  preprocessingCapabilities, rendererNames, renderDocuments, renderSvg, withRenderFingerprint,
} from '../dist/index.js';

const entry = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'source-configurations-test', version: '1' });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], stderr: 'pipe' })));
after(() => client.close());
const call = (name, args) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const view = content => `@startuml\n${content}\n@enduml`;
const snapshots = (source, id = 'settings/local.cfg') => [{ id, source }];
const svg = result => {
  assert.equal(result.isError, undefined, JSON.stringify(result.structuredContent));
  const block = result.content.find(item => item.type === 'resource' && item.resource.mimeType === 'image/svg+xml');
  assert.ok(block, JSON.stringify(result.structuredContent));
  return Buffer.from(block.resource.blob, 'base64').toString();
};

test('advertises configuration snapshots and their limits through source discovery', async () => {
  const result = await call('notations', {});
  const capability = result.structuredContent.preprocessing.configurations;
  assert.deepEqual(capability, preprocessingCapabilities.configurations);
  assert.equal(capability.mcp, 'preprocess.configurations');
  assert.equal(capability.limits.fragments, 1000);
});

test('validates root instructions with values from ordered configurations', async () => {
  const result = await call('validate', { diagram: view('!assert $value==5\nclass Main'), preprocess: {
    configurations: [{ id:'set.cfg', source:'!$value=2' }, { id:'add.cfg', source:'!$value=$value+3' }],
  } });
  assert.equal(result.structuredContent.ok, true, JSON.stringify(result.structuredContent));
});

test('matches SDK SVG for a configured diagram in both styles', async () => {
  const diagram = view('A -> B : $label');
  const preprocess = { configurations: snapshots('!$label="Prepared"\nskinparam backgroundColor #d0ebff') };
  for (const renderer of rendererNames) {
    const result = await call('render', { diagram, preprocess, renderer, format: 'svg', metadata: true });
    const bytes = svg(result);
    assert.equal(bytes, await renderSvg(diagram, { renderer, preprocess, metadata: true }));
    assert.deepEqual(extractDiagramMetadata(bytes).model, parseText(diagram, preprocess));
  }
});

test('selects named configuration documents from an originally unclosed envelope', async () => {
  const diagram = '@startuml\nclass Hidden';
  const preprocess = { configurations: snapshots(
    '@startuml(id=FIRST) summary\nclass Available\n@enduml\n@startuml(id=NEXT) review\nA -> B : Review\n@enduml',
  ) };
  const compiled = compileDocumentSet(diagram, preprocess);
  assert.equal(compiled.ok, true);
  const [expected] = await renderDocuments(compiled.input, { document:'NEXT', metadata:true, format:'svg' });
  const response = await call('render', { diagram, preprocess, document:'NEXT', metadata:true, format:'svg' });
  assert.equal(svg(response), expected.svg);
  assert.equal(extractDiagramMetadata(expected.svg).document.sourceId, 'NEXT');
});

test('captures a definition from a configuration and imports it into a later view', async () => {
  const diagram = view('class Hidden');
  const preprocess = { configurations: snapshots('@startdef(id=SET)\nclass Prepared\n@enddef\n' +
    '@startuml(id=VIEW) review\n!includedef SET\n@enduml') };
  const result = await call('render', { diagram, preprocess, document:'VIEW', metadata:true, format:'svg' });
  assert.deepEqual(extractDiagramMetadata(svg(result)).model.nodes.map(node=>node.id), ['Prepared']);
});

test('uses the root directory to resolve supplied configuration modules', async () => {
  const diagram = view('class Root');
  const preprocess = { sourceName:'diagrams/main.ink', configurations:snapshots('!include module.ink'),
    modules:{'diagrams/module.ink':'class Correct', 'settings/module.ink':'class Wrong'} };
  const result = await call('render', { diagram, preprocess, format:'svg', metadata:true });
  assert.deepEqual(extractDiagramMetadata(svg(result)).model.nodes.map(node=>node.id), ['Correct', 'Root']);
});

test('retains located configuration failures and completed source logs', async () => {
  const preprocess = { sourceName:'draft.ink', configurations:snapshots('!log earlier\n!assert 0 : "blocked"') };
  const result = await call('validate', { diagram:'class Main', preprocess });
  const value = result.structuredContent;
  assert.equal(value.ok, false);
  assert.deepEqual(value.logs.map(row=>row.text), ['earlier']);
  assert.deepEqual(value.diagnostics[0].location, { file:'settings/local.cfg', line:2, column:1 });
  assert.equal(value.diagnostics[0].sourceLine, '!assert 0 : "blocked"');
});

test('replays configured variables independently for each source root', async () => {
  const diagram = view('A -> B : $label\n!$label="Changed"')+'\n'+view('A -> B : $label');
  const preprocess = { configurations:snapshots('!$label ?= "Initial"') };
  const result = await call('render', { diagram, preprocess, document:2, format:'svg', metadata:true });
  assert.equal(extractDiagramMetadata(svg(result)).model.events[0].label, 'Initial');
});

test('rejects conflicting snapshots of one configuration identity', async () => {
  const preprocess = { configurations:[...snapshots('class First'), ...snapshots('class Later')] };
  const result = await call('validate', { diagram: 'class Main', preprocess });
  assert.equal(result.structuredContent.ok, false);
  assert.match(result.structuredContent.diagnostics[0].message, /same source/);
  assert.equal(result.structuredContent.diagnostics[0].location.file, 'settings/local.cfg');
});

test('returns the configuration schema diagnostic for canonical JSON inputs', async () => {
  const diagram = { type:'class', nodes:[{ id:'Main', kind:'class' }] };
  const preprocess = { configurations:snapshots('class Added') };
  for (const [action, extra] of [['validate',{}],['render',{format:'svg'}],['check_freshness',{image:'<svg/>',format:'svg'}]]) {
    const result = await call(action, { diagram, preprocess, ...extra });
    const diagnostic = result.structuredContent.diagnostics[0];
    assert.equal(diagnostic.code, 'schema');
    assert.equal(diagnostic.path, 'preprocess.configurations');
  }
});

test('bounds the number of records and characters at the tool boundary', async () => {
  for (const configurations of [snapshots('x'.repeat(200001)), Array.from({length:1001},(_,index)=>({id:`${index}.cfg`,source:''}))]) {
    const result = await call('validate', { diagram:'class Main', preprocess:{ configurations } });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /configurations/);
  }
});

test('reports configured image freshness and model changes from new settings', async () => {
  const diagram = view('A -> B : $label');
  const preprocess = { configurations:snapshots('!$label="First"') };
  const result = await call('render', { diagram, preprocess, format:'svg', metadata:true });
  const image = withRenderFingerprint(svg(result), createRenderFingerprint(diagram, { preprocess, format:'svg' }));
  const args = { diagram, format:'svg', image };
  const unchanged = await call('check_freshness', { ...args, preprocess });
  assert.equal(unchanged.structuredContent.fresh, true, JSON.stringify(unchanged.structuredContent));
  const updated = await call('check_freshness', { ...args, preprocess:{ configurations:snapshots('!$label="Second"') } });
  assert.equal(updated.structuredContent.fresh, false);
});

test('uses the same explicitly selected document identity during freshness checks', async () => {
  const diagram = 'class Original';
  const preprocess = { configurations:snapshots('@startuml(id=VIEW) prepared\nclass Prepared\n@enduml') };
  const options = { diagram, preprocess, document:'VIEW', format:'svg' };
  const picture = svg(await call('render', { ...options, metadata:true }));
  const model = parseDocumentSet(diagram, preprocess).documents[0].diagram;
  const fingerprint = createRenderFingerprint(model, { format:'svg' });
  const image = withRenderFingerprint(picture, fingerprint);
  const response = await call('check_freshness', { ...options, image });
  assert.equal(response.structuredContent.fresh, true, JSON.stringify(response.structuredContent));
  const otherImage = withRenderFingerprint(picture, { ...fingerprint, document:'id:OTHER' });
  const other = await call('check_freshness', { ...options, image:otherImage });
  assert.equal(other.structuredContent.reason, 'render-options-changed');
});

test('resolves missing config modules through explicit supplied resources', async () => {
  const diagram = 'class Main';
  const configurations = snapshots('!include hidden.ink');
  const unresolved = await call('validate', { diagram, preprocess:{ configurations, modules:{} } });
  assert.equal(unresolved.structuredContent.ok, false);
  assert.match(unresolved.structuredContent.diagnostics[0].message, /hidden\.ink/);
  const resolved = await call('validate', { diagram, preprocess:{ configurations, modules:{'hidden.ink':'class Provided'} } });
  assert.equal(resolved.structuredContent.ok, true, JSON.stringify(resolved.structuredContent));
});
