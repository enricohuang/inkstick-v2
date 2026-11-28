import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileText, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/document-caption-bodies.ink', import.meta.url), 'utf8');
const body = (...rows) => rows.join('\n') + '\nclass Parcel';

test('multiline title uses the last control across physical source rows', () => {
  const source = body('title', '  Main%right_align()Issue', '  Last%left_align()Page', 'end title');
  const result = compileText(source);
  assert.equal(result.input.title, 'Main\rIssue\nLast\nPage');
  assert.deepEqual(result.input.titleStyle, { text: { alignment: 'left' } });
  assert.deepEqual(result.sourceMap['titleStyle.text.alignment'], { line: 3, column: 7 });
  assert.deepEqual(result.sourceMap['title.$display.3'], { line: 3, column: 20 });
});

test('headers and footers preserve their own box placement and canonical display rows', () => {
  const document = parseText(body('left header', '  North%n()Gate\\tA', '  Next%right_align()Desk', 'end header',
    'right footer', '  Review\\lReady', 'end footer', 'caption', '  Shipment%newline()key', 'end caption'));
  assert.deepEqual(document.header, {
    text: 'North\nGate\tA\nNext\rDesk', alignment: 'left', textAlignment: 'right',
  });
  assert.deepEqual(document.footer, { text: 'Review\nReady', alignment: 'right', textAlignment: 'left' });
  assert.deepEqual(document.caption, { text: 'Shipment\nkey', alignment: 'center' });
});

test('multiline legend spells legacy escapes and generated alignment controls literally', () => {
  const value = parseText(body('legend top left', '  Path\\rNote%right_align()Finish%n()Next%tab()Cell%backslash()r', 'end legend'));
  assert.deepEqual(value.legend, {
    text: 'Path\\rNote\\rFinish\nNext\tCell\\r', alignment: 'left', position: 'top',
  });
});

test('fenced code keeps common-relative indentation and shows readable control values', () => {
  const value = parseText(body('title', '  North%right_align()East', '  <code>', '  open%n()row',
    '    show%left_align()left%right_align()right%tab()tab%backslash()path\\nraw', '  </code>', 'end title'));
  assert.equal(value.textFormat, 'creole');
  assert.equal(value.title, 'North\rEast\n<code>\nopen↵row\n  show\\lleft\\rright\\ttab\\path\\nraw\n</code>');
  assert.deepEqual(value.titleStyle, { text: { alignment: 'right' } });
});

test('source-map rows collapse an ending carriage return and its physical boundary', () => {
  const result = compileText(body('title', '  North%right_align()', '  Last', 'end title'));
  assert.equal(result.input.title, 'North\r\nLast');
  assert.deepEqual(result.sourceMap['title.$display.1'], { line: 3, column: 3 });
  assert.equal(result.sourceMap['title.$display.2'], undefined);
});

test('a replacement multiline block resets the preceding inline alignment and mapped rows', () => {
  const result = compileText(body('title Prior%right_align()Later%left_align()Last', 'title',
    '  New%n()Heading', 'end title'));
  assert.equal(result.input.title, 'New\nHeading');
  assert.equal(result.input.titleStyle, undefined);
  assert.equal(result.sourceMap['titleStyle.text.alignment'], undefined);
  assert.equal(result.sourceMap['title.$display.2'], undefined);
});

test('the runnable source draws a structured legend equally from source and canonical input', async () => {
  const model = parseText(sample);
  assert.equal(model.legend.text.includes('  emit↵ledger\\tslot'), true);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(sample, { renderer });
    assert.equal(image.svg, (await render(model, { renderer })).svg);
    assert.match(image.svg, /data-rich-block="code"/);
    assert.match(image.svg, /emit↵ledger\\tslot/);
    assert.doesNotMatch(image.svg, /[\ue100-\ue111]/);
  }
});

test('CLI compile retains physical body syntax as canonical caption data', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const compiled = execFileSync(process.execPath, [cli, 'compile', '-'], { input: sample });
  assert.deepEqual(JSON.parse(compiled), parseText(sample));
});
