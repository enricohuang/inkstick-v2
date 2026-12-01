import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  applyStyleRules, compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render, rendererNames,
  textCapabilities,
} from '@inkstick/core';

const sequence = await readFile(new URL('../examples/named-skin-sequence.ink', import.meta.url), 'utf8');
const baseline = [
  ['plantuml', '#e2e2f0', '#000000', 14, '#ffffff', '#000000'],
  ['rose', '#fefece', '#000000', 14, '#ffffff', '#000000'],
  ['debug', '#cefefe', '#008000', 19, '#aaaaaa', '#0000ff'],
  ['sonyxperiadev', '#e2e2f0', '#333333', 14, '#ffffff', '#333333'],
];

test('the SDK discovers the same four bundled names as the compact source reader', () => {
  assert.deepEqual(textCapabilities.namedSkins.names, baseline.map(row => row[0]));
  for (const [name, fill, ink, size, background, titleInk] of baseline) {
    const model = applyStyleRules(parseText(sequence.replace('skin rose', `skin ${name}`)));
    const actor = model.participants.find(person => person.id === 'Reviewer');
    assert.equal(actor.style.background, fill, name);
    assert.equal(actor.style.text.color, ink, name);
    assert.equal(actor.style.text.size, size, name);
    assert.equal(model.pageStyle.background, background, name);
    assert.equal(model.titleStyle.text.color, titleInk, name);
  }
});

test('stock colors survive JSON and render in both schemes without moving the measured scene', async () => {
  const model = parseText(sequence.replace('skin rose', 'skin plantuml'));
  const dark = { ...model, colorScheme: 'dark' };
  assert.equal(applyStyleRules(dark).titleStyle.text.color, '#ffffff');
  assert.equal(applyStyleRules(dark).pageStyle.background, '#1b1b1b');
  for (const renderer of rendererNames) {
    const light = await render(model, { renderer, metadata: true });
    const result = await render(dark, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(result.svg).model, dark);
    assert.deepEqual([result.width, result.height], [light.width, light.height]);
    const geometry = ({ layout }) => ({
      lifelines: layout.lifelines.map(({ x, width, headerY }) => [x, width, headerY]),
      rows: layout.rows.map(({ y, type }) => [type, y]),
      executions: layout.executions?.map(({ participant, start, end, depth }) => [participant, start, end, depth]),
    });
    assert.deepEqual(geometry(result), geometry(light));
  }
});

test('a supplied skin with the same name wins and a late stock skin leaves existing styles active', async () => {
  const studio = await readFile(new URL('../examples/source-styles/studio.skin', import.meta.url), 'utf8');
  const result = compileText('skin rose\nclass Folder', { include: createMemoryIncludeResolver({ 'rose.skin': studio }) });
  assert.ok(result.ok);
  assert.equal(applyStyleRules(result.input).nodes[0].style.background, '#d6e7f4');
  assert.ok(Object.values(result.sourceMap).some(row => row.file === 'rose.skin'));
  const late = compileText('class Folder\nskin rose');
  assert.ok(late.ok);
  assert.equal(late.diagnostics[0].code, 'source-skin-after-style');
  assert.deepEqual(late.input, compileText('class Folder').input);
  const strict = compileText('skin strictuml\nclass Folder');
  assert.equal(strict.ok, false);
  assert.match(strict.diagnostics[0].hint, /skinparam style strictuml/);
});
