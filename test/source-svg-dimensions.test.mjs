import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  compileDocumentSet, compileText, compileTextAsync, createMemoryIncludeResolver, extractDiagramMetadata,
  rendererNames, renderPages, renderSvg,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const uml = (...lines) => rows('@startuml', ...lines, '@enduml');
const dimension = 'exportOptions.svg.dimensionStyle';
const svg = (compilation) => compilation.input.exportOptions?.svg;
const root = (source) => new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;

function compile(source, options) {
  const result = compileText(source, options);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  return result;
}

test('reads a case-insensitive graphic parameter and records the exact value position', () => {
  const result = compile(uml('  SkInPaRaM SVGDimensionStyle FALSE', 'class Desk'), { sourceName:'desk.ink' });
  assert.deepEqual(svg(result), { dimensionStyle:false });
  assert.deepEqual(result.sourceMap[dimension], { file:'desk.ink', line:2, column:31 });
});

test('the last global declaration supplies the value and location', () => {
  const result = compile(rows('skinparamLocked svgDimensionStyle false', 'class Desk', 'skinparam svgDimensionStyle true'));
  assert.equal(svg(result).dimensionStyle, true);
  assert.deepEqual(result.sourceMap[dimension], { line:3, column:29 });
});

test('warns on quoted and nonboolean values while retaining the fixed native fallback', () => {
  for (const value of ['"false"', 'unset', 'false extra', '<<Draft>> false']) {
    const result = compile(rows('skinparam svgDimensionStyle ' + value, 'class Desk'));
    assert.equal(svg(result).dimensionStyle, true);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.match(result.diagnostics[0].message, /native true fallback/);
    assert.equal(result.diagnostics[0].location.column, 29);
  }
});

test('qualifiers leave a preceding global value and its location intact', () => {
  const result = compile(rows('skinparam svgDimensionStyle false', 'skinparam svgDimensionStyle<<Draft>> true', 'class Desk'));
  assert.equal(svg(result).dimensionStyle, false);
  assert.equal(result.sourceMap[dimension].line, 1);
  assert.match(result.diagnostics[0].message, /Stereotype-qualified/);
  assert.equal(result.diagnostics[0].location.line, 2);
});

test('grouped and flat settings contribute to the same ordered export settings', () => {
  const result = compile(rows('skinparam svgDimensionStyle true', 'skinparam {', '  BackgroundColor white',
    '  SvgDimensionStyle False', '}', 'class Desk'));
  assert.deepEqual(svg(result), { dimensionStyle:false });
  assert.deepEqual(result.sourceMap[dimension], { line:4, column:21 });
  assert.equal(result.input.styleRules.length, 1);
});

test('joins named SVG prefixes in legacy blocks and respects group qualifiers', () => {
  const result = compile(rows('skinparam SVG {', '  DimensionStyle false', '}',
    'skinparam SvgDimension<<Draft>> {', '  style true', '}', 'class Desk'));
  assert.equal(svg(result).dimensionStyle, false);
  assert.equal(result.sourceMap[dimension].line, 2);
  assert.match(result.diagnostics[0].message, /Stereotype-qualified/);
});

test('keeps scanning after a nested SVG block, preserving last write semantics', () => {
  const result = compile(rows('skinparam {', '  svg {', '    dimension {', '      style false', '    }', '  }',
    '  svgDimensionStyle true', '}', 'start', ':Inspect parcel;', 'stop'));
  assert.equal(result.input.type, 'activity');
  assert.equal(svg(result).dimensionStyle, true);
  assert.equal(result.sourceMap[dimension].line, 7);
});

test('reports missing flat values, malformed group entries and locked blocks as syntax errors', () => {
  for (const [source, line, message] of [
    [rows('skinparam svgDimensionStyle', 'class Desk'), 1, /needs a value/],
    [rows('skinparam {', '  svgDimensionStyle', '}', 'class Desk'), 2, /Malformed skinparam block property/],
    [rows('skinparamLocked svg {', '  dimensionStyle false', '}', 'class Desk'), 1, /single property/],
  ]) {
    const result = compileText(source);
    assert.equal(result.ok, false);
    const diagnostic = result.diagnostics.at(-1);
    assert.equal(diagnostic.code, 'text-syntax');
    assert.equal(diagnostic.location.line, line);
    assert.match(diagnostic.message, message);
  }
});

