import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileDocumentSetAsync, compileText, compileTextAsync, createMemoryIncludeResolver,
  extractDiagramMetadata, rendererNames, renderDocuments,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const view = (body, id) => rows(id ? `@startuml(id=${id}) ${id.toLowerCase()}-view` : '@startuml', body, '@enduml');
const rootName = 'sketch/bay.ink';
const configName = 'setup/preset.cfg';
const configure = source => ({ sourceName: rootName, configurations: [{ id: configName, source }] });
const packet = (source, options) => {
  const result = compileDocumentSet(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result;
};
const entries = result => result.input.documents;
const nodes = entry => entry.diagram.nodes.map(node => node.id);

test('selects two named configuration envelopes before the original root can run', () => {
  const source = view('!assert 0 : "Discarded"\nclass Hidden');
  const options = configure(rows('!log discarded', view('class Summary', 'ONE'), view('Desk -> Depot : Stand by', 'TWO')));
  const result = packet(source, options);
  assert.deepEqual(entries(result).map(entry => [entry.sourceId, entry.outputName]), [
    ['ONE', 'one-view'], ['TWO', 'two-view'],
  ]);
  assert.deepEqual(nodes(entries(result)[0]), ['Summary']);
  assert.equal(entries(result)[1].diagram.events[0].label, 'Stand by');
  assert.equal(result.logs?.length ?? 0, 0);
  assert.equal(result.diagnostics[0].code, 'text-wrapper-discarded');
  assert.equal(result.diagnostics[0].location.file, rootName);
});

test('lets a configuration close an otherwise unclosed source envelope', () => {
  const options = configure('  class Configured\n@enduml');
  const result = compileText('@startuml\nclass After', options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.map(node => node.id), ['Configured']);
  assert.deepEqual(result.sourceMap['nodes.0'], { line: 1, column: 3, file: configName });
});

test('inserts configurations at a root that would have been discarded before an original start', () => {
  const original = rows('@startuml', 'class Earlier', view('class Later', 'LATER'));
  const result = packet(original, configure('class Added\n@enduml'));
  assert.deepEqual(entries(result).map(nodes), [['Added'], ['Added']]);
  assert.deepEqual(entries(result).map(entry => entry.sourceId), [undefined, 'LATER']);
});

test('replays complete configured programs for every original root in order', () => {
  const source = rows(view('class Hidden', 'ROOT1'), view('class HiddenToo', 'ROOT2'));
  const options = configure(rows(view('!$label ?= "Initial"\nA -> B : $label\n!$label = "Later"', 'REVIEW'),
    view('!$label ?= "Another"\nC -> D : $label', 'CLOSE')));
  const result = packet(source, options);
  assert.deepEqual(entries(result).map(entry => entry.diagram.events[0].label), ['Initial', 'Another', 'Initial', 'Another']);
  assert.deepEqual(entries(result).map(entry => entry.id), ['document-1', 'document-2', 'document-3', 'document-4']);
});

test('supplies an independent configuration envelope from an unwrapped root', () => {
  const result = compileText('class Hidden', configure(view('class Configured', 'REPLACED')));
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.nodes[0].id, 'Configured');
  assert.equal(result.sourceMap['nodes.0'].file, configName);
});

test('shows the second physical header when single-diagram compilation finds more documents', () => {
  const second = '@startuml(id=TWO) two-view';
  const configurations = configure(rows(view('class First', 'ONE'), second, 'class Second', '@enduml'));
  const result = compileText(view('class Hidden'), configurations);
  assert.equal(result.ok, false);
  const diagnostic = result.diagnostics.find(row => row.severity === 'error');
  assert.match(diagnostic.message, /2 independent UML documents/);
  assert.deepEqual(diagnostic.location, { file: configName, line: 4, column: 1 });
  assert.equal(diagnostic.sourceLine, second);
});

test('keeps wrapper errors in the configuration file that contains them', () => {
  const result = compileDocumentSet(view('class Hidden'), configure('@startgantt\n@endgantt'));
  assert.equal(result.ok, false);
  const diagnostic = result.diagnostics.find(row => row.severity === 'error');
  assert.equal(diagnostic.location.file, configName);
  assert.equal(diagnostic.sourceLine, '@startgantt');
  assert.equal(diagnostic.code, 'text-unsupported');
});

test('shares original configured physical names and definition frames', () => {
  const config = rows('@startdef(id=TOKEN)', 'class Prepared', '@enddef', view('!includedef TOKEN', 'VIEW'));
  const result = packet(view('class Hidden'), configure(config));
  assert.deepEqual(nodes(entries(result)[1]), ['Prepared']);
  assert.equal(result.sources[configName], config);
  assert.deepEqual(result.sourceMap['documents.1.diagram.nodes.0'], {
    file: configName, line: 2, column: 1, expansionTrace: [{ file: configName, line: 5, column: 1 }],
  });
});

