import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  SvgExportOptionsSchema, compileDocumentSet, compileText, diagram, extractDiagramMetadata, rendererNames,
  render, renderPages, renderSvg, svgPdfViewport, svgToPng,
} from '../dist/index.js';

const rows = (...lines) => lines.join('\n');
const show = (options) => diagram('class', options).class('Desk').class('Courier').associate('Desk','Courier').build();
const attr = 'data-inkstick-hover';
const locationPath = 'exportOptions.svg.hoverColor';
const root = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const hoverSheet = (element) => Array.from(element.getElementsByTagName('style')).find(style => style.hasAttribute('data-inkstick-hover-style'));

function compile(source, options) {
  const result = compileText(source, options);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  return result;
}

test('validates hover colors in the canonical common export schema', () => {
  for (const hoverColor of ['green', 'transparent', '#c', '#AbC', '#123456', '#12345680'])
    assert.equal(SvgExportOptionsSchema.safeParse({hoverColor}).success, true);
  for (const hoverColor of [1, 'GREEN', 'url(#paint)', 'red}</style>'])
    assert.equal(SvgExportOptionsSchema.safeParse({hoverColor}).success, false);
});

test('attaches the color to the SVG root and scopes CSS to visible strokes', async () => {
  const picture = root(await renderSvg(show({exportOptions:{svg:{hoverColor:'green'}}})));
  assert.equal(picture.getAttribute(attr), '#008000');
  const css = hoverSheet(picture).textContent;
  assert.match(css, /svg\[data-inkstick-hover="#008000"\] path\[stroke\]/);
  assert.match(css, /:not\(\[stroke="none"\]\):not\(\[stroke="transparent"\]\):hover/);
  assert.match(css, /a:focus-visible path\[stroke\]/);
  assert.match(css, /\{stroke:#008000\}$/);
  assert.equal(picture.getElementsByTagName('script').length, 0);
  assert.equal(picture.getAttribute('role'), 'img');
});

test('leaves ordinary SVGs and global stylesheet selection unchanged by default', async () => {
  const first = await renderSvg(show());
  const second = await renderSvg(show({exportOptions:{svg:{}}}));
  assert.equal(first, second);
  assert.equal(root(first).hasAttribute(attr), false);
  assert.equal(hoverSheet(root(first)), undefined);
});

test('preserves seeded geometry, normal path paint, print and exact PNG output', async () => {
  const input = show({seed:39});
  for (const renderer of rendererNames) {
    const normal = await render(input,{renderer});
    const highlighted = await render({...input,exportOptions:{svg:{hoverColor:'#125080bb'}}},{renderer});
    assert.deepEqual(highlighted.layout, normal.layout);
    assert.equal(highlighted.svg.replace(/ data-inkstick-hover="#125080bb"/, '')
      .replace(/<style data-inkstick-hover-style="true">[^<]*<\/style>/, ''), normal.svg);
    assert.deepEqual(svgToPng(highlighted.svg), svgToPng(normal.svg));
    assert.deepEqual(svgPdfViewport(highlighted.svg), svgPdfViewport(normal.svg));
  }
});

test('records a case-insensitive source name and exact physical color position', () => {
  const result = compile(rows('  SkInPaRaM PathHoverColor GREEN','class Desk'),{sourceName:'hover.ink'});
  assert.equal(result.input.exportOptions.svg.hoverColor, '#008000');
  assert.deepEqual(result.sourceMap[locationPath], {file:'hover.ink',line:1,column:28});
});

test('normalizes shorthand, alpha, and named source paints', () => {
  for (const [value, expected] of [['#BcA','#BBccAA'], ['#C','#CCCCCC'], ['#120064AB','#120064AB'],
    ['#green','#008000'], ['transparent','#00000000']]) {
    const result = compile(rows('skinparam pathHoverColor '+value, 'class Desk'));
    assert.equal(result.input.exportOptions.svg.hoverColor, expected);
    assert.deepEqual(result.diagnostics, []);
  }
});

test('uses native white on invalid paint and keeps the original warning token', () => {
  const result = compile(rows('skinparam pathHoverColor green', 'skinparam pathHoverColor "red"', 'class Desk'));
  assert.equal(result.input.exportOptions.svg.hoverColor, '#ffffff');
  assert.equal(result.diagnostics[0].code,'text-style-noop');
  assert.equal(result.diagnostics[0].path,'exportOptions.svg');
  assert.deepEqual(result.diagnostics[0].location,{line:2,column:26});
  assert.match(result.diagnostics[0].message,/uses the native white fallback/);
});

test('keeps qualified paint from changing the global SVG export', () => {
  const result = compile(rows('skinparamLocked pathHoverColor green','skinparam pathHoverColor<<Internal>> red','class Desk'));
  assert.equal(result.input.exportOptions.svg.hoverColor, '#008000');
  assert.deepEqual(result.sourceMap[locationPath], {line:1,column:32});
  assert.match(result.diagnostics[0].message,/Stereotype-qualified/);
});

test('joins grouped paths and preserves interactions with the dimension field', () => {
  const result = compile(rows('skinparam {','  path {','    HoverColor red','  }','  svgDimensionStyle false','}',
    'skinparam PathHover {','  color green','}','class Desk'));
  assert.deepEqual(result.input.exportOptions.svg,{hoverColor:'#008000',dimensionStyle:false});
  assert.deepEqual(result.sourceMap[locationPath],{line:8,column:9});
});

test('keeps classifier and title-body spellings in the displayed text', () => {
  const parameter = 'skinparam pathHoverColor white';
  const result = compile(rows('title',parameter,'end title','class Desk {',parameter,'}'));
  assert.equal(result.input.exportOptions,undefined);
  assert.equal(result.input.title,parameter);
  assert.deepEqual(result.input.nodes[0].attributes,[parameter]);
});

test('inherits no hover setting across structural pages or separate envelopes', () => {
  const source = rows('@startuml','skinparam pathHoverColor red','class Desk','newpage','class Courier','@enduml',
    '@startuml','skinparam pathHoverColor green','class Receipt','@enduml');
  const result = compileDocumentSet(source);
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.documents.map(row=>row.diagram.exportOptions?.svg?.hoverColor),['#ff0000',undefined,'#008000']);
});

test('includes scoped paint in a nested physical page without changing PNG tiles', async () => {
  const options = {pages:{columns:2,rows:1}};
  const before = await renderPages(show({exportOptions:options}));
  const painted = await renderPages(show({exportOptions:{...options,svg:{hoverColor:'green'}}}));
  assert.equal(painted.length,2);
  for (const [index,page] of painted.entries()) {
    const element = root(page.svg);
    assert.equal(element.hasAttribute(attr),false);
    assert.equal(element.getElementsByTagName('svg')[0].getAttribute(attr),'#008000');
    assert.deepEqual(svgToPng(page.svg),svgToPng(before[index].svg));
  }
});

test('uses the same paint in each measured logical Sequence page', async () => {
  const source = rows('skinparam pathHoverColor blue','Desk -> Courier : Ship','newpage','Courier --> Desk : Ready');
  const pages = await renderPages(source);
  assert.equal(pages.length,2);
  for (const page of pages) assert.equal(root(page.svg).getAttribute(attr),'#0000ff');
});

test('renders and round trips the documented source in both drawing styles', async () => {
  const source = await readFile(new URL('../examples/svg-hover.ink', import.meta.url),'utf8');
  for (const renderer of rendererNames) {
    const image = await renderSvg(source,{renderer,metadata:true});
    assert.equal(root(image).getAttribute(attr),'#8358a6');
    assert.equal(extractDiagramMetadata(image).model.exportOptions.svg.hoverColor,'#8358a6');
  }
});
