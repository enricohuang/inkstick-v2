import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-message-gradients-source.ink', import.meta.url), 'utf8');
const participants = 'participant Desk\nparticipant Records\n';
const css = declaration => '<style>\nsequenceDiagram { Arrow { ' + declaration + '; } }\n</style>\n';
const arrow = 'Desk -[#2a7947]> Records: Inspect the signed release';

test('literal CSS and bracket paint keep explicit reset origins across a later gradient', () => {
  const source = participants + css('LineColor #2a7947') + arrow + '\n' + css('LineColor #bd2922|#294ba7');
  const checked = compileText(source, { sourceName: 'release.ink' });
  assert.ok(checked.ok);
  assert.deepEqual(checked.input.styleRules[1].style, { color: '#2a7947', strokeGradient: null, headGradient: null });
  assert.deepEqual(checked.input.events[0].style, { color: '#2a7947', strokeGradient: null, headGradient: null });
  const location = checked.sourceMap['events.0.style.color'];
  assert.deepEqual(location, { file: 'release.ink', line: 6, column: 8 });
  assert.deepEqual(checked.sourceMap['events.0.style.headGradient'], location);
});

test('invalid source gradient stops and native HeadColor select their located behavior', () => {
  const bad = validate(participants + css('LineColor #unknown|#b62527') + 'Desk -> Records: Inspect');
  assert.ok(bad.ok);
  assert.equal(bad.diagram.styleRules.at(-1).style.color, '#ffffff');
  assert.match(bad.diagnostics[0].hint, /two valid colors/);
  assert.equal(bad.diagnostics[0].location.column, 26);
  const head = validate(participants + css('HeadColor #bd2922|#294ba7') + 'Desk -> Records: Inspect');
  assert.ok(head.ok);
  assert.equal(head.diagram.styleRules, undefined);
  assert.match(head.diagnostics[0].message, /no native effect/);
  const bracket = validate(participants + 'Desk -[#bd2922|#294ba7]> Records: Inspect');
  assert.equal(bracket.ok, false);
  assert.equal(bracket.diagnostics[0].code, 'text-unsupported');
  assert.equal(bracket.diagnostics[0].location.column, 8);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders a source gradient on the head and leaves the shaft scalar`, async () => {
    const options = { renderer, metadata: false };
    const verified = validate(example);
    assert.ok(verified.ok);
    const result = await render(example, options);
    const xml = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const groups = Array.from(xml.getElementsByTagName('g')).filter(group => group.hasAttribute('data-message'));
    assert.equal(groups.length, 2);
    assert.equal(groups[0].getElementsByTagName('path')[0].getAttribute('stroke'), '#bd2922');
    assert.match(groups[0].getElementsByTagName('polygon')[0].getAttribute('stroke'), /^url\(#inkstick-gradient-/);
    assert.equal(groups[1].getElementsByTagName('path')[0].getAttribute('stroke'), '#2a7947');
    assert.equal(groups[1].getElementsByTagName('polygon')[0].getAttribute('stroke'), '#2a7947');
    assert.equal(result.svg, (await render(verified.diagram, options)).svg);
  });
}
