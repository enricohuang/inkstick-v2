import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  diagram, iteratePages, pageExportCount, render, renderPage, renderPageFromResult, renderPages, rendererNames, svgToPng,
} from '@inkstick/core';
import { pickupPages } from '../examples/sequence-page.mjs';

const source = await readFile(new URL('../examples/sequence-page-breaks.ink', import.meta.url), 'utf8');
const axes = image => image.layout.lifelines.map(row => [row.participant.id, row.x]);

test('logical pages keep global axes and render only assigned message rows with local titles', async () => {
  const whole = await render(source);
  const pages = await renderPages(source);
  assert.equal(pageExportCount(whole), 2);
  assert.deepEqual(pages.map(view => view.page.logical.number), [1,2]);
  assert.deepEqual(pages.map(view => view.page.logical.title), ['Parcel pickup', 'Collect the parcel']);
  assert.deepEqual(pages.map(view => axes(view)), [axes(whole), axes(whole)]);
  assert.match(pages[0].svg, /Parcel pickup/);
  assert.doesNotMatch(pages[0].svg, /open compartment/);
  assert.match(pages[1].svg, /Collect the parcel/);
  assert.doesNotMatch(pages[1].svg, /submit ticket/);
  assert.deepEqual(pages[1].layout.rows.map(row => row.index), [2,3]);
  assert.equal(pages[0].page.logical.to, pages[1].page.logical.from);
  assert.equal(renderPageFromResult(whole, 2).svg, pages[1].svg);
  assert.throws(() => renderPageFromResult(structuredClone(whole), 2), /original measured render result/);
});

test('a continuing execution and numbering span two logical pages in both renderers', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const pages = await renderPages(pickupPages(), { renderer });
    const [before, after] = pages;
    assert.deepEqual(pages.map(view => view.layout.rows.map(row => row.number)), [[1],[2]]);
    assert.equal(before.layout.executions[0].execution, 'unlock');
    assert.equal(after.layout.executions[0].execution, 'unlock');
    assert.equal(after.layout.executions[0].start, after.layout.lifelines[1].start);
    assert.ok(after.layout.executions[0].end >= after.layout.rows[0].y);
    assert.match(after.svg, /data-message="1"/);
    assert.match(after.svg, /data-execution-key="unlock"/);
    assert.equal((await renderPage(pickupPages(), 2, { renderer })).svg, after.svg);
  }
});

test('a creation and destruction marker appear on their measured receiving pages', async () => {
  const graph = diagram('sequence').participant('Desk').participant('Queue').participant('Parcel')
    .message('Desk','Queue','prepare').pageBreak('Load')
    .message('Desk','Parcel','create', { kind: 'create' })
    .message('Parcel','Desk','available', { kind: 'reply' }).pageBreak('Release')
    .message('Desk','Parcel','remove', { kind: 'destroy' });
  const [before, created, destroyed] = await renderPages(graph);
  assert.doesNotMatch(before.svg, /data-participant="Parcel"/);
  assert.match(created.svg, /data-participant="Parcel"/);
  assert.doesNotMatch(created.svg, /data-sequence-destruction="Parcel"/);
  assert.match(destroyed.svg, /data-sequence-destruction="Parcel"/);
  assert.equal(destroyed.layout.lifelines[2].end, destroyed.layout.destructions[0].y);
  assert.deepEqual(axes(before), axes(destroyed));
});

test('continued fragments keep their boundary while the opening guard and tab stay on the original page', async () => {
  const graph = diagram('sequence').participant('Desk').participant('Queue').fragment('opt', [
    { guard: 'ready', build: b => b.message('Desk','Queue','check').pageBreak('Result')
      .reference(['Desk','Queue'], 'Follow up').message('Queue','Desk','done') },
  ], { label: 'Confirmation' });
  const [first, second] = await renderPages(graph);
  assert.equal(first.layout.frames[0].continued, undefined);
  assert.equal(second.layout.frames[0].continued, true);
  assert.deepEqual(second.layout.frames[0].headerLines, []);
  assert.match(first.svg, /\[ready\]/);
  assert.doesNotMatch(second.svg, /\[ready\]/);
  assert.match(second.svg, /data-sequence-reference="true"/);
  assert.ok(second.layout.frames[0].height > 0);
});

test('each logical page supplies its own measured scene to the physical grid', async () => {
  const graph = pickupPages({ exportOptions: { dpi: 120, pages: { columns: 3, rows: 2 } } });
  const whole = await render(graph);
  assert.deepEqual(whole.pageExports, {
    kind: 'logical', logicalCount: 2, tilesPerPage: 6, count: 12, columns: 3, rows: 2,
    order: 'logical pages, then down each column',
  });
  const tile = renderPageFromResult(whole, 10);
  assert.deepEqual([tile.page.number, tile.page.column, tile.page.row, tile.page.logical.number], [10,1,1,2]);
  assert.equal(tile.page.logical.title, 'Complete pickup');
  assert.equal(tile.sourceExport.dpi, 120);
  const png = svgToPng(tile.svg);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [tile.width, tile.height]);
});

test('blank pages retain their titles and streaming keeps one bounded interaction', async () => {
  const graph = diagram('sequence').participant('A').participant('B')
    .message('A','B','begin').pageBreak('Blank').pageBreak('Resume').message('B','A','end');
  const stream = iteratePages(graph);
  const results = [];
  for await (const page of stream) results.push(page);
  assert.deepEqual(results.map(view => view.layout.rows.length), [1,0,1]);
  assert.match(results[1].svg, /Blank/);
  assert.match(results[2].svg, /Resume/);
  await assert.rejects(renderPages(graph, { maxPages: 1 }), /3 pages, above maxPages 1/);
});

test('the first painted row sets the page clearance while anchored intervals follow their sending rows', async () => {
  for (const renderer of rendererNames) {
    const options = { renderer };
    const builder = diagram('sequence').participant('Desk').participant('Tray')
      .message('Desk', 'Tray', 'Request authorization', { anchor: 'request' }).pageBreak('Archive');
    const plain = builder.message('Tray', 'Desk', 'File the signed receipt', { anchor: 'signed', kind: 'reply' }).build();
    const duration = { type: 'duration', from: 'request', to: 'signed', label: 'Authorization interval' };
    const whole = await render({ ...plain, events: [...plain.events, duration] }, options);
    const bare = await render(plain, options);
    const selected = renderPageFromResult(whole, 2).layout;
    const send = selected.rows[0];
    const [interval] = selected.durations;
    assert.equal(send.y, whole.layout.interactionTop + 20 + 26 + 5);
    assert.equal(interval.toY, send.y);
    assert.ok(interval.continuedFrom && !interval.continuedTo);
    assert.deepEqual(selected.rows, renderPageFromResult(bare, 2).layout.rows);
    assert.deepEqual(whole.layout.rows, bare.layout.rows);

    const reference = { type: 'reference', over: ['Desk', 'Tray'], label: 'Confirm custody' };
    const withReference = await render({ ...plain, events: [...plain.events.slice(0, 2), reference, plain.events[2]] }, options);
    const afterReference = renderPageFromResult(withReference, 2).layout;
    assert.equal(afterReference.references[0].y, withReference.layout.interactionTop + 20);
    assert.ok(afterReference.rows[0].y - afterReference.references[0].y > afterReference.references[0].height);
  }
});
