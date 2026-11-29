import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-lifeline-style-source.ink', import.meta.url), 'utf8');
const body = ['Desk -> Tray: Verify receipt', 'activate Tray', '... Await authorization ...', 'Tray --> Desk: File receipt', 'deactivate Tray'];
const source = (...styles) => [...styles, ...body].join('\n') + '\n';
const css = (...rules) => ['<style>', 'sequenceDiagram {', ...rules, '}', '</style>'];
const types = input => parseSequenceText(input).styleRules.map(({ selector, style }) => [selector.target, style]);

test('legacy Lifeline aliases address the ordinary stem and the execution fill', () => {
  const input = source('skinparam SequenceLifelineBorderColor #245b70', 'skinparam SequenceLifelineBackgroundColor #d1ece2',
    'skinparam SequenceDelayFontColor #264c5a');
  assert.deepEqual(types(input), [
    ['lifeline', { color: '#245b70' }], ['execution', { background: '#d1ece2' }], ['delay', { text: { color: '#264c5a' } }],
  ]);
});

test('a grouped skinparam keeps each property and its physical origin', () => {
  const input = source('skinparam sequence {', '  LifelineBorderColor #245b70', '  DelayFontSize 21', '}');
  const compiled = compileText(input, { sourceName: 'styles.ink' });
  assert.ok(compiled.ok);
  assert.deepEqual(types(input), [['lifeline', { color: '#245b70' }], ['delay', { text: { size: 21 } }]]);
  assert.deepEqual(compiled.sourceMap['styleRules.0.style.color'], { line: 2, column: 3, file: 'styles.ink' });
});

test('Lifeline gradient swatches select the first color and leave execution background gradients independent', () => {
  const input = source(...css('lifeLine { LineColor #245b70-#7a4150 }', 'activationBox { BackgroundColor #d1ece2-#e4eef8 }'));
  assert.deepEqual(types(input), [['lifeline', { color: '#245b70' }], ['execution', { background: {
    kind: 'linear-gradient', from: '#d1ece2', to: '#e4eef8', direction: 'vertical',
  } }]]);
});

test('native named dash fallback and unsupported stroke properties have located warnings', () => {
  const input = source(...css('lifeLine { LineStyle dashed }', 'delay { MaximumWidth 100 }',
    'activationBox { LineThickness 3 }'), 'skinparam lifelineStrategy solid');
  const parsed = validate(input, { sourceName: 'styles.ink' });
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.diagnostics.map(issue => [issue.code, issue.location.line]), [
    ['text-style-noop', 3], ['text-style-noop', 4], ['text-style-noop', 5], ['text-style-noop', 8],
  ]);
  assert.deepEqual(types(input), [['lifeline', { line: 'solid' }]]);
});

test('an expanded delay font records the declaration and its value independently', () => {
  const line = 'delay { FontColor $tone }';
  const input = source('!procedure $paint($tone)', '<style>', line, '</style>', '!endprocedure', '$paint("#264c5a")');
  const result = compileText(input, { sourceName: 'styles.ink' });
  assert.ok(result.ok);
  const origin = column => ({ line: 3, column, file: 'styles.ink', expansionTrace: [{ line: 6, column: 1, file: 'styles.ink' }] });
  assert.deepEqual(result.sourceMap['styleRules.0'], origin(line.indexOf('{') + 2));
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.color'], origin(line.indexOf('$tone') + 1));
});

for (const renderer of rendererNames) {
  test(`${renderer} uses independent source rules for normal strokes, delay strokes, caption and execution paint`, async () => {
    const options = { renderer, metadata: false };
    const drawing = await render(example, options);
    assert.equal(drawing.svg, (await render(parseSequenceText(example), options)).svg);
    const svg = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const groups = Array.from(svg.getElementsByTagName('g'));
    const normal = groups.filter(node => node.getAttribute('data-lifeline-segment') === 'normal');
    const pause = groups.filter(node => node.getAttribute('data-lifeline-segment') === 'delay');
    assert.ok(normal.length && normal.every(node => node.toString().includes('#245b70') && !node.toString().includes('stroke-dasharray')));
    assert.equal(pause.length, 2);
    assert.ok(pause.every(node => node.toString().includes('#7a4150') && node.toString().includes('stroke-dasharray="1 4"')));
    const caption = groups.find(node => node.getAttribute('data-event') === 'delay').getElementsByTagName('text')[0];
    assert.equal(caption.getAttribute('fill'), '#264c5a');
    assert.equal(caption.getAttribute('font-size'), '21');
    const execution = groups.find(node => node.getAttribute('data-execution') === 'Tray');
    assert.ok(execution.toString().includes('#d1ece2') && execution.toString().includes('#1b3b4c'));
  });
}
