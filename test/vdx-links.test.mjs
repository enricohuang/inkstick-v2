import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, renderVdx, svgToVdx, vdxNamespace } from '@inkstick/core';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">${body}</svg>`;
const root = xml => new DOMParser({ onError: (_, message) => assert.fail(message) })
  .parseFromString(xml, 'application/xml').documentElement;
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const text = (node, tag) => all(node, tag)[0]?.textContent;

test('VDX places a linked member above its owner with standard passive cells', () => {
  const measured = frame(`<g data-hyperlink="element">
    <a href="#ledger" data-hyperlink-origin="owner"><title>Ledger overview</title>
    <rect x="10" y="14" width="157" height="110" data-link-hit-area="true"/></a>
    <a href="#receipt"><title>Receipt details</title><text x="18" y="68">Receipt</text></a>
    </g>`);
  const drawing = svgToVdx(measured);
  const document = root(drawing.xml), rows = all(document, 'Hyperlink');
  assert.equal(drawing.linkCount, 2);
  assert.equal(document.namespaceURI, vdxNamespace);
  assert.deepEqual(rows.map(row => text(row, 'Address')), ['#ledger', '#receipt']);
  assert.deepEqual(rows.map(row => text(row, 'Description')), ['Ledger overview', 'Receipt details']);
  for (const row of rows) {
    const shape = row.parentNode;
    assert.match(shape.getAttribute('NameU'), /^Inkstick\.Link\./);
    assert.equal(text(shape, 'NoFill'), '1');
    assert.equal(text(shape, 'NoLine'), '1');
    assert.equal(text(row, 'Default'), '1');
  }
  assert.ok(Number(text(rows[0].parentNode, 'Width')) > Number(text(rows[1].parentNode, 'Width')));
});

test('renderVdx carries authored inline links in both measured styles', async () => {
  const source = 'Clerk -> Desk: [[#ledger{Ledger overview} Open ledger]]';
  for (const renderer of ['inkstick', 'excalidraw']) {
    const drawing = await renderVdx(source, { renderer, metadata: true });
    const rows = all(root(drawing.xml), 'Hyperlink');
    assert.equal(drawing.linkCount, 1);
    assert.equal(drawing.xml, svgToVdx(drawing.svg).xml);
    assert.equal(text(rows[0], 'Address'), '#ledger');
    assert.equal(text(rows[0], 'Description'), 'Ledger overview');
    const [caption, ...otherImages] = drawing.fallbacks;
    assert.equal(caption.reason, 'pen joins unavailable in legacy VDX');
    assert.ok(caption.bounds.width > 80);
    assert.deepEqual(otherImages, []);
  }
});

test('VDX keeps both closed Sequence heads editable as filled geometry', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const drawing = await renderVdx('Clerk <-> Desk', { renderer });
    const rowY = (drawing.svgHeight - drawing.layout.rows[0].y) / drawing.dpi;
    const filledPen = all(root(drawing.xml), 'Shape').filter(shape => {
      const centerY = Number(text(shape, 'PinY')) + Number(text(shape, 'Height')) / 2;
      return Math.abs(rowY - centerY) < 1e-7 && text(shape, 'FillPattern') === '1' && text(shape, 'LineCap') === '0' &&
        all(shape, 'Geom').length === 1 && all(shape, 'LineTo').length === 3;
    });
    assert.deepEqual(drawing.fallbacks, []);
    assert.equal(filledPen.length, 2);
  }
});

test('VDX clips image link hit areas to the viewport without encoding them as visible paths', () => {
  const snapshot = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="blue"/></svg>');
  const drawing = svgToVdx(frame(`<a href="https://example.test/labels?a=4&amp;b=7"><title>Contact &amp; labels</title>
    <image x="174" y="28" width="32" height="20" href="data:image/svg+xml;base64,${snapshot.toString('base64')}"/>
    </a>`));
  const document = root(drawing.xml), shape = all(document, 'Shape')[1], row = all(shape, 'Hyperlink')[0];
  assert.equal(drawing.pathCount, 0);
  assert.equal(drawing.shapeCount, 2);
  assert.equal(drawing.fallbacks[0].shapeId, 1);
  assert.equal(drawing.linkCount, 1);
  assert.equal(text(row, 'Description'), 'Contact & labels');
  assert.equal(text(row, 'Address'), 'https://example.test/labels?a=4&b=7');
  assert.equal(Number(text(shape, 'Width')) * 96, 18);
});

test('VDX skips tooltip-only regions and rejects active link targets', () => {
  const result = svgToVdx(frame('<a><title>Warehouse</title><rect x="20" y="20" width="30" height="40"/></a>'));
  assert.equal(result.linkCount, 0);
  assert.equal(result.shapeCount, 1);
  assert.throws(() => svgToVdx(frame('<a href="javascript:sample()"><rect width="24" height="25"/></a>')), /passive URLs/);
});

test('renderVdx keeps the canonical builder and reports physical dimensions', async () => {
  const source = diagram('class').class('Receipt');
  const before = source.build();
  const drawing = await renderVdx(source, { renderer: 'inkstick' });
  assert.deepEqual(source.build(), before);
  assert.equal(drawing.width, drawing.svgWidth / 96);
  assert.equal(drawing.height, drawing.svgHeight / 96);
  assert.equal(drawing.renderer, 'inkstick');
  assert.ok(drawing.glyphCount >= 7);
  assert.doesNotMatch(drawing.xml, /Inkstick-Metadata-deflate-base64/);
});
