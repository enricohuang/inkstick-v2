import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/participant-head-outline.json', import.meta.url), 'utf8'));
const parseSvg = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const participants = [
  { id: 'Reader', label: 'Seal reader', kind: 'control', headerUnderline: true, link: { href: 'https://example.org/reader' } },
  { id: 'Vault', label: 'Evidence vault', kind: 'database', link: { href: 'https://example.org/vault' } },
];
const knownPaint = ['#164e63', '#5b21b6'];
const extent = ({ width, height, layout }) => [width, height, layout.lifelines.map(({ x, start, end }) => [x, start, end])];

for (const renderer of rendererNames) {
  test(renderer + ' renders participant stroke widths, dash and gradients in the head and footbox', async () => {
    const adjusted = { ...sample, participants: participants.map((part, index) => ({ ...part, style: sample.participants[index].style })) };
    const metadata = { renderer, metadata: true };
    const [styled, control] = await Promise.all([render(adjusted, metadata), render({ ...sample, participants }, metadata)]);
    assert.deepEqual(extent(styled), extent(control));
    assert.deepEqual(extractDiagramMetadata(styled.svg).model, validate(adjusted).diagram);
    const root = parseSvg(styled.svg);
    const paths = Array.from(root.getElementsByTagName('path'));
    const outline = paths.filter(path => path.getAttribute('stroke') === '#103b61');
    assert.ok(outline.filter(path =>
      path.getAttribute('stroke-width') === '3.25' && path.getAttribute('stroke-dasharray') === '4 3').length >= 2);
    const stops = Array.from(root.getElementsByTagName('stop')).map(stop => stop.getAttribute('stop-color'));
    assert.ok(knownPaint.every(color => stops.includes(color)));
    assert.ok(paths.filter(path => (path.getAttribute('stroke') ?? '').startsWith('url(#') &&
      path.getAttribute('stroke-width') === '3.25').length >= 4);
    const decorations = Array.from(root.getElementsByTagName('g'))
      .filter(label => label.getAttribute('data-participant-underline') === 'true');
    assert.equal(decorations.length, 2);
    assert.ok(decorations.every(label => Array.from(label.getElementsByTagName('path'))
      .every(path => !path.hasAttribute('stroke-dasharray'))));
    const transparent = await render({ ...adjusted, participants: adjusted.participants.map(part => ({
      ...part, style: { ...part.style, width: 0 },
    })) }, metadata);
    const mark = Array.from(parseSvg(transparent.svg).getElementsByTagName('path'))
      .filter(path => path.getAttribute('stroke') === '#103b61');
    assert.ok(mark.length >= 2);
    assert.ok(mark.every(path => !path.hasAttribute('stroke-dasharray') && path.getAttribute('stroke-width') !== '3.25'));
  });
}
