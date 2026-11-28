import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileText, parseText, preprocessText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/document-caption-alignment.ink', import.meta.url), 'utf8');

test('display alignment controls retain their distinct preprocessing scalar values', () => {
  const source = '%strlen(%left_align()) %strlen(%right_align()) %ord(%left_align()) %ord(%right_align())';
  assert.equal(preprocessText(source).value.source, '1 1 57601 57602');
});

test('the final control aligns the whole title while preserving its physical origins', () => {
  const first = 'title First%right_align()Second%left_align()Third';
  const result = compileText(first + '\nclass Dispatch');
  assert.equal(result.ok, true);
  assert.equal(result.input.title, 'First\rSecond\nThird');
  assert.deepEqual(result.input.titleStyle, { text: { alignment: 'left' } });
  assert.equal(result.sourceMap['titleStyle.text.alignment'].column, first.indexOf('%left_align') + 1);
  assert.equal(result.sourceMap['title.$display.2'].column, first.indexOf('Third') + 1);
});

test('header and footer box placement is distinct from the alignment of their rows', async () => {
  const source = 'left header Stock%right_align()Check\nright footer Dock%left_align()End\nclass C';
  const model = parseText(source);
  assert.deepEqual(model.header, { text: 'Stock\rCheck', alignment: 'left', textAlignment: 'right' });
  assert.deepEqual(model.footer, { text: 'Dock\nEnd', alignment: 'right', textAlignment: 'left' });
  const { document, svg } = await render(source);
  const header = document.blocks.find(row => row.role === 'header');
  const footer = document.blocks.find(row => row.role === 'footer');
  assert.ok(header.x < footer.x);
  assert.match(svg, /text-anchor="end"[^>]*>Check<\/text>/);
  assert.match(svg, /text-anchor="start"[^>]*>End<\/text>/);
});

test('inline control alignment overrides matched style rules while retaining their typography', async () => {
  const source = ['<style>', 'title {', 'HorizontalAlignment center', 'FontSize 21', '}',
    'header {', 'HorizontalAlignment left', '}', '</style>', 'title North%right_align()Side',
    'left header Go%right_align()Now', 'class C'].join('\n');
  const model = parseText(source);
  assert.equal(model.titleStyle.text.alignment, 'right');
  assert.ok(model.styleRules.some(rule => rule.selector.target === 'title' && rule.style.text.size === 21));
  const { document } = await render(source);
  const title = document.blocks.find(row => row.role === 'title');
  const header = document.blocks.find(row => row.role === 'header');
  assert.equal(title.fontSize, 21);
  assert.equal(title.textAlignment, 'right');
  assert.equal(header.textAlignment, 'right');
});

test('caption and legend alignment survives the runnable source through canonical rendering', async () => {
  const model = parseText(sample);
  assert.equal(model.caption.textAlignment, 'left');
  assert.equal(model.legend.textAlignment, 'right');
  assert.equal(model.legend.position, 'bottom');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(sample, { renderer });
    assert.equal(image.svg, (await render(model, { renderer })).svg);
    assert.equal(image.document.blocks.find(row => row.role === 'legend').textAlignment, 'right');
    assert.equal(image.document.blocks.find(row => row.role === 'caption').textAlignment, 'left');
    assert.doesNotMatch(image.svg, /[\ue100-\ue111]/);
  }
});

test('replacement removes superseded row origins and inline alignment settings', () => {
  const source = ['title Main%right_align()Next', 'title Revised', 'left header Stock%left_align()Dock',
    'left header Intake', 'class C'].join('\n');
  const result = compileText(source);
  assert.equal(result.input.title, 'Revised');
  assert.equal(result.input.titleStyle, undefined);
  assert.deepEqual(result.input.header, { text: 'Intake', alignment: 'left' });
  for (const path of ['title.$display.1', 'header.text.$display.1', 'titleStyle.text.alignment', 'header.textAlignment'])
    assert.equal(result.sourceMap[path], undefined);
});

test('literal backslashes preserve their spelling beside ordinary display newlines and tabs', () => {
  const source = 'title North%backslash()rSide%n()Next\nleft header Dock%tab()Label\nclass C';
  const model = parseText(source);
  assert.equal(model.title, 'North\\rSide\nNext');
  assert.equal(model.titleStyle, undefined);
  assert.deepEqual(model.header, { text: 'Dock\tLabel', alignment: 'left' });
  assert.equal(parseText('caption A\\\\rB\nclass C').caption.text, 'A\\rB');
});

test('CLI compilation preserves the typed model of the aligned document', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const bytes = execFileSync(process.execPath, [cli, 'compile', '-'], { input: sample });
  assert.deepEqual(JSON.parse(bytes), parseText(sample));
});
