import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, renderPageFromResult, renderText, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-caption-sides.json', import.meta.url), 'utf8'));
const textY = (drawing, id) => {
  const svg = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
  const groups = Array.from(svg.getElementsByTagName('g'));
  const group = groups.find(group => group.getAttribute('data-message') === id);
  return Array.from(group.getElementsByTagName('text')).filter(node => node.getAttribute('aria-hidden') !== 'true')
    .map(node => Number(node.getAttribute('y')));
};

for (const renderer of rendererNames) {
  test(`${renderer} paints below the receiving end and measures the next row after multiline text`, async () => {
    const result = await render(example, { renderer, metadata: false });
    const [request, reply, loop] = result.layout.rows;
    assert.ok(textY(result, 'request')[0] < request.y);
    const caption = textY(result, 'receipt');
    assert.equal(caption.length, 3);
    assert.ok(caption[0] > reply.receiveY);
    assert.ok(caption.at(-1) < loop.y);
    assert.ok(textY(result, 'followup')[0] > loop.y + 28);
    assert.equal(reply.event.kind, 'reply');
    assert.equal(reply.event.from, 'Tray');
    assert.equal(reply.event.to, 'Desk');
  });

  test(`${renderer} preserves the below gap on a selected page and keeps explicit above as the default`, async () => {
    const options = { renderer, metadata: false };
    const whole = await render(example, options);
    const selected = renderPageFromResult(whole, 2);
    assert.equal(selected.layout.rows[0].y, whole.layout.interactionTop + 20);
    assert.equal(selected.layout.rows[0].receiveY - selected.layout.rows[0].y, 28);
    const selectedGap = textY(selected, 'receipt')[0] - selected.layout.rows[0].receiveY;
    const wholeGap = textY(whole, 'receipt')[0] - whole.layout.rows[1].receiveY;
    assert.ok(Math.abs(selectedGap - wholeGap) < 1e-7);
    const defaultRequest = { ...example, events: [example.events[0]] };
    const explicitAbove = { ...defaultRequest, events: [{ ...defaultRequest.events[0], labelPosition: 'above' }] };
    assert.equal((await render(defaultRequest, options)).svg, (await render(explicitAbove, options)).svg);
  });
}

test('builder, XMI and terminal keep the authored message when it is drawn below', async () => {
  const model = diagram('sequence').participant('Desk').participant('Tray')
    .message('Tray', 'Desk', 'Return the archive copy', { kind: 'reply', labelPosition: 'below' }).build();
  const xmi = exportXmi(model);
  assert.equal(xmi.messageCount, 1);
  assert.equal(xmi.model.events[0].labelPosition, 'below');
  assert.match((await renderText(model)).text.replace(/\s+/g, ' '), /Return the archive copy/);
});

test('an explicit named receiving row refuses below-caption placement', () => {
  const [request] = example.events;
  const result = validateModel({ ...example, events: [
    { ...request, receiveAt: 'filed', labelPosition: 'below' }, { type: 'space', point: 'filed', height: 30 },
  ] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(diagnostic => [diagnostic.code, diagnostic.path]),
    [['sequence-receive-point-options', 'events.0.receiveAt']]);
});
