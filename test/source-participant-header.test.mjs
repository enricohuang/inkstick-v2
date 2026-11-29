import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-participant-header.ink', import.meta.url), 'utf8');

test('a bracketed caption retains its alias, modifiers and inline links', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const model = parseText(source);
  const [desk, gate] = model.participants;
  assert.equal(model.textFormat, 'creole');
  assert.equal(desk.id, 'Desk');
  assert.equal(desk.header, 'Seal review desk\n[[https://example.org/seal-guide Seal guide]]');
  assert.equal(desk.order, -1);
  assert.deepEqual(desk.stereotypes, ['inspection']);
  assert.equal(desk.style.background, '#add8e6');
  assert.equal(gate.header, '');
  assert.equal(model.events[0].to, 'Gate');
  const { line, column } = result.sourceMap['participants.0.header.$display.1'];
  assert.equal(source.split('\n')[line - 1].slice(column - 1), '[[https://example.org/seal-guide Seal guide]]');
});

test('bracketed rows are caption content with their indentation and display alignment', () => {
  const model = parseText([
    'participant Desk[',
    '  class Cargo',
    '  newpage Gate review',
    '  skinparam monochrome reverse',
    '  participant Helper',
    '  <code>',
    '    seal.check()',
    '  </code>',
    '  Ready\\rSigned',
    ']',
    'Desk -> Gate : Release',
  ].join('\n'));
  assert.equal(model.type, 'sequence');
  assert.equal(model.colorMode, undefined);
  assert.equal(model.events.length, 1);
  assert.deepEqual(model.participants.map(item => item.id), ['Desk', 'Gate']);
  const { header, style } = model.participants[0];
  assert.equal(header, 'class Cargo\nnewpage Gate review\nskinparam monochrome reverse\nparticipant Helper\n<code>\n  seal.check()\n</code>\nReady\rSigned');
  assert.equal(style.text.alignment, 'right');
});

test('repeated caption declarations keep the first header and move the participant', () => {
  const input = 'participant Desk [\n\n]\nparticipant Gate\nparticipant Desk [\nLater header\n]\nDesk -> Gate';
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.participants.map(({ id, header }) => [id, header]), [['Gate', undefined], ['Desk', '']]);
  assert.ok(result.diagnostics.some(d => d.code === 'sequence-redeclaration-ignored' && d.location?.line === 5));
  assert.equal(compileText('participant Desk [\nKeep\n]\nparticipant Desk [\nKeep\n]\nDesk -> Gate').diagnostics.length, 0);
  assert.equal(compileText('Desk -> Gate\nparticipant Desk [\n]').diagnostics[0].code, 'sequence-redeclaration-ignored');
});

test('malformed or unsupported captions point to the bracket or the offending display row', () => {
  for (const input of [
    'participant Desk [\n]',
    "participant Desk [\n' comment\n]",
    'participant Desk [\nVisible caption',
    'participant Desk [\nVisible caption\n] #red',
    'participant "Desk" [\nVisible caption\n]',
    'participant Desk as Alias [\nVisible caption\n]',
    'create participant Desk [\nVisible caption\n]',
  ]) {
    const result = compileText(input + '\nDesk -> Gate');
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(d => d.code === 'text-syntax' && d.location?.line === 1));
  }
  const unsupported = 'participant Desk [\nA plain row\n  [[gopher://example.org/seals Seal guide]]\n]\nDesk -> Gate';
  assert.throws(() => parseText(unsupported), error => error.diagnostics.some(d =>
    d.code === 'text-unsupported' && d.path === 'participants.0.header' && d.location?.line === 3 && d.location.column === 3));
});

for (const renderer of rendererNames) {
  test(renderer + ' retains inline caption links in both the head and footbox', async () => {
    const { svg } = await render(parseText(source), { renderer });
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const links = Array.from(root.getElementsByTagName('a'))
      .filter(el => el.getAttribute('href') === 'https://example.org/seal-guide');
    assert.equal(links.length, 2);
  });
}
