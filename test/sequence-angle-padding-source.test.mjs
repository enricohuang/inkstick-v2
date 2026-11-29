import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'padding.ink';
const origin = (line, column) => ({ file, line, column });
const compile = source => compileText(source, { sourceName: file });
const declaration = (group, setting = 'false') => compile(`participant Store ${group}\nskinparam guillemet ${setting}`);
const example = await readFile(new URL('../examples/sequence-angle-padding-source.ink', import.meta.url), 'utf8');
function store(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  return result.input.participants.find(participant => participant.id === 'Store');
}

test('angle tags retain their authored label and conventional stereotype name', () => {
  const result = declaration('<< warehouse receiver >>');
  assert.deepEqual(store(result).stereotypes, [{ name: 'warehouse receiver', label: ' warehouse receiver ' }]);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0'], origin(1, 19));
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.name'], origin(1, 21));
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.label'], origin(1, 21));
});

test('more than one boundary space stays in the angle label', () => {
  assert.deepEqual(store(declaration('<<  warehouse receiver  >>')).stereotypes,
    [{ name: ' warehouse receiver ', label: '  warehouse receiver  ' }]);
});

test('an unpadded angle tag stays the compact string model', () => {
  assert.deepEqual(store(declaration('<<receiver>>')).stereotypes, ['receiver']);
});

test('guillemet captions continue to remove one boundary space', () => {
  assert.deepEqual(store(declaration('<<  warehouse receiver  >>', 'true')).stereotypes, [' warehouse receiver ']);
});

test('a later explicit true setting chooses the guillemet caption after a prior false', () => {
  const result = compile('skinparam guillemet false\nparticipant Store << receiver >>\nskinparam guillemet true');
  assert.equal(result.input.stereotypeDelimiters, 'guillemet');
  assert.deepEqual(store(result).stereotypes, ['receiver']);
});

test('an extra closing angle uses a literal angle caption in the canonical model', () => {
  const result = declaration('<< receiver >>>>');
  assert.deepEqual(store(result).stereotypes, [{ name: 'receiver >', label: '<< receiver >>>', delimiters: 'none' }]);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.delimiters'], origin(1, 19));
});

test('guillemets retain the space before an additional closing angle', () => {
  assert.deepEqual(store(declaration('<< receiver >>>', 'true')).stereotypes, ['receiver >']);
});

test('an angle group containing only ASCII spaces retains its display label', () => {
  assert.deepEqual(store(declaration('<<  >>')).stereotypes, [{ name: '', label: '  ' }]);
});

test('a spot remains separate from the raw angle label and their shared source origin', () => {
  const result = declaration('<<(R,green)  receiver  >>');
  assert.deepEqual(store(result).spot, { label: 'R', color: '#008000' });
  assert.deepEqual(store(result).stereotypes, [{ name: 'receiver', label: '  receiver  ' }]);
  assert.deepEqual(result.sourceMap['participants.0.spot'], origin(1, 19));
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.label'], origin(1, 21));
});

test('an angle spot with only whitespace after the prefix omits its caption', () => {
  const result = declaration('<<(R,green)   >>');
  assert.deepEqual(store(result).spot, { label: 'R', color: '#008000' });
  assert.equal(store(result).stereotypes, undefined);
});

test('a spot followed by a closing run retains the visible extra angle on its own', () => {
  const result = declaration('<<(R,green)    >>>');
  assert.deepEqual(store(result).stereotypes, [{ name: '>', label: '<<    >>>', delimiters: 'none' }]);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.delimiters'], origin(1, 19));
});

test('adjacent angle tags retain a padded label and an explicit empty neighbor', () => {
  const result = declaration('<<>> << receiver >>');
  assert.deepEqual(store(result).stereotypes, [{ name: '' }, { name: 'receiver', label: ' receiver ' }]);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.name'], origin(1, 21));
});

test('equivalent guillemet captions on redeclaration produce no warning', () => {
  const result = compile('participant Store <<receiver>>\nparticipant Store << receiver >>\nskinparam guillemet true');
  assert.deepEqual(store(result).stereotypes, ['receiver']);
  assert.deepEqual(result.diagnostics, []);
});

test('a late angle setting changes redeclaration comparison and retains first origins after a move', () => {
  const result = compile('participant Store << receiver >>\nparticipant Desk\n  participant Store <<receiver>>\nskinparam guillemet false');
  assert.deepEqual(result.input.participants.map(participant => participant.id), ['Desk', 'Store']);
  assert.deepEqual(store(result).stereotypes, [{ name: 'receiver', label: ' receiver ' }]);
  assert.deepEqual(result.sourceMap['participants.1.stereotypes.0.label'], origin(1, 21));
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.message, 'The first declaration of Store retains its stereotypes.');
  assert.deepEqual(diagnostic.location, origin(3, 3));
});

test('deferred redeclaration diagnostics preserve order with other source warnings', () => {
  const result = compile('participant Store <<receiver>>\nparticipant Store << receiver >>\nskinparam stereotypePosition bottom\nskinparam guillemet false');
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.location.line), [2, 3]);
  assert.equal(result.diagnostics[0].code, 'sequence-redeclaration-ignored');
});

test('hidden angle captions retain their raw canonical label in SVG metadata', async () => {
  const { svg } = await render('participant Store << receiver >>\nskinparam guillemet false\nhide stereotypes', { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.participants[0].stereotypes, [{ name: 'receiver', label: ' receiver ' }]);
  assert.deepEqual(model.view, { stereotypes: false });
});

for (const renderer of rendererNames) {
  test(`${renderer} measures the late angle label and paints it in both heads and footboxes`, async () => {
    const { svg, layout } = await render(example, { renderer });
    const angleLabel = '<< warehouse receiver >>';
    assert.deepEqual(layout.lifelines.find(line => line.participant.id === 'Register').stereotypes, [angleLabel]);
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const labels = Array.from(document.getElementsByTagName('text'), node => node.textContent);
    assert.equal(labels.filter(label => label === angleLabel).length, 2);
    assert.equal(labels.filter(label => label === 'D').length, 2);
  });
}
