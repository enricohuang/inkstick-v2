import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, getRenderingBackend, parseText, preprocessText, render } from '@inkstick/core';
import { wrapMeasured } from '../dist/render/text.js';
import { positionTabRuns } from '../dist/render/text-tabs.js';

const sample = await readFile(new URL('../examples/sequence-tabular-caption.ink', import.meta.url), 'utf8');
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected);

function richRuns(svg) {
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  return Array.from(xml.getElementsByTagName('text')).filter(node => node.getAttribute('data-rich-run') === 'true')
    .map(node => {
      const pair = /^translate\(([^ ]+) ([^)]+)\)/.exec(node.getAttribute('transform'));
      return { label: node.textContent, x: Number(pair[1]), y: Number(pair[2]), stroke: node.getAttribute('stroke') };
    });
}

test('tab is one preprocessing scalar and each source spelling produces a canonical tab', () => {
  const result = preprocessText('%strlen(%tab()) %ord(%tab())');
  assert.equal(result.value.source, '1 57617');
  for (const label of ['key%tab()code', 'key\\tcode', 'key%backslash()tcode']) {
    const compiled = compileText('A -> B: ' + label);
    assert.equal(compiled.input.events[0].label, 'key\tcode');
  }
  assert.equal(parseText('A -> B: key\\\\tcode').events[0].label, 'key\\tcode');
});

test('tab decoding retains graph end roles and direct Timing track identities', () => {
  const graph = parseText('class A\nclass B\nA "Primary%tab()code"/account --> B');
  assert.deepEqual(graph.edges[0].sourceEndLabels, { primary: 'Primary\tcode', secondary: 'account' });
  const timing = parseText('concise "Sensor%tab()W" as west\n@0\nwest is Active');
  assert.deepEqual([timing.tracks[0].id, timing.tracks[0].label], ['west', 'Sensor\tW']);
});

test('a tab advances past an exact stop and the incoming position applies across spans', () => {
  const measure = text => text.length;
  const exact = positionTabRuns('12345678\tend', measure, 1);
  assert.deepEqual(exact.runs, [
    { text: '12345678', left: 0, width: 8 }, { text: 'end', left: 16, width: 3 },
  ]);
  assert.deepEqual(positionTabRuns('\tX\t', measure, 1, 3),
    { runs: [{ text: 'X', left: 8, width: 1 }], end: 16 });
});

test('wrapping keeps tab controls and starts each wrapped row at a fresh stop', () => {
  const face = getRenderingBackend('inkstick').text;
  const word = 'Code';
  const width = face.measure(word + '\t', 15) + 0.01;
  const rows = wrapMeasured(word + '\tverified', width, face, 15);
  assert.deepEqual(rows, [word + '\t', 'verified']);
  assert.deepEqual(wrapMeasured('Code\tSeal', 240, face, 15), ['Code\tSeal']);
});

test('literal caption segments use the same font width for tab stops in both backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render('A -> B: Code%tab()Seal%tab()Batch', { renderer });
    const segments = richRuns(svg).filter(row => ['Code', 'Seal', 'Batch'].includes(row.label));
    assert.deepEqual(segments.map(row => row.label), ['Code', 'Seal', 'Batch']);
    const stride = getRenderingBackend(renderer).text.measure(' ', 15) * 8;
    close(segments[1].x - segments[0].x, stride);
    close(segments[2].x - segments[0].x, stride * 2);
    assert.equal(new Set(segments.map(row => row.y)).size, 1);
  }
});

test('styled text preserves emphasis and shares the row-relative tab stops', async () => {
  const { svg } = await render('A -> B: **Seal**%tab()verified');
  const parts = richRuns(svg).filter(row => ['Seal', 'verified'].includes(row.label));
  assert.deepEqual(parts.map(row => row.label), ['Seal', 'verified']);
  assert.ok(parts[0].stroke);
  close(parts[1].x - parts[0].x, getRenderingBackend('inkstick').text.measure(' ', 15) * 8);
});

test('the runnable source and its canonical model preserve tabbed caption geometry', async () => {
  const model = parseText(sample);
  assert.equal(model.participants[1].label, 'Dock\tA');
  assert.deepEqual(model.events.map(event => event.label), ['Code\tSeal\tBatch', '**Seal**\tverified']);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const svg = (await render(sample, { renderer })).svg;
    assert.equal(svg, (await render(model, { renderer })).svg);
    assert.doesNotMatch(svg, /[\ue111\t]/);
  }
});

test('CLI compile retains canonical tabs and SVG emits positioned runs', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const input = { input: sample, encoding: 'utf8' };
  const model = execFileSync(process.execPath, [cli, 'compile', '-'], input);
  assert.deepEqual(JSON.parse(model), parseText(sample));
  const svg = execFileSync(process.execPath, [cli, 'render', '-', '--format', 'svg'], input);
  assert.ok(richRuns(svg).some(row => row.label === 'verified'));
});
