import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/workflow-container-notices.ink', import.meta.url), 'utf8');
const notice = (kind, title) => `You should use a bracket ({) when defining your container '${kind}' ${title}`;

test('bare Activity scopes collect literal migration rows and preserve nested action ownership', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'activity');
  const [banner] = result.input.notices;
  assert.equal(banner.text, [notice('group', '**Intake**'), notice('partition', 'Ready shelf')].join('\n'));
  assert.equal(banner.textFormat, 'plain');
  for (const [index, line] of [4, 10].entries()) {
    const at = result.sourceMap[`notices.0.text.$display.${index}`];
    const length = example.split('\n')[line - 1].length;
    assert.deepEqual(at.displayOrigins, [{ offset: 0, length, location: { line, column: 1 } }]);
    assert.equal(at.displayColumns.at(-1), length);
  }
  const card = result.input.nodes.find(node => node.containerShape === 'card');
  assert.equal(result.input.nodes.find(node => node.label === 'Check the seal').parent, card.id);
});

test('mixed notices retain execution order and deduplicate by the full message through includes', () => {
  const source = [
    'group West',
    '  skinparam Padding 2',
    '  card West',
    '    :Check the seal;',
    '  }',
    '}',
    'group West',
    '  :Mark as checked;',
    '}',
  ].join('\r\n');
  const result = compileText('!include returns.ink', { include: () => ({ id: 'returns.ink', source }) });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.notices[0].text.split('\n'), [
    notice('group', 'West'), 'Please use CSS style instead of skinparam padding', notice('card', 'West'),
  ]);
  for (const [index, column] of [1, 3, 3].entries()) {
    const at = result.sourceMap[`notices.0.text.$display.${index}`];
    assert.deepEqual([at.file, at.line, at.column], ['returns.ink', index + 1, column]);
  }
});

test('only a modern Activity context contributes container notices', () => {
  assert.equal(parseText('partition North\n}').notices, undefined);
  assert.equal(parseText('group North {\n:Check;\n}').notices, undefined);
  assert.equal(parseText('A -> B : checked\ngroup North\nA -> B : packed\nend').notices, undefined);
  assert.equal(parseText('start\npartition North\n}\nstop').notices[0].text, notice('partition', 'North'));
  const quoted = parseText('group "Desk \\"West\\"\\nSecond line"\n:Check;\n}');
  assert.equal(quoted.notices[0].text, notice('group', 'Desk "West"\\nSecond line'));
});

test('large generated notices obey the canonical limit and preserve surrogate pairs and origins', () => {
  const prefix = notice('group', '');
  const label = 'x'.repeat(7999 - prefix.length) + '😀 tail';
  const result = compileText(`group ${label}\n:Check;\n}`);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.ok(validate(result.input).ok);
  const [first, second] = result.input.notices;
  assert.equal(first.text.length, 7999);
  assert.equal(second.text, '😀 tail');
  assert.equal(first.text + second.text, prefix + label);
  assert.deepEqual(result.sourceMap['notices.1.text.$display.0'].displayOrigins,
    [{ offset: 0, length: 'group '.length + label.length, location: { line: 1, column: 1 } }]);
});

test('both drawing styles measure one complete literal notice above the Activity', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const blocks = drawing.document.blocks.filter(item => item.role === 'notice');
    assert.equal(blocks.length, 1);
    assert.ok(blocks[0].y + blocks[0].height <= drawing.document.body.y);
    const svg = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const group = Array.from(svg.getElementsByTagName('g'))
      .find(item => item.getAttribute('data-document-notice') === '0');
    const labels = Array.from(group.getElementsByTagName('text'));
    assert.deepEqual(labels.map(item => item.textContent), [notice('group', '**Intake**'), notice('partition', 'Ready shelf')]);
    assert.ok(labels.every(item => item.getAttribute('font-family') === 'Inkstick Mono'));
  }
});