test('preserves compatible page sizing and accessible alternatives on the same model', () => {
  const result = compile(uml('skinparam svgDimensionStyle false', 'scale 2', 'skinparam dpi 144',
    'page 2x1', '!option svgTitle "Accessible desk"', 'class Desk'));
  assert.deepEqual(result.input.exportOptions, { scale:2, dpi:144, pages:{columns:2, rows:1},
    svg:{dimensionStyle:false, title:'Accessible desk'} });
});

test('does not interpret skin parameters inside classifier and annotation bodies', () => {
  const result = compile(uml('title', 'skinparam svgDimensionStyle false', 'end title', 'class Desk {',
    '  skinparam svgDimensionStyle false', '}'));
  assert.equal(svg(result), undefined);
  assert.equal(result.input.title, 'skinparam svgDimensionStyle false');
  assert.deepEqual(result.input.nodes[0].attributes, ['skinparam svgDimensionStyle false']);
});

test('preserves warning spans through an asynchronously resolved include', async () => {
  const include = createMemoryIncludeResolver({ 'drawing/settings.ink':'  skinparam SVGDimensionStyle invalid' });
  const result = await compileTextAsync(uml('!include settings.ink', 'class Desk'), {
    sourceName:'drawing/desk.ink', include:async request=>include(request),
  });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(svg(result).dimensionStyle, true);
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.sourceLine, '  skinparam SVGDimensionStyle invalid');
  assert.deepEqual(diagnostic.location, {
    file:'drawing/settings.ink', line:1, column:31, expansionTrace:[{file:'drawing/desk.ink', line:2, column:1}],
  });
});

test('composes configured settings before local ones and retains physical configuration origins', () => {
  const configurations = [{id:'settings.cfg',source:'skinparam svgDimensionStyle false'}];
  const configured = compile('class Desk', { configurations });
  assert.equal(svg(configured).dimensionStyle, false);
  assert.deepEqual(configured.sourceMap[dimension], { file:'settings.cfg', line:1, column:29 });
  const local = compile(rows('skinparam svgDimensionStyle true', 'class Desk'), { configurations, sourceName:'desk.ink' });
  assert.equal(svg(local).dimensionStyle, true);
  assert.equal(local.sourceMap[dimension].file, 'desk.ink');
});

test('applies only the originating structural page and isolates envelope settings', () => {
  const source = rows(uml('skinparam {','  svg {','    DimensionStyle false','  }','}',
    'class Desk', 'newpage', 'class Truck'), uml('class Parcel'));
  const result = compileDocumentSet(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.documents.map(row=>row.diagram.exportOptions?.svg?.dimensionStyle), [false, undefined, undefined]);
  assert.equal(result.sourceMap['documents.0.diagram.' + dimension].line, 4);
});

test('keeps logical Sequence pages in the same responsive model and admits a present empty view', async () => {
  const source = uml('participant Sender', 'Sender -> Receiver : Dispatch', 'newpage Receipt',
    'skinparam svgDimensionStyle false', 'Receiver --> Sender : Received');
  const pages = await renderPages(source, { metadata:false });
  assert.equal(pages.length, 2);
  for (const page of pages) assert.equal(root(page.svg).hasAttribute('width'), false);
  const blank = compile(uml('skinparam svgDimensionStyle false'));
  assert.equal(blank.input.emptyView, true);
  assert.equal(svg(blank).dimensionStyle, false);
});

test('uses the same global export parameter for State and Timing diagrams', () => {
  for (const [type, lines] of [['state', ['state Idle','[*] --> Idle']],
    ['timing', ['robust Signal','@0','Signal is ready','@2']]]) {
    const result = compile(uml('skinparam svgDimensionStyle false', ...lines));
    assert.equal(result.input.type, type);
    assert.equal(svg(result).dimensionStyle, false);
  }
});

test('renders the runnable source example with measured density in both styles', async () => {
  const source = await readFile(new URL('../examples/svg-responsive.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const picture = await renderSvg(source, { renderer, metadata:true });
    const element = root(picture);
    assert.equal(element.hasAttribute('width'), false);
    assert.equal(element.getAttribute('data-export-dpi'), '144');
    assert.ok(Number(element.getAttribute('data-export-width')) > 0);
    assert.equal(element.getElementsByTagName('desc')[0].textContent, 'Station packs a parcel for shipment');
    assert.equal(extractDiagramMetadata(picture).model.exportOptions.svg.dimensionStyle, false);
  }
});
