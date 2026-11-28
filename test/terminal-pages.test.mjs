import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { iterateTextPages, parseText, renderText, renderTextPage, renderTextPages } from '@inkstick/core';
import { TerminalCanvas } from '../dist/render/terminal-canvas.js';

const source = await readFile(new URL('../examples/sequence-page-templates.ink', import.meta.url), 'utf8');
const captionSource = 'title Pickup %page% of %lastpage%\nCrew -> Desk: Obtain label\nnewpage Review %page% of %lastpage%\nDesk --> Crew: Confirm label';
const grid = { columns: 2, rows: 2, margin: 59 };

test('logical views select only their messages and resolve title, header and footer', async () => {
  const original = parseText(source);
  const pages = await renderTextPages(source);
  assert.deepEqual(pages.map(result => result.page.logical.title ?? null), [
    'Dispatch review 1 of 3', 'Route follow-up 2 of 3', null,
  ]);
  for (const [index, result] of pages.entries()) {
    assert.equal(result.page.number, index + 1);
    assert.equal(result.page.count, 3);
    assert.match(result.text, /Parcel operations/);
    assert.ok(result.text.includes(`Sheet ${index + 1} of 3`));
    assert.deepEqual(result.model, original);
  }
  assert.equal((await renderTextPage(source, 2)).text, pages[1].text);
  assert.match((await renderText(source)).text, /%page%/);
});

test('logical pages retain exact message membership while whole text includes both', async () => {
  const [first, second] = await renderTextPages(captionSource);
  assert.match(first.text, /Pickup 1 of 2[\s\S]*Obtain label/);
  assert.doesNotMatch(first.text, /Confirm label/);
  assert.match(second.text, /Review 2 of 2[\s\S]*Confirm label/);
  assert.doesNotMatch(second.text, /Obtain label/);
  const whole = await renderText(captionSource);
  assert.match(whole.text, /Obtain label[\s\S]*Confirm label/);
  assert.equal(whole.page, undefined);
});

test('combined logical and physical page identity is one-based and column-major', async () => {
  const model = { ...parseText(captionSource), exportOptions: { pages: grid, scale: 3, dpi: 300 } };
  const pages = await renderTextPages(model);
  assert.deepEqual(pages.map(({ page }) => [page.number, page.count, page.logical.number, page.column, page.row]), [
    [1,8,1,0,0], [2,8,1,0,1], [3,8,1,1,0], [4,8,1,1,1],
    [5,8,2,0,0], [6,8,2,0,1], [7,8,2,1,0], [8,8,2,1,1],
  ]);
  assert.equal((await renderTextPage(model, 6)).text, pages[5].text);
  assert.equal((await renderTextPages({ ...model, exportOptions: { pages: { columns: 2, rows: 2 } } }))[5].text, pages[5].text);
});

test('Class tile metadata has no logical view and matches streamed and single selection', async () => {
  const model = parseText('class Account\nclass Role\nAccount --> Role');
  const input = { ...model, exportOptions: { pages: grid } };
  const all = await renderTextPages(input, { format: 'atxt' });
  assert.equal(all.length, 4);
  assert.equal(all[0].page.logical, undefined);
  assert.deepEqual(await renderTextPage(input, 3, { format: 'atxt' }), all[2]);
  const streamed = [];
  for await (const part of iterateTextPages(input, { format: 'atxt' })) streamed.push(part);
  assert.deepEqual(streamed, all);
});

test('streamed text models are independent and preserve canonical page templates', async () => {
  const pages = iterateTextPages(captionSource);
  const first = (await pages.next()).value;
  first.model.events[1].title = 'Modified by caller';
  first.model.title = 'Changed';
  const second = (await pages.next()).value;
  assert.equal(second.model.title, 'Pickup %page% of %lastpage%');
  assert.match(second.text, /Review 2 of 2/);
  await pages.return();
});

test('bounded collection and page index errors happen before drawing selected tiles', async () => {
  await assert.rejects(renderTextPages(source, { maxPages: 1 }), /3 pages, above maxPages 1/);
  await assert.rejects(renderTextPages(source, { maxPages: 0 }), /positive safe integer/);
  await assert.rejects(renderTextPage(source, 4), /from 1 through 3/);
  await assert.rejects(renderTextPage(source, 1.5), /from 1 through 3/);
  assert.equal((await renderTextPage('footer Page %page% of %lastpage%\nCrew -> Desk: raw %page%', 1)).page.logical.number, 1);
});

test('physical cell crops omit both halves of a wide grapheme and retain later glyphs', () => {
  const canvas = new TerminalCanvas('utxt');
  canvas.text('A貨B', 0, 0, undefined, 'left');
  assert.equal(canvas.output().text, 'A貨B\n');
  assert.equal(canvas.output({ x: 0, y: 0, width: 2, height: 1 }).text, 'A\n');
  assert.equal(canvas.output({ x: 2, y: 0, width: 2, height: 1 }).text, 'B\n');
});
