import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-participant-background.ink', import.meta.url), 'utf8');

test('compact participant paint follows order and owner link with located gradient stops', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const { participants } = result.input;
  const desk = participants.find(item => item.id === 'Desk');
  const gate = participants.find(item => item.id === 'Gate');
  assert.equal(desk.order, 2);
  assert.equal(desk.link.href, 'https://example.org/dispatch');
  assert.equal(desk.style.background, '#d6e8fa');
  assert.deepEqual(gate.style.background, {
    kind: 'linear-gradient', from: 'palegreen', to: 'darkseagreen', direction: 'horizontal',
  });
  const field = `participants.${participants.indexOf(gate)}.style.background`;
  const origin = result.sourceMap[field], stop = result.sourceMap[field + '.to'];
  const content = source.split('\n');
  assert.equal(content[origin.line - 1].slice(origin.column - 1), '#palegreen|darkseagreen');
  assert.equal(content[stop.line - 1].slice(stop.column - 1), 'darkseagreen');
});

test('compact participant paint preserves the first declaration and reports illegal suffixes', () => {
  const repeated = compileText('participant Desk #red\nparticipant Desk #blue\nDesk -> Gate : Release');
  assert.equal(repeated.ok, true);
  assert.equal(repeated.input.participants[0].style.background, '#ff0000');
  assert.ok(repeated.diagnostics.some(d => d.code === 'sequence-redeclaration-ignored' && d.location?.line === 2));
  for (const [tail, code] of [
    ['#doesnotexist', 'text-unsupported'], ['#?red:blue', 'text-unsupported'],
    ['#blue <<guarded>>', 'text-syntax'], ['#blue [[https://example.org/receipt]]', 'text-syntax'],
  ]) {
    const result = compileText(`participant Desk ${tail}\nDesk -> Gate : Release`);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(d => d.code === code && d.location?.line === 1));
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} reproduces the source owner paint in the visible head and footbox`, async () => {
    const model = parseText(source);
    const { svg } = await render(model, { renderer });
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    const anchors = Array.from(root.getElementsByTagName('a')).filter(el => el.getAttribute('href') === 'https://example.org/dispatch');
    assert.ok(anchors.filter(anchor =>
      Array.from(anchor.getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#d6e8fa')).length >= 2);
  });
}
