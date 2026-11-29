import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/classifier-member-source.ink', import.meta.url), 'utf8');

test('native Class controls preserve earlier names, filter order and token origins', () => {
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const id = compiled.input.nodes[0].id;
  assert.equal(compiled.input.nodes[0].label, 'Parcel manifest');
  assert.deepEqual(compiled.input.viewRules, [
    { action: 'hide', selector: { kind: 'all' }, area: 'members', visibility: 'private' },
    { action: 'hide', selector: { kind: 'id', value: id }, area: 'operations' },
    { action: 'hide', selector: { kind: 'classifier-notation', value: 'record' }, area: 'spot' },
    { action: 'show', selector: { kind: 'id', value: id }, area: 'operations' },
    { action: 'hide', selector: { kind: 'stereotype', value: 'approved' }, area: 'attributes' },
  ]);
  assert.deepEqual(compiled.sourceMap['viewRules.0.visibility'], { line: 15, column: 6 });
  assert.deepEqual(compiled.sourceMap['viewRules.1.selector.value'], { line: 16, column: 6 });
  assert.deepEqual(compiled.sourceMap['viewRules.2.area'], { line: 17, column: 13 });
});

test('member selectors require a name at the current source statement', () => {
  const failed = compileText('hide Clearance fields\nrecord Clearance');
  assert.equal(failed.ok, false);
  assert.equal(failed.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(failed.diagnostics[0].location, { line: 1, column: 6 });
  assert.match(failed.diagnostics[0].hint, /earlier/);
  const unbound = compileText('class Depot\nhide <<>> fields');
  assert.equal(unbound.ok, true);
  assert.equal(unbound.input.viewRules, undefined);
  assert.equal(unbound.diagnostics[0].code, 'text-notation-noop');
  const inferred = parseText('Alice -> Bob\nhide stereotype');
  assert.equal(inferred.type, 'sequence');
  assert.deepEqual(inferred.view, { stereotypes: false });
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the authored view with the same canonical model`, async () => {
    const { svg } = await render(source, { renderer, metadata: false });
    const canonical = parseText(source);
    assert.equal(svg, (await render(canonical, { renderer, metadata: false })).svg);
    assert.match(svg, /gate/);
    assert.match(svg, /dispatch\(\)/);
    assert.match(svg, /confirm\(\)/);
    assert.doesNotMatch(svg, /loadingCode|driver|data-classifier-spot="Clearance"/);
    assert.equal(canonical.nodes[0].attributes.length, 2);
  });
}
