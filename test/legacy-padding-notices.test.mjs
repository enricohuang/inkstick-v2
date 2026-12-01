import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/legacy-padding-notices.ink', import.meta.url), 'utf8');
const paddingNotice = 'Please use CSS style instead of skinparam padding';
const participantNotice = 'Please use CSS style instead of skinparam ParticipantPadding';
const handwritingNotice = "Please use '!option handwritten true' to enable handwritten";

test('the most recent global scalar inset is independent of the first migration notice', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const rules = result.input.styleRules;
  const insetTargets = rules.filter(rule => rule.style.text?.padding === 6).map(rule => rule.selector.target);
  assert.ok(insetTargets.includes('frame-header'));
  assert.ok(insetTargets.includes('participant-stereotype'));
  assert.ok(insetTargets.includes('caption'));
  assert.ok(!insetTargets.includes('message'));
  assert.ok(!insetTargets.includes('participant'));
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.padding'], { line: 5, column: 11 });
  assert.equal(result.input.notices[0].text, `${paddingNotice}\n${participantNotice}`);
  for (const [index, line] of [2, 3].entries()) {
    const at = result.sourceMap[`notices.0.text.$display.${index}`];
    const length = example.split('\n')[line - 1].length;
    assert.deepEqual(at.displayOrigins, [{ offset: 0, length, location: { line, column: 1 } }]);
    assert.deepEqual(at.displayColumns, Array.from({ length }, (_, offset) => offset + 1));
  }
  assert.deepEqual(result.diagnostics.map(item => [item.code, item.location.line, item.location.column]), [
    ['text-style-noop', 3, 30],
  ]);
});

test('legacy spacing accepts an unsigned scalar and keeps qualified forms out of the cascade', () => {
  for (const spelling of ['+3', '-3', '"3"', '.3', '3.', '3px', '3e1']) {
    const result = compileText(`skinparam Padding ${spelling}\nclass Counter`);
    assert.ok(result.ok, spelling);
    assert.equal(result.input.styleRules[0].style.text.padding, 0, spelling);
    assert.equal(result.diagnostics[0].location.column, 19, spelling);
  }
  const decimal = compileText('skinparam {\n Padding 2.5\n}\nclass Counter');
  assert.ok(decimal.ok);
  assert.equal(decimal.input.styleRules[0].style.text.padding, 2.5);
  assert.equal(decimal.input.notices, undefined);
  const qualified = compileText('skinparam class {\n  Padding 4\n}\nskinparam Padding<<Small>> 3\nclass Counter');
  assert.ok(qualified.ok);
  assert.equal(qualified.input.notices, undefined);
  assert.equal(qualified.input.styleRules, undefined);
  assert.deepEqual(qualified.diagnostics.map(item => item.location.line), [2, 4]);
  const overflow = compileText('skinparam Padding 2147483648\nclass Counter');
  assert.ok(!overflow.ok);
  assert.equal(overflow.diagnostics[0].code, 'text-unsupported');
  assert.equal(overflow.diagnostics[0].location.column, 19);
});

test('handwriting and spacing notices deduplicate while retaining their physical sequence', () => {
  const result = compileText('skinparam ParticipantPadding 4\n  skinparam handwritten old\n' +
    'skinparam Padding 2\nskinparam Padding 7\nskinparam handwritten new\nclass Counter');
  assert.ok(result.ok);
  assert.equal(result.input.notices.length, 1);
  assert.equal(result.input.notices[0].text, [participantNotice, handwritingNotice, paddingNotice].join('\n'));
  const at = result.sourceMap['notices.0.text.$display.1'];
  assert.deepEqual(at.displayOrigins, [{ offset: 0, length: 'skinparam handwritten old'.length, location: { line: 2, column: 3 } }]);
  assert.equal(at.displayColumns[0], 3);
  assert.equal(result.input.styleRules[0].style.text.padding, 7);
});

test('both drawing styles keep each migration row selectable on one measured block', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const parsed = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const group = Array.from(parsed.getElementsByTagName('g'))
      .find(item => item.getAttribute('data-document-notice') === '0');
    const labels = Array.from(group.getElementsByTagName('text'));
    assert.deepEqual(labels.map(item => item.textContent), [paddingNotice, participantNotice]);
    assert.ok(labels.every(item => item.getAttribute('font-family') === 'Inkstick Mono'));
    const measured = drawing.document.blocks.find(item => item.role === 'notice');
    assert.ok(measured.framed);
  }
});
