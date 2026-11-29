import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseModel, render, renderText, rendererNames, validateModel } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-message-heads.json', import.meta.url), 'utf8'));
const [forward, reverse] = sample.events;
const groups = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.hasAttribute('data-message'));
const drawingPoints = node => node.getAttribute('points').split(' ').map(pair => pair.split(',').map(Number));

test('the builder, canonical JSON and drawing XMI keep the authored MessageEnds', () => {
  const builder = diagram('sequence', { seed: sample.seed }).participant('Desk').participant('Tray')
    .message('Desk', 'Tray', forward.label, { notation: forward.notation, style: forward.style })
    .message('Tray', 'Desk', reverse.label, { kind: 'reply', notation: reverse.notation });
  assert.deepEqual(builder.build(), parseModel({ ...sample, participants: sample.participants.map(p => ({ ...p, label: p.id })) }));
  const xmi = exportXmi(builder.build());
  assert.equal(xmi.messageCount, 2);
  assert.deepEqual(xmi.model.events.map(event => [event.kind, event.from, event.to, event.notation]),
    [['sync', 'Desk', 'Tray', forward.notation], ['reply', 'Tray', 'Desk', reverse.notation]]);
});

for (const renderer of rendererNames) {
  test(`${renderer} joins the filled glyphs at the source and receiving tips independently`, async () => {
    const view = await render(sample, { renderer });
    const [sendSide, receiveSide] = groups(view.svg);
    assert.equal(sendSide.getAttribute('data-source-marker'), 'triangle-notched');
    assert.equal(sendSide.getAttribute('data-target-marker'), 'open');
    assert.equal(receiveSide.getAttribute('data-source-marker'), 'open');
    assert.equal(receiveSide.getAttribute('data-target-marker'), 'triangle-filled');
    const [desk] = view.layout.lifelines;
    const [request, reply] = view.layout.rows;
    const notch = drawingPoints(sendSide.getElementsByTagName('polygon')[0]);
    assert.deepEqual(notch, [[desk.x, request.y], [desk.x + 17, request.y + 7],
      [desk.x + 10.2, request.y], [desk.x + 17, request.y - 7]]);
    const triangle = drawingPoints(receiveSide.getElementsByTagName('polygon')[0]);
    assert.deepEqual(triangle[0], [desk.x, reply.y]);
    assert.equal(triangle.length, 3);
  });

  test(`${renderer} marks the unknown receiver while painting the chosen sending head`, async () => {
    const event = { ...forward, to: { kind: 'lost', side: 'right', short: true },
      notation: { sourceHead: { shape: 'open' } } };
    const view = await render({ ...sample, events: [event] }, { renderer });
    const [group] = groups(view.svg);
    assert.equal(group.getAttribute('data-source-marker'), 'open');
    assert.equal(group.getAttribute('data-target-marker'), 'none');
    assert.match(view.svg, /data-unknown-occurrence="lost"/);
  });
}

test('the terminal route draws both directions of presentation heads without adding messages', async () => {
  const { text } = await renderText(sample, { format: 'atxt' });
  assert.ok(text.split('\n').some(line => line.includes('<') && line.includes('>')));
});

test('canonical arrowheads use named shapes', () => {
  const notation = { sourceHead: { shape: 'triangle-notched' } };
  const checked = validateModel({ ...sample, events: [{ ...forward, notation }] });
  assert.equal(checked.ok, false);
  assert.equal(checked.diagnostics[0].path, 'events.0.notation.sourceHead.shape');
});

test('a found or lost occurrence reserves its unknown end for the UML dot', () => {
  const found = { ...forward, from: { kind: 'found', side: 'left' } };
  const lost = { ...forward, to: { kind: 'lost', side: 'right' } };
  for (const event of [found, lost]) {
    const checked = validateModel({ ...sample, events: [event] });
    assert.equal(checked.ok, false);
    assert.ok(checked.diagnostics.some(row => row.code === 'message-endpoint-notation' && row.path === 'events.0.notation'));
  }
});
