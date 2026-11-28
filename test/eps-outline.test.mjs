import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, maxEpsPagePoints, render, rendererNames, svgEpsViewport, svgToEps, svgToImageMap, svgToPng } from '@inkstick/core';

const frame = (body, attributes = 'width="160" height="120"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${body}</svg>`;
const record = (eps, name) => {
  const bytes = new RegExp(`% Inkstick-${name}-UTF8-Hex: (\\d+) bytes\\n((?:% [0-9a-f]+\\n)*)`).exec(eps);
  return bytes && Buffer.from(bytes[2].replace(/% |\s/g, ''), 'hex').toString('utf8');
};

test('physical EPS points apply DPI before the DSC integer extent', () => {
  const svg = frame('<rect width="160" height="120"/>', 'width="161" height="121" data-export-dpi="192"');
  const viewport = svgEpsViewport(svg);
  assert.deepEqual(viewport, { width: 60.375, height: 45.375, svgWidth: 161, svgHeight: 121, dpi: 192, units: 'PostScript points (1/72 inch)' });
  const eps = svgToEps(svg);
  assert.match(eps, /^%!PS-Adobe-3\.0 EPSF-3\.0\n%%BoundingBox: 0 0 61 46\n%%HiResBoundingBox: 0 0 60\.375 45\.375\n/);
  assert.match(eps, /0 45\.375 translate 0\.375 -0\.375 scale/);
  assert.throws(() => svgEpsViewport(frame('', 'width="50000" height="50"')), /14400/);
  assert.equal(maxEpsPagePoints, 14_400);
});

test('responsive print and raster widths use their physical dimensions', () => {
  const svg = frame('<a href="#tile"><rect width="80" height="60"/></a>', 'data-export-width="160" data-export-height="120" viewBox="0 0 80 60"');
  assert.equal(svgEpsViewport(svg).width, 120);
  const map = svgToImageMap(svg);
  const png = svgToPng(svg);
  assert.deepEqual(map.areas[0].coords, [0, 0, 160, 120]);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [160, 120]);
});

test('paths preserve curved geometry, both fill rules and pen properties', () => {
  const body = '<path d="M10 10q25-12 50 0t40 10a5 6 0 0 1 10 5z" fill="#123456" fill-rule="evenodd" ' +
    'stroke="blue" stroke-width="2" stroke-linecap="round" stroke-linejoin="bevel" stroke-dasharray="0 4" stroke-dashoffset="2"/>';
  const eps = svgToEps(frame(body));
  assert.match(eps, /curveto/);
  assert.match(eps, /eofill/);
  assert.match(eps, /2 setlinewidth 1 setlinecap 2 setlinejoin 4 setmiterlimit \[0 4\] 2 setdash stroke/);
  assert.doesNotMatch(eps, /\/ImageType|NaN|Infinity/);
});

test('viewport and object-relative clips operate in the local coordinate system', () => {
  const svg = frame('<defs><clipPath id="half" clipPathUnits="objectBoundingBox"><rect x="25%" y="25%" width="50%" height="50%"/>' +
    '</clipPath><symbol id="tag" viewBox="0 0 40 60"><rect x="2" y="4" width="32" height="40" clip-path="url(#half)"/></symbol></defs>' +
    '<use href="#tag" x="9" y="15" width="40" height="60"/>');
  const eps = svgToEps(svg);
  assert.match(eps, /\[1 0 0 1 9 15\] concat/);
  assert.match(eps, /10 14 moveto\n26 14 lineto\n26 34 lineto\n10 34 lineto\nclosepath\nclip newpath/);
});

test('opaque scenes use bundled outlines in both renderer styles', async () => {
  const builder = diagram('class').class('Parcel', 'Parcel Ω');
  const before = builder.build();
  for (const renderer of rendererNames) {
    const scene = await render(builder, { renderer });
    const eps = svgToEps(scene.svg);
    assert.equal(eps, svgToEps(scene.svg));
    assert.match(eps, /curveto/);
    assert.doesNotMatch(eps, /\bshow\b|\/ImageType|findfont|NaN/);
    assert.match(record(eps, 'Notices'), /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.equal(record(eps, 'Metadata'), null);
  }
  assert.deepEqual(builder.build(), before);
});

test('UTF-8 titles and authored metadata travel as passive DSC comment records', async () => {
  const title = 'Receipt Γ\n% literal show';
  const eps = svgToEps(frame(`<title>${title}</title><script>not-a-page-command</script><rect width="24" height="32"/>`));
  assert.equal(record(eps, 'Title'), title);
  assert.doesNotMatch(eps, /not-a-page-command|literal show/);
  const image = await render('Clerk -> Depot: Move Γ', { metadata: true });
  assert.deepEqual(JSON.parse(record(svgToEps(image.svg), 'Metadata')), extractDiagramMetadata(image.svg));
});

test('EPS rejects invalid shapes, passive resource cycles and nonlocal images', () => {
  for (const [body, error] of [
    ['<path d="M10 10 Q1"/>', /Malformed SVG path/],
    ['<defs><g id="shape"><use href="#shape"/></g></defs><use href="#shape"/>', /cyclic/],
    ['<image href="https://example.org/paper.png"/>', /references must be embedded/],
    ['<text x="10" y="10" font-family="Ambient">Caption</text>', /bundled or registered/],
  ]) assert.throws(() => svgToEps(frame(body)), error);
  assert.throws(() => svgToEps('<!DOCTYPE svg>' + frame('')), /document types/);
});
