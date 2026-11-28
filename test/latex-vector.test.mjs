import assert from 'node:assert/strict';
import { test } from 'node:test';
import { render, svgToLatex, svgLatexViewport, latexMimeType, maxLatexPagePoints, extractDiagramMetadata } from '@inkstick/core';

const frame = (body, attributes = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144" ${attributes}>${body}</svg>`;
const record = (tex, key) => {
  const marker = new RegExp(`^% Inkstick-${key}-UTF8-Hex: (\\d+) bytes\n((?:% [a-f0-9]+\n)*)`, 'm').exec(tex);
  if (!marker) return undefined;
  const value = Buffer.from(marker[2].replace(/[^a-f0-9]+/g, ''), 'hex');
  assert.equal(value.length, Number(marker[1]));
  return value.toString('utf8');
};

test('TeX sizing uses authored DPI and physical big points', () => {
  const source = frame('', 'data-export-dpi="192"');
  const view = svgLatexViewport(source);
  assert.deepEqual(view, { width: 72, height: 54, svgWidth: 192, svgHeight: 144, dpi: 192, units: 'TeX big points (1/72 inch)' });
  assert.equal(maxLatexPagePoints, 14400);
  assert.equal(latexMimeType, 'application/x-tex');
  const result = svgToLatex(source);
  assert.equal(result.units, view.units);
  assert.match(result.tex, /\\pgfpathrectangle\{\\pgfpoint\{0bp\}\{0bp\}\}\{\\pgfpoint\{72bp\}\{54bp\}\}/);
  assert.match(result.tex, /\\pgfusepath\{use as bounding box\}/);
  assert.throws(() => svgLatexViewport(frame('', 'data-export-dpi="0"')), /positive finite/);
});

test('Standalone and embeddable TeX modes carry the same portable drawing', () => {
  const source = frame('<rect x="20" y="24" width="80" height="25" fill="green"/>');
  const standalone = svgToLatex(source), embedded = svgToLatex(source, { preamble: false });
  assert.match(standalone.tex, /\\documentclass\[tikz,border=0bp\]\{standalone\}/);
  assert.match(standalone.tex, /\\end\{document\}\n$/);
  assert.doesNotMatch(embedded.tex, /\\documentclass|\\end\{document\}/);
  const picture = tex => tex.match(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/)[0];
  assert.equal(picture(standalone.tex), picture(embedded.tex));
  assert.equal(standalone.pathCount, 1);
  assert.deepEqual(embedded.assets, []);
  assert.throws(() => svgToLatex(source, { preamble: 'no' }), /boolean/);
});

test('TeX cubic path stays local while the page and scope matrices carry its position', () => {
  const drawing = svgToLatex(frame('<g transform="translate(10 20)"><path d="M10 80C20 10 100 10 120 80Z" fill="none" stroke="red" stroke-width="2"/></g>'));
  assert.equal(drawing.pathCount, 1);
  assert.ok(drawing.tex.includes('\\pgftransformcm{0.75}{0}{0}{-0.75}{\\pgfpoint{0bp}{108bp}}'));
  assert.ok(drawing.tex.includes('\\pgftransformcm{1}{0}{0}{1}{\\pgfpoint{10bp}{20bp}}'));
  assert.match(drawing.tex, /\\pgfpathmoveto\{\\pgfpoint\{10bp\}\{80bp\}\}/);
  assert.match(drawing.tex, /\\pgfpathcurveto\{\\pgfpoint\{20bp\}\{10bp\}\}\{\\pgfpoint\{100bp\}\{10bp\}\}\{\\pgfpoint\{120bp\}\{80bp\}\}/);
  assert.match(drawing.tex, /\\pgfpathclose/);
  assert.match(drawing.tex, /\\pgfsetlinewidth\{2bp\}/);
});

test('TeX preserves paint order, odd dash repetition, joins and independent alpha', () => {
  const drawing = svgToLatex(frame('<path d="M20 40H135V85Z" fill="#ff000080" fill-rule="evenodd" stroke="blue" stroke-width="3" stroke-dasharray="4 2 1" stroke-dashoffset="2" stroke-linecap="square" stroke-linejoin="bevel" paint-order="stroke"/>'));
  assert.equal(drawing.pathCount, 2);
  const tex = drawing.tex;
  assert.ok(tex.indexOf('\\pgfusepath{stroke}') < tex.indexOf('\\pgfusepath{fill}'));
  assert.match(tex, /\\pgfseteorule/);
  assert.match(tex, /\\pgfsetrectcap/);
  assert.match(tex, /\\pgfsetbeveljoin/);
  assert.match(tex, /\\pgfsetfillopacity\{0\.50196078\}/);
  assert.match(tex, /\\pgfsetdash\{\{4bp\}\{2bp\}\{1bp\}\{4bp\}\{2bp\}\{1bp\}\}\{2bp\}/);
});

test('Bundled measured lettering has outlined glyphs in both styles', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const scene = await render('class "Bay Receipt" as Bay', { renderer, metadata: true });
    const drawing = svgToLatex(scene.svg);
    assert.equal(drawing.glyphCount, 'Bay Receipt'.length);
    assert.ok(drawing.pathCount > 8);
    assert.match(drawing.tex, /\\pgfpathcurveto/);
    assert.doesNotMatch(drawing.tex, /Bay Receipt/);
    assert.deepEqual(JSON.parse(record(drawing.tex, 'Metadata')), extractDiagramMetadata(scene.svg));
    assert.match(record(drawing.tex, 'Notices'), /SIL OPEN FONT LICENSE/);
  }
});

test('Authored text stays in hex comments instead of modifying executable TeX', () => {
  const title = String.raw`Notice \\input{absent} 100% & #`;
  const result = svgToLatex(frame(`<title>${title.replace('&', '&amp;')}</title><desc>Depot receipt</desc><text x="12" y="80">Bay 6 &amp; 7</text>`));
  assert.equal(record(result.tex, 'Title'), title);
  assert.equal(record(result.tex, 'Description'), 'Depot receipt');
  assert.equal(record(result.tex, 'Assets'), '[]');
  assert.doesNotMatch(result.tex, /\\input\{|Bay 6|Depot receipt/);
  assert.equal(result.glyphCount, 'Bay 6 & 7'.length);
});

test('TeX declines ambient fonts, externally loaded art and unknown paint', () => {
  assert.throws(() => svgToLatex(frame('<text x="10" y="40" font-family="Ambient">Caption</text>')), /snapshot font/);
  assert.throws(() => svgToLatex(frame('<image href="https://example.test/image.png"/>')), /must be embedded/);
  assert.throws(() => svgToLatex(frame('<path d="M9 9h20" stroke-dasharray="4 -1"/>')), /nonnegative/);
  assert.throws(() => svgToLatex('<!DOCTYPE svg>' + frame('')), /document types/);
});
