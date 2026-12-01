import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/styled-emoji-catalog.ink', import.meta.url), 'utf8');
const migration = 'Please use CSS style instead of skinparam padding';

test('a catalog retains all specimen blocks and their origins after prepending migration text', () => {
  const base = compileText('emoji 26');
  assert.ok(base.ok);
  const styled = compileText(example);
  assert.ok(styled.ok, JSON.stringify(styled.diagnostics));
  assert.equal(styled.input.notices[0].text, migration);
  assert.equal(styled.input.notices[0].textFormat, 'plain');
  assert.deepEqual(styled.input.notices.slice(1), base.input.notices);
  assert.deepEqual(styled.sourceMap['notices.0.text.$display.0'].displayOrigins,
    [{ offset: 0, length: example.split('\n')[1].length, location: { line: 2, column: 1 } }]);
  assert.deepEqual(styled.sourceMap['notices.1.text'], { line: 3, column: 1 });
  assert.ok(styled.input.styleRules.some(rule => rule.selector.target === 'title' && rule.style.text?.padding === 4));
});

test('styles before or after the command address the same document', () => {
  for (const command of ['listopeniconic', 'listfonts Parcel', 'help themes', 'stdlib', 'colors chocolate', 'listsprites']) {
    const source = `  ${command}\n  skinparam Padding 6`;
    const result = compileText(source);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(result.input.notices[0].text, migration);
    assert.deepEqual(result.sourceMap['notices.0'], { line: 2, column: 3 });
    assert.equal(result.sourceMap.title.line, 1);
  }
  const styled = compileText('emoji 26\n<style>\ntitle {\n  FontSize 20\n}\n</style>');
  assert.ok(styled.ok);
  assert.ok(styled.input.styleRules.some(rule => rule.selector.target === 'title' && rule.style.text?.size === 20));
  assert.equal(styled.sourceMap['notices.0'].line, 1);
});

test('a catalog with a style declaration still requires one specimen command', () => {
  const extra = compileText('emoji 26\nskinparam Padding 4\nclass Parcel');
  assert.ok(!extra.ok);
  assert.equal(extra.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(extra.diagnostics[0].location, { line: 3, column: 1 });
  const afterClassifier = compileText('skinparam Padding 4\nclass Parcel\n  emoji  26');
  assert.ok(!afterClassifier.ok);
  assert.deepEqual(afterClassifier.diagnostics[0].location, { line: 3, column: 10 });
  assert.equal(afterClassifier.diagnostics[0].message, 'Expected a graph relationship arrow.');
  const overflow = compileText('emoji 26\nskinparam Padding 2147483648');
  assert.ok(!overflow.ok);
  assert.equal(overflow.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(overflow.diagnostics[0].location, { line: 2, column: 19 });
  const conversation = compileText('skinparam Padding 7\nemoji -> Gate : scan');
  assert.ok(conversation.ok);
  assert.equal(conversation.input.events[0].label, 'scan');
});

test('both drawing styles retain selectable migration text and rich emoji specimens', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const document = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const groups = Array.from(document.getElementsByTagName('g'));
    const first = groups.find(group => group.getAttribute('data-document-notice') === '0');
    assert.equal(first.getElementsByTagName('text')[0].textContent, migration);
    assert.ok(drawing.svg.includes('data-emoji='));
  }
});
