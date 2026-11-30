import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-terminal-branch-paint.ink', import.meta.url), 'utf8');

test('late paint takes the existing entry shaft and leaves its guard and caption in place', async () => {
  const model = parseText(example);
  const entry = model.edges.find(edge => edge.label === 'hold shipment');
  assert.equal(entry.guard, 'no');
  assert.equal(model.nodes.find(node => node.id === entry.to).kind, 'final');
  assert.ok(model.edges.every(edge => edge.from !== entry.to));
  assert.deepEqual(entry.style.parallel.shafts.map(({ color, line }) => [color, line]),
    [['#ff8c00', 'dashed'], ['#b22222', 'dotted']]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.match(svg, /data-arrow-shaft="1"/);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('a late caption warns at its own location and retains the preceding paint tokens', () => {
  const source = `start
if (Ready?) then (yes)
-[#blue]-> entry;
stop
  -[#red,dashed]-> lost;
  -> last;
else (no)
:Review;
endif
stop`;
  const result = compileText(source);
  assert.ok(result.ok);
  const index = result.input.edges.findIndex(edge => edge.label === 'entry');
  assert.equal(result.input.edges[index].style.color, '#ff0000');
  assert.deepEqual(result.sourceMap[`edges.${index}.style`], { line: 5, column: 3 });
  assert.deepEqual(result.sourceMap[`edges.${index}.style.color`], { line: 5, column: 5 });
  assert.deepEqual(result.sourceMap[`edges.${index}.label`], { line: 3, column: 1 });
  assert.deepEqual(result.diagnostics.map(issue => [issue.code, issue.location]), [['text-arrow-noop', { line: 6, column: 3 }]]);
});

test('unpainted detach clears a simple entry and wrapped arms keep their previous style', () => {
  const simple = parseText('start\nif (Ready?) then\n-[#red]->;\n:Wait;\ndetach\nelse\n:Release;\nendif');
  assert.equal(simple.edges.find(edge => edge.guard === 'true').style, undefined);
  const wrapped = compileText('start\nif (Ready?) then\ngroup Intake {\nstop\n-[#red]->;\n}\nelse\n:Release;\nendif');
  assert.ok(wrapped.ok);
  assert.ok(wrapped.input.edges.every(edge => edge.style === undefined));
  assert.equal(wrapped.diagnostics[0].code, 'text-arrow-noop');
});
