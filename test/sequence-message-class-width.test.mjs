import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-message-class-width.ink', import.meta.url), 'utf8');
const people = 'participant Desk\nparticipant Records\n';
const css = (name, width) => `<style>\nsequenceDiagram { Arrow { .${name} { MaximumWidth ${width}; } } }\n</style>\n`;
const message = (classes, title = 'Confirm the signature on the sealed release') => `Desk -> Records ${classes}: ${title}\n`;
const widths = drawing => drawing.layout.rows.filter(row => row.event.type === 'message')
  .map(row => row.event.style?.text?.wrapWidth);

test('class-qualified CSS keeps each authored row and declaration origin', () => {
  const source = people + message('<<filing>>') + css('filing', 120) + message('<<FILING>>');
  const compile = compileText(source, { sourceName: 'release.ink' });
  assert.ok(compile.ok);
  const [first, second] = compile.input.events;
  assert.notEqual(first.id, second.id);
  assert.deepEqual([first.styleClasses, second.styleClasses], [['filing'], ['FILING']]);
  assert.deepEqual(compile.input.styleRules[0].selector.excludeIds, [first.id, second.id]);
  assert.equal(compile.input.styleRules[0].selector.stereotypeCase, 'insensitive');
  assert.deepEqual(compile.input.styleRules[1], {
    selector: { target: 'message', id: second.id }, style: { text: { wrapWidth: 120 } },
  });
  assert.equal(compile.sourceMap['styleRules.0'].line, 5);
  assert.deepEqual(compile.sourceMap['styleRules.1'], compile.sourceMap['events.1.id']);
  assert.deepEqual(compile.sourceMap['events.1.id'], { file: 'release.ink', line: 7, column: 1 });
});

test('generated style IDs preserve participant tokens, class order and timing anchors', async () => {
  const source = people + 'participant _link_style_1\n' + css('first', 125) + css('second', 155) +
    'alt Manual\n{check} ' + message('<<first>> <<second>>') + 'else Automatic\n' +
    message('<<second>> <<first>>') + 'end';
  const compiled = validate(source);
  assert.ok(compiled.ok);
  const [one, two] = compiled.diagram.events[0].operands.map(operand => operand.events[0]);
  assert.deepEqual([one.id, two.id], ['_link_style_2', '_link_style_3']);
  assert.equal(one.anchor, 'check');
  assert.deepEqual(widths(await render(source)), [125, 155]);
});

for (const renderer of rendererNames) {
  test(`${renderer} uses class width only after the class is declared`, async () => {
    const checked = validate(example);
    assert.ok(checked.ok);
    const options = { renderer, metadata: false };
    const drawing = await render(example, options);
    assert.deepEqual(widths(drawing), [undefined, 125, undefined]);
    assert.ok(drawing.layout.rows[1].lines.length > 1);
    assert.equal(drawing.svg, (await render(checked.diagram, options)).svg);
  });
}
