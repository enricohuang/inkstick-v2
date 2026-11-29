import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, ParticipantSchema, participantKinds, render, rendererNames, renderPageFromResult, renderText,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-storage-heads.json', import.meta.url), 'utf8'));
const entries = [['Ledger', 'database'], ['Dispatch', 'queue']];
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const line = (draw, id) => draw.layout.lifelines.find(item => item.participant.id === id);
const positions = path => path.getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
function group(svg, role, id) {
  const item = Array.from(xml(svg).getElementsByTagName('g')).find(node => node.getAttribute(role) === id);
  assert.ok(item, `${role} ${id}`);
  return item;
}

function close(observed, wanted) {
  assert.ok(Math.abs(observed - wanted) < 0.001, `${observed} != ${wanted}`);
}

for (const [id, kind] of entries) {
  test(`the canonical Sequence participant schema admits the ${kind} head`, () => {
    assert.equal(ParticipantSchema.parse({ id, kind }).kind, kind);
  });
}

test('the published kind list includes the storage heads in notation order', () => {
  assert.deepEqual(participantKinds, ['participant', 'actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue']);
});

test('the JavaScript builder preserves storage kinds and message ends', () => {
  const result = diagram('sequence').participant('Ledger', 'Inventory ledger', { kind: 'database' })
    .participant('Dispatch', 'Release request queue', { kind: 'queue' }).message('Ledger', 'Dispatch', 'Queue release').build();
  assert.deepEqual(result.participants.map(participant => [participant.id, participant.kind]), entries);
  assert.deepEqual([result.events[0].from, result.events[0].to], ['Ledger', 'Dispatch']);
});

test('SVG metadata recovers type, owner links and spot roles for storage participants', async () => {
  const { svg } = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.participants.slice(1).map(participant => [participant.id, participant.kind]), entries);
  assert.deepEqual(model.participants[2].spot, example.participants[2].spot);
  assert.deepEqual(model.participants[2].link, example.participants[2].link);
});

test('both storage heads use the terminal surface with their captions', async () => {
  for (const format of ['atxt', 'utxt']) {
    const result = await renderText(example, { format, page: 2 });
    assert.match(result.text, /Inventory ledger/);
    assert.match(result.text, /Release request queue/);
    assert.match(result.text, /Release ID assigned/);
  }
});

for (const renderer of rendererNames) {
  const [ledgerStroke, queueStroke, ledgerFill, queueFill] = renderer === 'inkstick'
    ? ['#327560', '#7652a0', '#edf8ef', '#f4effc'] : ['#2f9e44', '#6741d9', '#b2f2bb', '#d0bfff'];

  test(`${renderer} paints two seeded cylinder contours for each head`, async () => {
    const result = await render(example, { renderer });
    for (const [id, stroke, fill] of [['Ledger', ledgerStroke, ledgerFill], ['Dispatch', queueStroke, queueFill]]) {
      const paths = Array.from(group(result.svg, 'data-participant', id).getElementsByTagName('path'));
      const shape = paths.filter(path => path.getAttribute('stroke') === stroke);
      assert.equal(shape.length, id === 'Ledger' ? 2 : 3);
      assert.ok(paths.some(path => path.getAttribute('fill') === fill || path.getAttribute('stroke') === fill));
      assert.notEqual(shape[0].getAttribute('d'), shape[1].getAttribute('d'));
    }
  });

  test(`${renderer} reserves the Database icon band and keeps its caption on the time axis`, async () => {
    const result = await render(example, { renderer });
    const target = line(result, 'Ledger');
    assert.equal(target.headerHeight, 122);
    const caption = Array.from(group(result.svg, 'data-participant', 'Ledger').getElementsByTagName('text'))
      .find(element => element.textContent === 'Inventory ledger');
    close(+caption.getAttribute('x'), target.x);
    close(target.start, target.headerY + target.headerHeight);
  });

  test(`${renderer} measures extra width for the Queue end cap with no additional caption rows`, async () => {
    const input = { ...example, participants: example.participants.map(item => item.id === 'Dispatch'
      ? { ...item, label: 'Queued dispatch acknowledgement details' } : item) };
    const rect = { ...input, participants: input.participants.map(item => item.id === 'Dispatch'
      ? { ...item, kind: 'participant' } : item) };
    const [queue, ordinary] = await Promise.all([input, rect].map(model => render(model, { renderer })));
    assert.deepEqual(line(queue, 'Dispatch').label, line(ordinary, 'Dispatch').label);
    close(line(queue, 'Dispatch').width - line(ordinary, 'Dispatch').width, 16);
    assert.equal(line(queue, 'Dispatch').headerHeight, line(ordinary, 'Dispatch').headerHeight);
  });

  test(`${renderer} uses the storage silhouette for creation arrival on both sides`, async () => {
    for (const kind of ['database', 'queue']) for (const from of ['A', 'B']) {
      const result = await render({
        type: 'sequence', participants: [{ id: 'A' }, { id: 'X', kind }, { id: 'B' }],
        events: [{ type: 'message', kind: 'create', from, to: 'X', label: 'Provision' }],
      }, { renderer });
      const target = line(result, 'X');
      const path = group(result.svg, 'data-message', '0').getElementsByTagName('path')[0];
      const [x, y] = positions(path).slice(-2);
      const reach = kind === 'database' ? 22 : target.width / 2;
      close(x, target.x + (from === 'A' ? -reach : reach));
      close(y, target.headerY + (kind === 'database' ? 27 : target.headerHeight / 2));
    }
  });

  test(`${renderer} repeats the storage contours and Queue owner link on page two`, async () => {
    const result = await render(example, { renderer });
    const { svg } = renderPageFromResult(result, 2);
    for (const [id] of entries) for (const role of ['data-participant', 'data-footbox']) {
      assert.ok(group(svg, role, id).getElementsByTagName('path').length >= 4);
    }
    const foot = group(svg, 'data-footbox', 'Dispatch');
    const spot = Array.from(foot.getElementsByTagName('text')).find(node => node.textContent === 'Q');
    assert.equal(spot.parentNode.getAttribute('href'), example.participants[2].link.href);
    assert.ok(svg.includes('Release ID assigned'));
    assert.ok(!svg.includes('Queue the release request'));
  });

  test(`${renderer} repeats paint for a fixed seed and changes the Database sketch with the seed`, async () => {
    const [first, again, changed] = await Promise.all([47, 47, 53].map(seed => render({ ...example, seed }, { renderer })));
    assert.equal(first.svg, again.svg);
    const outline = svg => Array.from(group(svg, 'data-participant', 'Ledger').getElementsByTagName('path'))
      .find(path => path.getAttribute('stroke') === ledgerStroke).getAttribute('d');
    assert.notEqual(outline(first.svg), outline(changed.svg));
  });
}