test('keeps source path selection rooted at the original source', async () => {
  const include = createMemoryIncludeResolver({ 'sketch/module.ink': 'class FromModule' });
  const options = { ...configure(view('!include module.ink')), include: async request => include(request) };
  const result = await compileTextAsync(view('class Hidden'), options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.sourceMap['nodes.0'], {
    file: 'sketch/module.ink', line: 1, column: 1,
    expansionTrace: [{ file: configName, line: 2, column: 1 }],
  });
});

test('keeps one configuration snapshot across asynchronous independent roots', async () => {
  const source = rows(view('A -> B : $label', 'ONE'), view('A -> B : $label', 'TWO'));
  const options = configure('!include gate.ink\n!$label = "Original"');
  const result = await compileDocumentSetAsync(source, { ...options, include: async () => {
    options.configurations[0].source = '!$label = "Changed"';
    return { id: 'gate.ink', source: '!log passed gate' };
  } });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(entries(result).map(entry => entry.diagram.events[0].label), ['Original', 'Original']);
  assert.deepEqual(result.logs.map(log => log.text), ['passed gate', 'passed gate']);
});

test('composes a cross-fragment conditional into the selected configured body', () => {
  const options = { sourceName: rootName, configurations: [
    { id: 'open.cfg', source: '!if 1\nclass Before' }, { id: 'more.cfg', source: 'class During' },
  ] };
  const result = packet(view('class Last\n!endif\nclass After'), options);
  assert.deepEqual(nodes(entries(result)[0]), ['Before', 'During', 'Last', 'After']);
  assert.equal(result.sourceMap['documents.0.diagram.nodes.1'].file, 'more.cfg');
});

test('keeps structural newpage documents and one configured execution', () => {
  const options = configure('!log once\n!$name = "Prepared"');
  const result = packet(view('class $name\nnewpage\nclass After', 'PAGE'), options);
  assert.deepEqual(entries(result).map(nodes), [['Prepared'], ['After']]);
  assert.deepEqual(entries(result).map(row => [row.sourcePage.number, row.sourcePage.count]), [[1, 2], [2, 2]]);
  assert.deepEqual(result.logs.map(row => row.text), ['once']);
});

test('bounds both repeated insertion and original root counts before interpreting rows', () => {
  const excessive = Array.from({ length: 25 }, () => view('class Hidden')).join('\n');
  const failure = compileDocumentSet(excessive, configure('x'.repeat(170_000)));
  assert.equal(failure.ok, false);
  assert.equal(failure.diagnostics[0].code, 'text-unsupported');
  assert.match(failure.diagnostics[0].message, /transport budget/);
  const markers = compileDocumentSet(Array.from({ length: 1001 }, () => '@startuml\n@enduml').join('\n'), configure("' small"));
  assert.equal(markers.ok, false);
  assert.match(markers.diagnostics[0].message, /1000-root/);
});

test('shows the configuration excerpt, source log and completed prefix on failure', () => {
  const result = compileText(view('class Hidden'), configure(view('class Earlier\n!log completed\n!assert 0 : "stopped"')));
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics.at(-1).sourceLine, '!assert 0 : "stopped"');
  assert.equal(result.diagnostics.at(-1).location.file, configName);
  assert.deepEqual(result.logs.map(log => log.text), ['completed']);
  assert.match(result.preprocessed.source, /class Earlier/);
  const named = compileDocumentSet(view('class Hidden'), configure(view('!assert 0 : "stopped"', 'FAILED')));
  assert.equal(named.ok, false);
  assert.deepEqual(named.sourceMap['documents.0.sourceId'], { line: 1, column: 14, file: configName });
});

test('does not process source text outside completed configured envelopes', () => {
  const config = rows('!assert 0 : "discarded"', view('!log selected\nclass Prepared', 'VIEW'), '!assert 0 : "outside"');
  const result = packet(view('!assert 0 : "root"'), configure(config));
  assert.deepEqual(result.logs.map(log => log.text), ['selected']);
  assert.deepEqual(nodes(entries(result)[0]), ['Prepared']);
});

test('keeps original and expanded sources on named exports in both renderers', async () => {
  const original = view('class Unused');
  const settings = configure(view('class Prepared', 'VIEW'));
  const compiled = packet(original, settings);
  for (const renderer of rendererNames) {
    const [result] = await renderDocuments(compiled.input, { renderer, document: 'VIEW', metadata: true });
    const metadata = extractDiagramMetadata(result.svg);
    assert.equal(metadata.source, original);
    assert.match(metadata.expandedSource, /class Prepared/);
    assert.doesNotMatch(metadata.expandedSource, /class Unused/);
    assert.equal(metadata.document.sourceId, 'VIEW');
  }
});
