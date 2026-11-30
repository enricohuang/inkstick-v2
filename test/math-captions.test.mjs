import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  compileText, getRenderingBackend, mathFootprint, mathSpan, parseRichText, render, rendererNames, renderText, validate,
} from '@inkstick/core';
import { serializeRichRuns } from '../dist/rich-text.js';

const example = readFileSync(new URL('../examples/math-captions.ink', import.meta.url), 'utf8');
const license = readFileSync(new URL('../third_party/mathjax-tex-font/OFL.txt', import.meta.url), 'utf8');

test('formula spans keep comparisons, backslashes and the original closing delimiter', () => {
  const label = String.raw`Use <latex>\left(\frac{a+b}{c}\right)</latex> now`;
  const opening = label.indexOf('<latex>');
  assert.deepEqual(mathSpan(label, opening), {
    reference: { syntax: 'latex', source: String.raw`\left(\frac{a+b}{c}\right)` },
    end: label.indexOf(' now'),
  });
  const result = compileText(example);
  assert.equal(result.ok, true);
  assert.equal(result.input.textFormat, 'creole');
  assert.equal(result.input.events[1].label, label.replace('Use ', 'Verify ').slice(0, -4));
  const run = parseRichText(label).runs.find(row => row.math);
  assert.equal(run.offset, opening);
  assert.deepEqual(parseRichText(serializeRichRuns([run])).runs[0].math, run.math);
  assert.equal(parseRichText('<math>a < b</math>').runs[0].math.source, 'a < b');
});

test('unclosed, rejected and oversized formulas carry their authored location', () => {
  const cases = [
    ['<math>a < b', 'text-syntax'],
    [String.raw`<latex>\unknown{x}</latex>`, 'text-syntax'],
    [String.raw`<latex>\input{example}</latex>`, 'text-unsupported'],
    ['<size:40000><math>x</math></size>', 'text-unsupported'],
  ];
  for (const [label, code] of cases) {
    const source = 'Analyst -> Solver: Inspect ' + label;
    const result = validate(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].location.column, source.indexOf(label.includes('<latex>') ? '<latex>' : '<math>') + 1);
    assert.ok(result.diagnostics[0].hint);
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} renders formula vectors, passive labels and the complete font notice`, async () => {
    const font = getRenderingBackend(renderer, 'creole').text;
    const markup = '<size:22><math>(a+b)/c</math></size>';
    const box = mathFootprint({ syntax: 'asciimath', source: '(a+b)/c' }, 22);
    assert.equal(font.measure(markup), box.width);
    const layout = font.richLine(markup, 17);
    assert.ok(layout.lines[0].height >= box.height);
    const image = await render(example, { renderer, metadata: false });
    const svg = new DOMParser().parseFromString(image.svg, 'image/svg+xml');
    const formulas = Array.from(svg.getElementsByTagName('use')).filter(element => element.hasAttribute('data-math'));
    assert.deepEqual(formulas.map(el => [el.getAttribute('data-math'), el.getAttribute('aria-label')]),
      [['asciimath','a < b'], ['latex', String.raw`\left(\frac{a+b}{c}\right)`]]);
    const notice = Array.from(svg.getElementsByTagName('metadata')).find(el => el.hasAttribute('data-inkstick-math-license'));
    assert.ok(notice.textContent.endsWith(license));
  });
}

test('plain strings, fenced code and zero-size formulas display without a font notice', async () => {
  for (const view of [
    { type: 'class', textFormat: 'plain', nodes: [{ kind: 'class', id: 'Dock', label: '<math>x</math>' }] },
    'title\n<code>\n<math>x</math>\n</code>\nend title\nclass Dock',
    'title <size:0><math>x</math></size>\nclass Dock',
  ]) {
    const result = await render(view, { metadata: false });
    assert.doesNotMatch(result.svg, /data-math=|data-inkstick-math-license/);
  }
});

test('both terminal formats show the formula language and preserve the authored source', async () => {
  for (const format of ['atxt', 'utxt']) {
    const { text, model } = await renderText(example, { format });
    assert.match(text, /\[asciimath: a < b\]/);
    assert.ok(text.includes(String.raw`[latex: \left(\frac{a+b}{c}\right)]`));
    assert.equal(model.events[0].label, 'Compare <math>a < b</math>');
  }
});
