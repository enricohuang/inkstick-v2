import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'stereotypes.ink';
const compile = source => compileText(source, { sourceName: file });
const example = await readFile(new URL('../examples/sequence-participant-stereotypes-source.ink', import.meta.url), 'utf8');
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

test('an attached stereotype adds one canonical display caption', () => {
  const result = compile('participant Desk<<service>>');
  assert.deepEqual(model(result).participants[0].stereotypes, ['service']);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0'], { file, line: 1, column: 17 });
});

test('repeated groups keep every caption and location in source order', () => {
  const line = 'participant Desk <<first>> <<second>> <<first>>';
  const result = compile(line);
  assert.deepEqual(model(result).participants[0].stereotypes, ['first', 'second', 'first']);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.2'], { file, line: 1, column: line.lastIndexOf('<<') + 1 });
});

test('one boundary space is removed and additional caption padding is preserved', () => {
  const input = model(compile('participant Desk << two words >> <<  padded  >>'));
  assert.deepEqual(input.participants[0].stereotypes, ['two words', ' padded ']);
});

test('empty groups in a list retain a typed label and physical inner origin', () => {
  const result = compile('participant Desk <<>> <<useful>>');
  assert.deepEqual(model(result).participants[0].stereotypes, [{ name: '' }, 'useful']);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.name'], { file, line: 1, column: 20 });
});

test('triple-angle groups leave visible labels to their neighboring double-angle groups', () => {
  const input = model(compile('participant Desk <<<selector>>> <<visible>>'));
  assert.deepEqual(input.participants[0].stereotypes, ['visible']);
});

test('a closing run can retain a single angle as part of the displayed text', () => {
  const input = model(compile('participant Desk <<status <b>ready</b>>>>'));
  assert.deepEqual(input.participants[0].stereotypes, ['status <b>ready</b>']);
});

test('a link in a stereotype caption stays independent of the following owner link', () => {
  const source = 'participant Desk <<caption [[guide review]]>>[[record]]';
  const result = compile(source);
  assert.deepEqual(model(result).participants[0].stereotypes, ['caption [[guide review]]']);
  assert.deepEqual(result.input.participants[0].link, { href: 'record' });
  assert.deepEqual(result.sourceMap['participants.0.link'], { file, line: 1, column: source.lastIndexOf('[[') + 1 });
});

test('a participant alias may carry labels, rank and URL in that order', () => {
  const source = 'actor "Dispatch clerk" as Desk <<sender>> order 10 [[manual]]';
  const input = model(compile(source));
  assert.deepEqual(input.participants[0], {
    id: 'Desk', kind: 'actor', label: 'Dispatch clerk', stereotypes: ['sender'], order: 10, link: { href: 'manual' },
  });
});

test('the first declaration retains stereotypes when a later one moves the participant', () => {
  const result = compile('participant Desk <<sender>>\nparticipant Register\n  participant Desk <<other>>');
  assert.deepEqual(model(result).participants.map(p => p.id), ['Register', 'Desk']);
  assert.deepEqual(result.input.participants[1].stereotypes, ['sender']);
  assert.deepEqual(result.sourceMap['participants.1.stereotypes.0'], { file, line: 1, column: 18 });
  assert.equal(result.diagnostics[0].message, 'The first declaration of Desk retains its stereotypes.');
});

test('a message establishes metadata before a later stereotype declaration', () => {
  const result = compile('Desk -> Register: Send\nparticipant Desk <<sender>>');
  assert.equal(model(result).participants.find(p => p.id === 'Desk').stereotypes, undefined);
  assert.equal(result.diagnostics[0].code, 'sequence-redeclaration-ignored');
});

test('an identical repeated stereotype list keeps the original origins', () => {
  const result = compile('participant Desk <<sender>>\nparticipant Desk <<sender>>');
  assert.deepEqual(model(result).participants[0].stereotypes, ['sender']);
  assert.deepEqual(result.diagnostics, []);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0'], { file, line: 1, column: 18 });
});

test('parentheses and quotes in a label preserve their source spelling', () => {
  const input = model(compile('participant Desk <<(internal) receiver>> <<"archive desk">>'));
  assert.deepEqual(input.participants[0].stereotypes, ['(internal) receiver', '"archive desk"']);
});

for (const [tail, token, message] of [
  ['<<>>', '<<', 'A standalone empty participant stereotype is malformed.'],
  ['<<unfinished', '<<', 'Unclosed participant stereotype.'],
  ['order 1 <<label>>', '<<', 'Unexpected text "<<label>>".'],
  ['[[manual]] <<label>>', '<<', 'Unexpected text "<<label>>".'],
]) {
  test(`locates the stereotype diagnostic for ${tail}`, () => {
    const source = `  participant Desk ${tail}`;
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: source.indexOf(token) + 1 });
    if (tail === '<<unfinished') {
      assert.deepEqual(result.diagnostics[0].endLocation, { file, line: 1, column: source.length + 1 });
    }
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} paints authored stereotype captions in heads and footboxes`, async () => {
    const { layout, svg } = await render(example, { renderer, metadata: true });
    assert.deepEqual(layout.lifelines.map(line => line.stereotypes), [['«sender»'], ['«warehouse records»', '«receiver»']]);
    for (const tag of ['«sender»', '«warehouse records»', '«receiver»']) {
      const visible = svg.replace(/<metadata[^>]*>[\s\S]*?<\/metadata>/g, '');
      assert.equal(visible.split('>' + tag + '<').length - 1, 2);
    }
    assert.deepEqual(extractDiagramMetadata(svg).model.participants[1].stereotypes, ['warehouse records', 'receiver']);
  });
}
