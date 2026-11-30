import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, prepareSubdiagrams, render, rendererNames, renderText, validate } from '@inkstick/core';
import { parseRichText, serializeRichRuns } from '../dist/rich-text.js';
import { getDiagramRenderingBackend } from '../dist/render/backend.js';

const child = {
  type: 'sequence', textFormat: 'creole',
  participants: [{ id: 'Courier' }, { id: 'Dispatch' }],
  events: [{ type: 'message', from: 'Courier', to: 'Dispatch', label: 'Parcel <math>x</math> <:smile:>' }],
};
const host = (label, subdiagrams = { handoff: { diagram: child } }) => ({
  type: 'class', textFormat: 'creole', nodes: [{ kind: 'class', id: 'Dispatch', label }], subdiagrams,
});
const read = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const find = (root, tag, attr) => [...root.getElementsByTagName(tag)].filter(element => element.hasAttribute(attr));
const imageSource = element => Buffer.from(element.getAttribute('href').split(',')[1], 'base64').toString();

test('child references round-trip through rich wrapping and diagnose their own scope', () => {
  const label = 'See [[https://example.org {Dispatch flow} <diagram:handoff>]]';
  const run = parseRichText(label).runs.find(item => item.diagram);
  assert.deepEqual(run.diagram, { id: 'handoff' });
  assert.equal(run.offset, label.indexOf('<diagram:'));
  assert.equal(parseRichText(serializeRichRuns([run])).runs[0].style.href, 'https://example.org');
  const result = validate(host('Intro\r\nSee <diagram:handoff>', {}));
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0], { severity: 'error', code: 'rich-diagram-missing', path: 'nodes.0.label',
    message: 'Subdiagram "handoff" is not declared.', hint: 'Add its independent child model to canonical subdiagrams.',
    textLocation: { line: 2, column: 5 } });
});

for (const renderer of rendererNames) {
  test(`${renderer} measures each child before positioning reusable diagram references`, async () => {
    const sample = host('[[https://example.org {Dispatch flow} <diagram:handoff>]]\n<diagram:handoff> <diagram:compact>', {
      handoff: { diagram: child, scale: 1 }, compact: { diagram: child, scale: 0.5 },
    });
    const prepared = await prepareSubdiagrams(sample, { renderer });
    const canonical = validate(sample).diagram;
    assert.deepEqual(JSON.parse(JSON.stringify(prepared)), JSON.parse(JSON.stringify(canonical)));
    const metrics = getDiagramRenderingBackend(prepared, { renderer }).text;
    const intrinsic = metrics.measure('<diagram:handoff>', 18);
    assert.ok(intrinsic > 100);
    assert.equal(metrics.measure('<size:200><sup><diagram:handoff></sup></size>', 18), intrinsic);
    assert.equal(metrics.measure('<diagram:compact>', 18), intrinsic / 2);

    const result = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(result.svg).model, canonical);
    const svg = read(result.svg);
    const definitions = find(svg, 'image', 'data-subdiagram-definition');
    const uses = find(svg, 'use', 'data-subdiagram');
    assert.equal(definitions.length, 2);
    assert.deepEqual(uses.map(el => el.getAttribute('data-subdiagram')), ['handoff', 'handoff', 'compact']);
    assert.equal(uses[0].getAttribute('href'), uses[1].getAttribute('href'));
    assert.notEqual(uses[0].getAttribute('href'), uses[2].getAttribute('href'));
    assert.equal(uses[0].parentNode.getAttribute('href'), 'https://example.org');
    assert.equal(uses[0].getAttribute('aria-label'), '[diagram:handoff]');
    assert.equal(Number(definitions[0].getAttribute('width')), intrinsic);
    assert.equal(Number(definitions[1].getAttribute('width')), intrinsic / 2);
    const snapshot = read(imageSource(definitions[0]));
    assert.ok(snapshot.getElementsByTagName('path').length > 10);
    assert.equal(snapshot.getElementsByTagName('text').length, 0);
    for (const type of ['emoji', 'math']) assert.equal(find(svg, 'metadata', `data-inkstick-${type}-license`).length, 1);
  });
}

test('nested children follow the selected parent appearance and preserve explicit child paint', async () => {
  const nested = host('<diagram:handoff>', { handoff: { diagram: { ...child, pageStyle: { background: 'transparent' } } } });
  const sample = { ...host('<diagram:nested>', { nested: { diagram: nested } }), colorScheme: 'dark' };
  const svg = read((await render(sample)).svg);
  const snapshot = imageSource(find(svg, 'image', 'data-subdiagram-definition')[0]);
  const innerImages = read(snapshot).getElementsByTagName('image');
  assert.ok(snapshot.includes('#1b1b1b'));
  assert.equal(innerImages.length, 1);
  assert.equal(find(svg, 'metadata', 'data-inkstick-math-license').length, 1);
});

test('unusable footprints have scoped errors and literal captions need no matching child', async () => {
  const oversized = host('<diagram:handoff>', { handoff: { diagram: child, scale: 64 } });
  await assert.rejects(() => render(oversized), error => error.diagnostics[0].code === 'subdiagram-render' &&
    error.diagnostics[0].path === 'subdiagrams.handoff');
  const plain = { ...host('<diagram:missing>', {}), textFormat: 'plain' };
  assert.match((await render(plain)).svg, /&lt;diagram:missing&gt;/);
  for (const format of ['atxt', 'utxt'])
    assert.match((await renderText(host('<diagram:handoff>'), { format })).text, /\[diagram:handoff\]/);
});
