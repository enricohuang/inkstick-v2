import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagram, renderLatex, svgToLatex } from '@inkstick/core';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">${body}</svg>`;
const commands = tex => tex.split('\n').filter(line => line.includes('\\XeTeXLinkBox'));

test('TeX link regions use physical coordinates and the active clip bounds', () => {
  const source = frame(`
    <defs><clipPath id="window"><rect x="20" y="35" width="48" height="30"/></clipPath></defs>
    <a href="https://example.test/receipt"><rect x="10" y="19" width="103" height="64" clip-path="url(#window)"/></a>
  `);
  const result = svgToLatex(source);
  assert.equal(result.linkCount, 1);
  const [line] = commands(result.tex);
  assert.ok(line.includes(String.raw`\pgfpoint{15bp}{59.25bp}`));
  assert.ok(line.includes(String.raw`\rule{36bp}{22.5bp}`));
  assert.ok(line.includes(String.raw`\href{https://example.test/receipt}`));
});

test('TeX named destinations and external URLs use distinct passive actions', () => {
  const source = frame(`
    <a href="latex://pickup-results"><text x="15" y="43">Pickup results</text></a>
    <a href="https://example.test/guide?entry=3&amp;id=7#checked"><text x="21" y="93">Open guide</text></a>
  `);
  const result = svgToLatex(source, { preamble: false });
  assert.equal(result.linkCount, 2);
  const [local, external] = commands(result.tex);
  assert.ok(local.includes(String.raw`\hyperlink{pickup-results}`));
  assert.ok(external.includes(String.raw`\href{https://example.test/guide?entry=3\&id=7\#checked}`));
});

test('Repeated measured hit regions deduplicate by both target and coordinates', () => {
  const box = '<rect x="22" y="28" width="64" height="50" fill="none"/>';
  const result = svgToLatex(frame(`<a href="receipt.html">${box}</a><a href="receipt.html">${box}</a><a href="#another">${box}</a>`));
  assert.equal(result.pathCount, 0);
  assert.equal(result.linkCount, 2);
  assert.equal(commands(result.tex).length, 2);
});

test('A linked PNG island contributes its measured placement', () => {
  const result = svgToLatex(frame('<a href="#traffic"><g opacity=".6"><rect x="18" y="14" width="40" height="34"/></g></a>'));
  assert.equal(result.linkCount, 1);
  assert.equal(result.assets.length, 1);
  assert.deepEqual(result.fallbacks[0].bounds, { x: 16, y: 12, width: 44, height: 38 });
  assert.ok(commands(result.tex)[0].includes(String.raw`\rule{33bp}{28.5bp}`));
});

test('TeX URL characters are encoded without permitting user-authored commands', () => {
  const source = frame(String.raw`<a href="https://example.test/café{label}\input?value=10%25&amp;amount=$6">
    <rect x="18" y="20" width="25" height="40"/><title>Passive title</title></a>`);
  const result = svgToLatex(source);
  const [line] = commands(result.tex);
  assert.ok(line.includes(String.raw`caf\%C3\%A9\%7Blabel\%7D\%5Cinput?value=10\%25\&amount=\$6`));
  assert.doesNotMatch(line, /\\input|Passive title/);
});

test('TeX skips links outside visible bounds, tooltips and malformed active URLs', () => {
  const result = svgToLatex(frame('<a href="#outside"><rect x="225" y="10" width="60" height="25"/></a><a><title>Caption</title><rect x="10" y="10" width="60" height="25"/></a>'));
  assert.equal(result.linkCount, 0);
  assert.throws(() => svgToLatex(frame('<a href="javascript:sample()"><rect width="20" height="10"/></a>')), /passive URL/);
  assert.throws(() => svgToLatex(frame('<a href="latex://"><rect width="20" height="10"/></a>')), /passive URL/);
});

test('renderLatex keeps measured canonical workflows and metadata in both styles', async () => {
  const source = 'Clerk -> Desk: [[https://example.test/guide Open guide]]\nDesk --> Clerk: [[latex://handoff-result Pickup result]]';
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await renderLatex(source, { renderer, metadata: true, preamble: false });
    assert.equal(result.renderer, renderer);
    assert.equal(result.linkCount, 2);
    assert.ok(result.glyphCount > 20);
    assert.match(result.tex, /Inkstick-Metadata-UTF8-Hex/);
    assert.equal(result.tex, svgToLatex(result.svg, { preamble: false }).tex);
  }
  const builder = diagram('class').class('Receipt');
  assert.ok((await renderLatex(builder)).glyphCount > 0);
});
