import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseDiagram, render, validateDocumentSet } from '@inkstick/core';

const sheet = body => '<style>\n' + body + '\n</style>\n';
const document = value => sheet('document { Margin ' + value + ' }');
const rule = (margin, diagram) => ({
  selector: { target: 'page', ...(diagram && { diagram }), cascade: 'source-order' }, style: { margin },
});

test('Whole-pixel shorthand maps the four physical sides in source order', () => {
  for (const [value, expected] of [
    ['09', 9], ['12\t4', { top: 12, right: 4, bottom: 12, left: 4 }],
    ['12 4 28', { top: 12, right: 4, bottom: 28, left: 4 }],
    ['12 4 28 10', { top: 12, right: 4, bottom: 28, left: 10 }],
    ['2 2', { top: 2, right: 2, bottom: 2, left: 2 }],
    ['2147483647', 2147483647],
  ]) {
    const source = document(value) + 'class Order';
    const result = compileText(source);
    assert.ok(result.ok, source);
    assert.deepEqual(result.input.styleRules, [rule(expected)]);
    assert.equal(result.sourceMap['styleRules.0.style.margin'].column, 19);
  }
});

test('Document margins keep source order, family-specific distances and independent paint', async () => {
  const source = sheet('root { document { Margin 5 } }\n' +
    'document { Margin 14 }\nsequenceDiagram { document { Margin 23 } }') +
    'skinparam BackgroundColor Gold\n';
  for (const [body, expected] of [
    ['class Order', 14], ['Clerk -> Desk: Reserve', 14], ['start\n:Reserve;\nstop', 7],
    ['diagram flowchart\nstart\n:Reserve;\nstop', 7],
  ]) {
    const [base, spaced] = await Promise.all([render(body), render(source + body)]);
    assert.equal(spaced.document.width - base.document.width, expected * 2);
    assert.equal(spaced.document.height - base.document.height, expected * 2);
    assert.equal(spaced.document.body.x - base.document.body.x, expected);
    assert.match(spaced.svg, /fill="#ffd700"/);
    const compact = compileText(source + body);
    assert.ok(compact.ok);
    assert.equal(compact.diagnostics[0].message, 'Style sequenceDiagram document Margin has no native spacing effect on this role.');
  }
});

test('A native zero fallback can replace an earlier valid margin', () => {
  for (const value of ['10px', '10,20', '-4', '+4', '10.5', '1 2 3 4 5', 'auto']) {
    const source = document('14') + document(value) + 'class Order';
    const result = compileText(source);
    assert.ok(result.ok);
    assert.deepEqual(result.input.styleRules, [rule(14), rule(0)]);
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.message, row.location.line]), [
      ['text-style-noop', 'This Margin value selects the native zero fallback.', 5],
    ]);
  }
});

test('Overflow in an included stylesheet reports the physical source and expansion chain', () => {
  const result = compileText('!include spacing.ink\nclass Order', {
    include: ({ target }) => ({ id: target, source: document('1 2147483648') }),
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.match(result.diagnostics[0].message, /exceeds the supported numeric range/);
  assert.deepEqual(result.diagnostics[0].location, {
    file: 'spacing.ink', line: 2, column: 12, expansionTrace: [{ line: 1, column: 1 }],
  });
});

test('Legacy Margin keeps workflow detection while explicit page sizing and structural sheets stay independent', () => {
  const legacy = compileText('skinparam Margin 8\nstart\n:Reserve;\nstop');
  assert.ok(legacy.ok);
  assert.equal(legacy.input.type, 'activity');
  assert.equal(legacy.input.styleRules, undefined);
  assert.equal(legacy.diagnostics[0].message, 'Skinparam margin has no native box-spacing effect in this scope.');
  const physical = parseDiagram('page 2x2\nskinparam PageMargin 8\nclass Order');
  assert.equal(physical.exportOptions.pages.margin, 8);
  assert.equal(physical.styleRules, undefined);
  const structural = validateDocumentSet(document('16') + 'class A\nnewpage\nclass B');
  assert.ok(structural.ok);
  assert.deepEqual(structural.documentSet.documents.map(item => item.diagram.styleRules), [[rule(16)], undefined]);
});

test('The compact runnable source produces the expected canvas and translated body in both styles', async () => {
  const source = await readFile(new URL('../examples/page-margins.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const [plain, inset] = await Promise.all([
      render(source.replace('Margin 18 32 24 46', 'Margin 0'), { renderer }),
      render(source, { renderer }),
    ]);
    assert.equal(inset.document.width - plain.document.width, 78);
    assert.equal(inset.document.height - plain.document.height, 42);
    assert.equal(inset.document.body.x - plain.document.body.x, 46);
    assert.equal(inset.document.body.y - plain.document.body.y, 18);
  }
});
