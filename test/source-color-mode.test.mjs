import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const sample = readFileSync(new URL('../examples/source-color-mode.ink', import.meta.url), 'utf8');

test('source monochrome values use native case and scope boundaries', () => {
  for (const [input, expected, warned] of [
    ['true', 'monochrome', false], ['reverse', 'reverse', false], ['false', 'color', false],
    ['TRUE', 'color', true], ['"reverse"', 'color', true], ['unknown', 'color', true],
  ]) {
    const result = compileText(`skinparam MONOCHROME ${input}\nclass Depot`);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(result.input.colorMode, expected);
    assert.equal(result.diagnostics.some(d => d.severity === 'warning' && d.location?.line === 1), warned);
  }
  const empty = compileText('skinparam monochrome\nclass Depot');
  assert.equal(empty.ok, false);
  assert.ok(empty.diagnostics.some(d => d.code === 'text-syntax' && d.location?.line === 1));
  for (const source of [
    'skinparam monochrome<<late>> true\nclass Depot <<late>>',
    'skinparam classMonochrome reverse\nclass Depot',
    '<style>\nroot { Monochrome true }\n</style>\nclass Depot',
    'skinparam class {\n monochrome true\n}\nclass Depot',
  ]) {
    const result = compileText(source);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(result.input.colorMode, undefined);
    assert.ok(result.diagnostics.some(d => d.severity === 'warning' && /monochrome/i.test(d.message)));
  }
  assert.equal(parseText('skinparam {\n monochrome true\n}\nclass Depot').colorMode, 'monochrome');
  assert.equal(parseText('class Depot {\n skinparam monochrome true\n}').colorMode, undefined);
});

test('the final expanded monochrome directive owns the source location', () => {
  const result = compileText(sample);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.colorMode, 'reverse');
  const row = result.sourceMap.colorMode.line;
  assert.equal(sample.split('\n')[row - 1], 'skinparam monochrome PROOF_MODE');
});

for (const renderer of rendererNames) {
  test(`${renderer} projects the whole Sequence with the final source mode`, async () => {
    const earlier = sample.replace('skinparam monochrome PROOF_MODE\n', '');
    const first = await render(earlier, { renderer });
    const last = await render(sample, { renderer });
    assert.match(first.svg, /data-color-mode="monochrome"/);
    assert.match(last.svg, /data-color-mode="reverse"/);
    assert.deepEqual(last.layout, first.layout);
    assert.deepEqual([last.width, last.height], [first.width, first.height]);
    assert.match(last.svg, />Confirm cargo seal<\/text>/);
  });
}
