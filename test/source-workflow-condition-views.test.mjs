import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-condition-views.ink', import.meta.url), 'utf8');
const predicate = model => model.nodes.find(node => node.kind === 'decision');
const merge = model => model.nodes.find(node => node.kind === 'merge');
const branch = ['start', 'if (Ready?) then (yes)', ':Archive;', 'else (later)', ':Hold;', 'endif', 'stop'].join('\n');
const chains = ['start', 'if (Ready?) then (yes)', ':Archive;', 'elseif (Retry?) then (again)', ':Recheck;',
  'else (later)', ':Hold;', 'endif', 'stop'].join('\n');

test('compact conditions and merge settings lower to canonical shape choices and rendered flow contacts', async () => {
  const model = parseText(example);
  assert.equal(predicate(model).style.conditionStyle, 'diamond');
  assert.equal(merge(model).style.mergeStyle, 'hline');
  assert.deepEqual(model.edges.flatMap(edge => edge.guard === undefined ? [] : [edge.guard]), ['verified', 'review']);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(example, { renderer, metadata: true });
    assert.equal(layout.annotations.find(row => row.node === predicate(model).id).role, 'condition-caption');
    assert.match(svg, /data-condition-view="hline"/);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('final global declarations apply retroactively and keep their physical value locations', () => {
  const source = ['skinparam conditionStyle inside', branch, 'skinparam {',
    '  ConditionStyle InsideDiamond', '  ConditionEndStyle hline', '}'].join('\n');
  const result = compileText(source);
  assert.equal(result.ok, true);
  const model = parseText(source);
  const decision = model.nodes.indexOf(predicate(model)), end = model.nodes.indexOf(merge(model));
  assert.equal(predicate(model).style.conditionStyle, 'inside-diamond');
  assert.equal(merge(model).style.mergeStyle, 'hline');
  const origins = result.sourceMap;
  assert.equal(origins[`nodes.${decision}.style.conditionStyle`].column, '  ConditionStyle '.length + 1);
  assert.equal(origins[`nodes.${end}.style.mergeStyle`].column, '  ConditionEndStyle '.length + 1);
});

test('switch and elseif factories retain their own styles', () => {
  const title = 'skinparam conditionStyle diamond\nskinparam ConditionEndStyle hline\n';
  const horizontal = parseText(title + chains);
  assert.ok(horizontal.nodes.filter(node => node.kind === 'decision').every(node => node.style.conditionStyle === 'inside'));
  assert.equal(merge(horizontal).style.mergeStyle, 'wire');
  const vertical = parseText('!pragma useVerticalIf on\n' + title + chains);
  assert.equal(merge(vertical).style?.mergeStyle, undefined);
  const switchCase = parseText(title + ['start', 'switch (Case?)', 'case (record)', ':Record;',
    'case (hold)', ':Hold;', 'endswitch', 'stop'].join('\n'));
  assert.equal(predicate(switchCase).style.conditionStyle, 'inside');
  assert.equal(merge(switchCase).style.conditionStyle, 'inside');
  assert.equal(merge(switchCase).style.mergeStyle, undefined);
});

test('unknown active values and qualified settings carry located notices', () => {
  const source = 'skinparam conditionStyle<<auditor>> diamond\nskinparam ConditionEndStyle "hline"\n' + branch;
  const result = compileText(source);
  assert.equal(result.ok, true);
  const model = parseText(source);
  assert.equal(predicate(model).style.conditionStyle, 'inside');
  assert.equal(merge(model).style.mergeStyle, 'diamond');
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line]), [
    ['text-condition-noop', 1], ['text-condition-fallback', 2],
  ]);
  const absent = compileText('skinparam ConditionEndStyle\n' + branch);
  assert.equal(absent.ok, false);
  assert.equal(absent.diagnostics[0].code, 'text-syntax');
  assert.equal(absent.diagnostics[0].location.column, 1);
});
