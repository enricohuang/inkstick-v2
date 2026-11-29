import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const file = 'guillemets.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const example = name => readFile(new URL(`../examples/${name}-guillemets-source.ink`, import.meta.url), 'utf8');
const structure = await example('class');
const sequence = await example('sequence');
const captions = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'),
  node => node.textContent);

function canonical(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  return result.input;
}

test('flat guillemet false sets the canonical angle choice', () => {
  const result = compile('skinparam guillemet false\nparticipant Desk <<sender>>');
  assert.equal(canonical(result).stereotypeDelimiters, 'angle');
  assert.deepEqual(result.sourceMap.stereotypeDelimiters, origin(1));
});

test('flat guillemet true preserves an explicit guillemet choice', () => {
  const result = compile('skinparam guillemet true\nparticipant Desk <<sender>>');
  assert.equal(canonical(result).stereotypeDelimiters, 'guillemet');
});

test('the last directive supplies the setting and its physical origin', () => {
  const result = compile('skinparam guillemet false\nparticipant Desk <<sender>>\n  skinparam GUILLEMET TrUe');
  assert.equal(canonical(result).stereotypeDelimiters, 'guillemet');
  assert.deepEqual(result.sourceMap.stereotypeDelimiters, origin(3, 3));
  assert.deepEqual(result.input.participants[0].stereotypes, ['sender']);
});

test('the locked flat spelling supplies the same setting', () => {
  const result = compile('skinparamlocked Guillemet FALSE\nparticipant Desk <<sender>>');
  assert.equal(canonical(result).stereotypeDelimiters, 'angle');
  assert.deepEqual(result.diagnostics, []);
});

test('the root-block property uses the property line origin', () => {
  const result = compile('skinparam {\n guillemet true\n  guillemet false\n}\nparticipant Desk <<sender>>');
  assert.equal(canonical(result).stereotypeDelimiters, 'angle');
  assert.deepEqual(result.sourceMap.stereotypeDelimiters, origin(3, 3));
});

test('the Class reader forwards the default to structural tags', () => {
  const result = compile(structure);
  const input = canonical(result);
  assert.equal(input.type, 'class');
  assert.equal(input.stereotypeDelimiters, 'angle');
  assert.deepEqual(result.sourceMap.stereotypeDelimiters, origin(3, 3));
});

test('the Timing reader preserves the shared diagram setting', () => {
  const result = compile('skinparam guillemet false\nrobust "Door signal" as signal\n@0\nsignal is closed');
  assert.equal(canonical(result).type, 'timing');
  assert.equal(result.input.stereotypeDelimiters, 'angle');
  assert.deepEqual(result.sourceMap.stereotypeDelimiters, origin(1));
});

test('an unrecognized value restores guillemets with a located warning', () => {
  const result = compile('skinparam guillemet false\n  skinparam guillemet never\nparticipant Desk <<sender>>');
  assert.equal(canonical(result).stereotypeDelimiters, 'guillemet');
  assert.deepEqual(result.sourceMap.stereotypeDelimiters, origin(2, 3));
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(result.diagnostics[0].location, origin(2, 3));
});

test('quoted or compound values use the documented literal fallback', () => {
  for (const value of ['"false"', 'false extra']) {
    const result = compile(`skinparam guillemet ${value}\nparticipant Desk <<sender>>`);
    assert.equal(canonical(result).stereotypeDelimiters, 'guillemet');
    assert.equal(result.diagnostics[0].message, 'This guillemet value uses the native true fallback. Use true or false explicitly.');
  }
});

test('a qualified flat property preserves the previous global setting', () => {
  const result = compile('skinparam guillemet false\nskinparam guillemet<<sender>> true\nparticipant Desk <<sender>>');
  assert.equal(canonical(result).stereotypeDelimiters, 'angle');
  assert.deepEqual(result.sourceMap.stereotypeDelimiters, origin(1));
  assert.equal(result.diagnostics[0].message, 'Stereotype-qualified guillemet has no native effect; use the global property.');
  assert.deepEqual(result.diagnostics[0].location, origin(2));
});

test('a qualified root-block property warns at the property line', () => {
  const result = compile('skinparam {\n guillemet<<sender>> false\n}\nparticipant Desk <<sender>>');
  assert.equal(canonical(result).stereotypeDelimiters, undefined);
  assert.deepEqual(result.diagnostics[0].location, origin(2, 2));
});

test('a property in the class group stays scoped and produces the existing warning', () => {
  const result = compile('skinparam class {\n guillemet false\n}\nclass Ledger <<ledger>>');
  assert.equal(canonical(result).stereotypeDelimiters, undefined);
  assert.equal(result.diagnostics[0].message, 'Unregistered skinparam classguillemet is accepted without an implemented effect.');
});

test('a missing flat value identifies the complete skinparam keyword', () => {
  const result = compile('  skinparam guillemet\nparticipant Desk <<sender>>');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'A skinparam property needs a value; blocks need separate closing lines.');
  assert.deepEqual(result.diagnostics[0].location, origin(1, 3));
  assert.deepEqual(result.diagnostics[0].endLocation, origin(1, 12));
});

test('a setting-only envelope records a presentation view without participants', () => {
  const result = compile('@startuml\n  skinparam guillemet false\n@enduml');
  assert.equal(canonical(result).stereotypeDelimiters, 'angle');
  assert.equal(result.input.emptyView, true);
  assert.deepEqual(result.input.participants, []);
  assert.deepEqual(result.sourceMap.emptyView, origin(2, 3));
});

for (const renderer of rendererNames) {
  test(`${renderer} uses the Class root-block setting for node captions`, async () => {
    const { svg } = await render(structure, { renderer });
    const labels = captions(svg);
    assert.ok(labels.includes('<<ledger>>'));
    assert.ok(labels.includes('<<receiver>>'));
  });

  test(`${renderer} applies a later global declaration to heads and footboxes on page two`, async () => {
    const { svg } = renderPageFromResult(await render(sequence, { renderer }), 2);
    const labels = captions(svg);
    for (const caption of ['<<receiver>>', '<<sender>>'])
      assert.equal(labels.filter(label => label === caption).length, 2);
    assert.ok(labels.includes('Release the shipment receipt'));
    assert.ok(!labels.includes('Enter the checked count'));
  });
}
