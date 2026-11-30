import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, parseText, render, validate } from '@inkstick/core';

test('compact member notes select a field and one quoted overload', async () => {
  const source = await readFile(new URL('../examples/source-member-note-targets.ink', import.meta.url), 'utf8');
  const model = parseText(source);
  assert.deepEqual(model.nodes.slice(1).map(node => node.attachment), [
    { of: 'Dispatch', member: 'reference', position: 'left', floating: false },
    { of: 'Dispatch', member: 'audit(receipt: SignedReceipt)', position: 'right', floating: false },
  ]);
  const parsed = compileText(source);
  assert.deepEqual(parsed.sourceMap['nodes.1.attachment.member'], { line: 8, column: 24 });
  assert.deepEqual(parsed.sourceMap['nodes.2.attachment.member'], { line: 11, column: 25 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(source, { renderer });
    assert.equal(image.layout.edges.filter(edge => edge.derived === 'note-attachment').length, 2);
    assert.equal((await render(model, { renderer })).svg, image.svg);
  }
});

test('source selectors retain include locations and distinguish namespace identities', async () => {
  const include = createMemoryIncludeResolver({ 'policy.iuml': '  note left of Record::missing\nReview\nend note' });
  const source = 'class Record { +code: String }\n!include policy.iuml';
  const parsed = await compileTextAsync(source, { include });
  assert.equal(parsed.ok, true);
  const at = parsed.sourceMap['nodes.1.attachment.member'];
  assert.deepEqual([at.file, at.line, at.column], ['policy.iuml', 1, 24]);
  const missing = validate('class Record { +code: String }\nnote left of Record::CODE\nReview\nend note');
  assert.equal(missing.ok, true);
  assert.equal(missing.diagnostics[0].code, 'note-member-unresolved');
  for (const statement of [
    'note top of Record::code\nReview\nend note',
    'note right of "Record"::code\nReview\nend note',
    'note right of Record::"code": Review',
  ]) assert.equal(validate('class Record { +code: String }\n' + statement).diagnostics[0].code, 'text-syntax');
  const names = 'set separator ::\nclass Accounts::Record { +code: String }\n' +
    'note right of Accounts::Record\nOmitted\nend note\n' +
    'note right of "Accounts::Record"\nWhole record\nend note';
  const projection = validate(names);
  assert.equal(projection.ok, true, JSON.stringify(projection.diagnostics));
  assert.ok(projection.diagnostics.some(item => item.code === 'text-note-target-noop'));
  assert.equal(projection.diagram.nodes.filter(node => node.kind === 'note').length, 1);
  assert.equal(projection.diagram.nodes.find(node => node.kind === 'note').attachment.member, undefined);
});
