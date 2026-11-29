import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileText, compileTextAsync, createMemoryIncludeResolver,
  extractDiagramMetadata, parseText, rendererNames, renderSvg, validate,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const view = (...lines) => rows('@startuml', ...lines, '@enduml');
const compile = (source, options) => {
  const result = compileText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result;
};

test('lowers page paint alone and uses the first style command as source origin', () => {
  const result = compile(view('', '  skinparam backgroundColor #d0ebff', ''), { sourceName: 'canvas.ink' });
  assert.equal(result.input.emptyView, true);
  assert.equal(result.input.styleRules[0].style.background, '#d0ebff');
  assert.deepEqual(result.sourceMap.emptyView, { file: 'canvas.ink', line: 3, column: 3 });
});

test('keeps CSS and legacy block presentation with no synthetic nodes', () => {
  const legacy = parseText(view('skinparam {', '  BackgroundColor Ivory', '  DiagramBorderThickness 3', '}'));
  assert.equal(legacy.emptyView, true);
  assert.deepEqual(legacy.participants, []);
  assert.deepEqual(legacy.events, []);
  const css = compile(view('<style>', 'root { BackgroundColor White; }', '</style>'));
  assert.equal(css.input.emptyView, true);
  assert.deepEqual(css.sourceMap.emptyView, { line: 2, column: 1 });
});

test('collects an empty style block as explicit presentation', () => {
  const result = compile(view('<style>', '</style>'));
  assert.equal(result.input.emptyView, true);
  assert.deepEqual(result.sourceMap.emptyView, { line: 2, column: 1 });
});

test('keeps output scale and density as presentation on an empty canvas', () => {
  const result = parseText(view('scale 150 width', 'skinparam dpi 192'));
  assert.equal(result.emptyView, true);
  assert.deepEqual(result.exportOptions, { scale: { width: 150 }, dpi: 192 });
});

test('keeps the located Sequence page grid compatibility warning', () => {
  const result = compile(view('page 2x3'));
  assert.equal(result.input.emptyView, true);
  assert.equal(result.input.exportOptions, undefined);
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
  assert.equal(result.diagnostics[0].location.line, 2);
});

test('validates styles and dimensions before lowering an empty canvas', () => {
  const attempts = [view('<style>', 'root { BackgroundColor White; }'), view('scale banana')];
  for (const source of attempts) {
    const malformed = compileText(source);
    assert.equal(malformed.ok, false);
    assert.equal(malformed.diagnostics[0].code, 'text-syntax');
  }
});

test('keeps rendered title and mainframe authorship independent of pure presentation', () => {
  for (const heading of ['title Dispatch', 'mainframe Dispatch']) {
    const result = parseText(view('skinparam backgroundColor White', heading));
    assert.equal(result.emptyView, undefined);
    assert.equal(result.title || result.mainframe.label, 'Dispatch');
  }
});

test('keeps ignore-newpage and unwrapped presentation from asserting an empty view', () => {
  assert.equal(compile(view('skinparam backgroundColor White', 'ignore newpage')).input.emptyView, undefined);
  assert.equal(compile('skinparam backgroundColor White').input.emptyView, undefined);
  assert.equal(validate('skinparam backgroundColor White').ok, false);
});

test('does not turn unsupported controls or populated source into an empty view', () => {
  assert.equal(compileText(view('scale 2', 'autonumber invalid arguments')).ok, false);
  const active = parseText(view('scale 2', 'activate Register'));
  assert.equal(active.emptyView, undefined);
  assert.deepEqual(active.events, [{ type: 'activate', participant: 'Register' }]);
  const filled = parseText(view('scale 2', 'A -> B : Prepared'));
  assert.equal(filled.emptyView, undefined);
  assert.equal(filled.events[0].label, 'Prepared');
});

test('anchors imported presentation to its prepared definition with an import trace', () => {
  const source = rows('@startdef(id=TOP)', '  skinparam backgroundColor White', '@enddef', view('!includedef TOP'));
  const result = compileDocumentSet(source, { sourceName: 'bounds.ink' });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.documents[1].diagram.emptyView, true);
  assert.deepEqual(result.sourceMap['documents.1.diagram.emptyView'], {
    file: 'bounds.ink', line: 2, column: 3, expansionTrace: [{ file: 'bounds.ink', line: 5, column: 1 }],
  });
});

test('anchors asynchronously supplied style to its own source and caller', async () => {
  const resolver = createMemoryIncludeResolver({ 'style.ink': '  skinparam backgroundColor White' });
  const result = await compileTextAsync(view('!include style.ink'), {
    sourceName: 'body.ink', include: async request => resolver(request),
  });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.input.emptyView, true);
  assert.deepEqual(result.sourceMap.emptyView, {
    file: 'style.ink', line: 1, column: 3, expansionTrace: [{ file: 'body.ink', line: 2, column: 1 }],
  });
});

test('draws styled empty SVG with the same canonical model in both renderers', async () => {
  const source = view('skinparam backgroundColor #d0ebff');
  for (const renderer of rendererNames) {
    const svg = await renderSvg(source, { renderer, metadata: true });
    assert.match(svg, /#d0ebff/);
    assert.deepEqual(extractDiagramMetadata(svg).model, parseText(source));
  }
});
