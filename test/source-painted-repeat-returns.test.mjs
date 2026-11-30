import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-painted-repeat-return.ink', import.meta.url), 'utf8');

test('strict repeat paint and parallel gap belong to the return while a separate annotation labels the exit', async () => {
  const result = compileText(example);
  assert.ok(result.ok);
  const model = parseText(example);
  const loop = model.nodes.find(node => node.label === 'Quantities differ?');
  const [returning, leaving] = model.edges.filter(edge => edge.from === loop.id);
  assert.equal(returning.guard, 'retry');
  assert.equal(returning.label, 'Audit the count;');
  assert.deepEqual(returning.style.parallel, {
    gap: 14, shafts: [{ color: '#4169e1', line: 'dashed' }, { color: '#dc143c', line: 'dotted' }],
  });
  assert.equal(leaving.guard, 'matched');
  assert.equal(leaving.label, 'signed release');
  assert.equal(leaving.style, undefined);
  const edge = model.edges.indexOf(returning);
  const line = example.split('\n')[6];
  assert.deepEqual(result.sourceMap[`edges.${edge}.style.parallel.shafts.1.color`],
    { line: 7, column: line.indexOf('#Crimson') + 1 });
  assert.deepEqual(result.sourceMap[`edges.${edge}.style.parallel.gap`], { line: 3, column: 1 });

  for (const renderer of ['inkstick', 'excalidraw']) {
    const output = await render(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(output.svg).model, model);
    assert.match(output.svg, /#4169e1/);
    assert.match(output.svg, /#dc143c/);
    assert.match(output.svg, /Audit the count;/);
    assert.match(output.svg, /signed release/);
  }
});

test('suffix options are strict and locate unknown, empty and invalid paint options in includes', () => {
  const options = [
    ['mystery', 'text-syntax'], ['', 'text-syntax'], ['#BogusColor', 'text-syntax'],
    ['plain', 'text-syntax'], ['thickness=4', 'text-syntax'],
  ];
  for (const [option, code] of options) {
    const closer = '  repeat while (Another?) -[' + option + ']-> check; ';
    const result = compileText('start\n!include repeat.ink', {
      sourceName: 'audit.ink',
      include: createMemoryIncludeResolver({ 'repeat.ink': 'repeat\n:Count;\n' + closer }),
    });
    assert.equal(result.ok, false, option);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].location.file, 'repeat.ink');
    assert.equal(result.diagnostics[0].location.line, 3);
    assert.equal(result.diagnostics[0].location.column, closer.indexOf('[') + 2);
    assert.ok(result.diagnostics[0].hint);
  }
});

test('hidden return ink keeps its authored guard and caption and malformed head boundaries fail', async () => {
  const plain = 'start\nrepeat\n:Check;\nrepeat while (Again?) is (retry) -[hidden]-> Still pending;';
  const model = parseText(plain);
  const edge = model.edges.at(-1);
  assert.equal(edge.style.hidden, true);
  const { svg } = await render(model);
  assert.match(svg, /Still pending;/);
  assert.equal((svg.match(/data-kind="control-flow"/g) ?? []).length, model.edges.length - 1);
  for (const arrow of ['- [dashed]->', '-[dashed] ->', '-[dashed]-->', '-[#blue, dashed]->']) {
    const bad = compileText(plain.replace('-[hidden]->', arrow));
    assert.equal(bad.ok, false);
    assert.equal(bad.diagnostics[0].code, 'text-syntax');
  }
});
