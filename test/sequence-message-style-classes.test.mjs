import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-message-style-classes.json', import.meta.url), 'utf8'));
const event = example.events[0];
const messageRule = (selector, style) => ({ selector: { target: 'message', ...selector }, style });
const withMessage = (message, rules) => ({ ...example, events: [message], styleRules: rules });
const painted = drawing => drawing.layout.rows.filter(row => row.event?.type === 'message').map(row => row.event);

for (const renderer of rendererNames) {
  test(`${renderer} applies shared classes and excludes the nested message by style identity`, async () => {
    const drawing = await render(example, { renderer, metadata: false });
    const [submit, manual] = painted(drawing);
    assert.equal(submit.anchor, 'submitted');
    assert.equal(submit.style.color, '#326b7b');
    assert.equal(submit.style.width, 2.5);
    assert.equal(submit.style.text.color, '#9e3e24');
    assert.deepEqual([manual.from, manual.to, manual.kind], ['Records', 'Desk', 'reply']);
    assert.equal(manual.style.color, '#326b7b');
    assert.equal(manual.style.text, undefined);
    assert.deepEqual(manual.styleClasses, ['filing', 'receipt']);
  });

  test(`${renderer} selects exact classes and named labels independently`, async () => {
    const options = { renderer, metadata: false };
    const first = { ...event, styleClasses: ['Filing', 'Receipt'] };
    const exact = messageRule({ styleClass: 'filing' }, { color: '#9e3e24' });
    const ignored = await render(withMessage(first, [exact]), options);
    assert.equal(painted(ignored)[0].style?.color, undefined);

    const leading = messageRule({ styleClass: 'filing', stereotype: 'filing',
      stereotypePriority: 'first', stereotypeCase: 'insensitive' }, { color: '#326b7b' });
    const trailing = messageRule({ stereotype: 'receipt', stereotypePriority: 'first',
      stereotypeCase: 'insensitive' }, { color: '#9e3e24', text: { size: 17 } });
    const ordered = await render(withMessage(first, [leading, trailing]), options);
    assert.deepEqual(painted(ordered)[0].style, { color: '#326b7b', text: { size: 17 } });

    const inline = { ...first, from: { kind: 'found', side: 'left' }, style: { color: '#31214a' } };
    const found = await render(withMessage(inline, [leading, trailing]), options);
    assert.equal(painted(found)[0].style.color, '#31214a');

    const element = { selector: { target: 'element', styleClass: 'receipt' }, style: { color: '#763b1b' } };
    const inherited = await render(withMessage(event, [element]), options);
    assert.equal(painted(inherited)[0].style.color, '#763b1b');
  });
}

test('the Sequence builder and drawing XMI retain presentation identity and class names', () => {
  const built = diagram('sequence', { styleRules: example.styleRules })
    .participant('Desk').participant('Records')
    .message('Desk', 'Records', 'File the signed release', { id: 'submit', anchor: 'submitted', styleClasses: ['filing', 'receipt'] })
    .build();
  assert.deepEqual(built.events[0].styleClasses, ['filing', 'receipt']);
  const exported = exportXmi(built).model;
  assert.equal(exported.events[0].id, 'submit');
  assert.equal(exported.events[0].anchor, 'submitted');
  assert.deepEqual(exported.events[0].styleClasses, ['filing', 'receipt']);
  assert.equal(exported.events[0].style, undefined);
  assert.deepEqual(exported.styleRules, built.styleRules);
});

test('class names can repeat across messages while style IDs remain unique', () => {
  const invalid = { ...example, events: [event, { type: 'group', label: 'Second copy', events: [event] }] };
  assert.ok(validateModel(invalid).diagnostics.some(item => item.code === 'duplicate-id' && item.path === 'events.1.events.0.id'));
  for (const styleClasses of [[], Array(65).fill('filing')])
    assert.equal(validateModel(withMessage({ ...event, styleClasses }, [])).ok, false);
});
