import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-caption-wrap-source.ink', import.meta.url), 'utf8');
const caption = 'Inspect the printed authorization before moving the parcel to secure storage';
const dialogue = 'participant Desk\nparticipant Records\nDesk -> Records: ' + caption;
const relationship = 'class Desk\nclass Records\nDesk --> Records: ' + caption;
const stylesheet = (role, value) => '<style>\n' + role + ' { Arrow { MaximumWidth ' + value + '; } }\n</style>';
const messageWidths = input => input.styleRules.filter(rule => rule.selector.target === 'message').map(rule => rule.style.text.wrapWidth);

test('global maxMessageSize and wrapMessageWidth lower to the same caption roles', () => {
  const options = { sourceName: 'parcel-wrap.ink' };
  const first = compileText('skinparam maxMessageSize 80\n' + dialogue, options);
  const alias = compileText('skinparam wrapMessageWidth 80\n' + dialogue, options);
  assert.ok(first.ok && alias.ok);
  assert.deepEqual(first.input, alias.input);
  const rules = first.input.styleRules;
  assert.equal(rules.length, 14);
  assert.deepEqual(rules[0], { selector: { target: 'message', diagram: 'sequence', cascade: 'source-order' },
    style: { text: { wrapWidth: 80 } } });
  assert.deepEqual(rules[1], { selector: { target: 'edge', diagram: 'class', cascade: 'source-order' },
    style: { text: { wrapWidth: 80 } } });
  assert.deepEqual(first.sourceMap['styleRules.1.style.text'], { line: 1, column: 26, file: options.sourceName });
});

test('Arrow styles follow the legacy defaults and keep declaration order', () => {
  const source = stylesheet('sequenceDiagram', 90) + '\nskinparam maxMessageSize 100\n' +
    stylesheet('sequenceDiagram', 75) + '\n' + dialogue;
  const compiled = compileText(source);
  assert.ok(compiled.ok);
  assert.deepEqual(messageWidths(compiled.input), [100, 90, 75]);
  assert.deepEqual(compiled.sourceMap['styleRules.14.style.text'], { line: 2, column: 26 });
  const graph = compileText(stylesheet('classDiagram', 82) + '\n' + relationship);
  assert.ok(graph.ok);
  assert.deepEqual(graph.input.styleRules.map(rule => rule.selector.diagram),
    ['class', 'package', 'profile', 'composite-structure']);
});

test('integer fallback warnings preserve the authored width location and hint', () => {
  const source = 'skinparam maxMessageSize -80\n' + stylesheet('sequenceDiagram', '-60') +
    '\nskinparam maxMessageSize 20px\n' + dialogue;
  const checked = validate(source);
  assert.ok(checked.ok);
  assert.deepEqual(messageWidths(checked.diagram), [80, 0, 0]);
  assert.deepEqual(checked.diagnostics.map(item => [item.code, item.location.line, item.location.column, Boolean(item.hint)]),
    [['text-style-noop', 1, 26, true], ['text-style-noop', 3, 26, true], ['text-style-noop', 5, 26, true]]);
  const qualified = validate('skinparam maxMessageSize<<Archive>> 60\n' + dialogue);
  assert.ok(qualified.ok);
  assert.equal(qualified.diagram.styleRules, undefined);
  assert.match(qualified.diagnostics[0].message, /scope/);
  assert.equal(validate('skinparam maxMessageSize\n' + dialogue).diagnostics[0].code, 'text-syntax');
  const unknown = validate('skinparam sequenceMaxMessageSize 80\n' + dialogue);
  assert.ok(unknown.ok);
  assert.equal(unknown.diagram.styleRules, undefined);
  assert.match(unknown.diagnostics[0].message, /Unregistered skinparam/);
});

for (const renderer of rendererNames) {
  test(`${renderer} wraps a Sequence caption in its selected text face`, async () => {
    const options = { renderer, metadata: false };
    const compiled = validate(example);
    assert.ok(compiled.ok);
    assert.deepEqual(messageWidths(compiled.diagram), [180, 128]);
    const wrapped = await render(example, options);
    assert.equal(wrapped.svg, (await render(compiled.diagram, options)).svg);
    assert.ok(wrapped.layout.rows[0].lines.length > 1);
    const manual = await render('skinparam maxMessageSize 0\n' + dialogue + '\\nFile the copy', options);
    assert.deepEqual(manual.layout.rows[0].lines, [caption, 'File the copy']);
  });

  test(`${renderer} wraps a Class relationship name and keeps the complete zero-width caption`, async () => {
    const options = { renderer, metadata: false };
    const wrapped = await render('skinparam maxMessageSize 100\n' + relationship, options);
    assert.doesNotMatch(wrapped.svg, new RegExp('>' + caption + '</text>'));
    assert.match(wrapped.svg, />Inspect the<\/text>/);
    const unwrapped = await render('skinparam wrapMessageWidth 0\n' + relationship, options);
    assert.match(unwrapped.svg, new RegExp('>' + caption + '</text>'));
  });
}
