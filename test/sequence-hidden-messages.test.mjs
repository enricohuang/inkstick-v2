import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, renderPageFromResult, renderText, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-hidden-messages.json', import.meta.url), 'utf8'));
const groups = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'));
const message = (drawing, id) => groups(drawing.svg).find(group => group.getAttribute('data-message') === id);
const openStyle = events => events.map(event => event.style?.hidden ? { ...event, style: { ...event.style, hidden: false } } : event);
const rows = layout => layout.rows.filter(row => row.event.type === 'message').map(row => [row.y, row.receiveY, row.number]);

for (const renderer of rendererNames) {
  test(`${renderer} hides message paint while keeping its row, counter and duration`, async () => {
    const options = { renderer, metadata: false };
    const hidden = await render(example, options);
    const visible = await render({ ...example, events: openStyle(example.events) }, options);
    assert.deepEqual(rows(hidden.layout), rows(visible.layout));
    assert.deepEqual(hidden.layout.durations, visible.layout.durations);
    assert.equal(message(hidden, 'review').getAttribute('data-number'), '7');
    assert.equal(message(hidden, 'review').getElementsByTagName('*').length, 0);
    assert.match(message(visible, 'review').textContent, /Verify the signed receipt/);
    assert.match(message(hidden, 'reply').textContent, /8\. Return the issued receipt/);
  });

  test(`${renderer} keeps the destruction occurrence on the selected page without its message`, async () => {
    const whole = await render(example, { renderer, metadata: false });
    const selected = renderPageFromResult(whole, 2);
    assert.equal(message(selected, 'end').getAttribute('data-lifecycle'), 'destroy');
    assert.equal(message(selected, 'end').getElementsByTagName('*').length, 0);
    assert.equal(selected.layout.destructions[0].participant, 'Tray');
    assert.ok(groups(selected.svg).some(group => group.getAttribute('data-sequence-destruction') === 'Tray' && group.hasChildNodes()));
    assert.doesNotMatch(selected.svg, /Close the temporary tray/);
  });
}

test('the builder retains hidden messages in drawing XMI while the terminal omits their captions', async () => {
  const model = diagram('sequence').participant('Desk').participant('Tray')
    .message('Desk', 'Tray', 'Verify the signed receipt', { style: { hidden: true } })
    .message('Tray', 'Desk', 'Return the issued receipt', { style: { hidden: false } }).build();
  const terminal = (await renderText(model)).text;
  assert.doesNotMatch(terminal, /Verify the signed receipt/);
  assert.match(terminal.replace(/\s+/g, ' '), /Return the issued receipt/);
  const xmi = exportXmi(model);
  assert.equal(xmi.messageCount, 2);
  assert.deepEqual(xmi.model.events.map(event => event.style.hidden), [true, false]);
});

test('message visibility is boolean canonical data', () => {
  const [event] = example.events.filter(event => event.type === 'message');
  const checked = validateModel({ ...example, events: [{ ...event, style: { hidden: 'yes' } }] });
  assert.equal(checked.ok, false);
  assert.equal(checked.diagnostics[0].path, 'events.0.style.hidden');
});
