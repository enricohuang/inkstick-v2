import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  diagram, extractDiagramMetadata, parseModel, render, rendererNames, renderPageFromResult, renderText, SequenceViewSchema,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-hidden-footboxes.json', import.meta.url), 'utf8'));
const footboxes = svg => [...svg.matchAll(/data-footbox="([^"]+)"/g)].map(match => match[1]);
const headers = svg => [...svg.matchAll(/data-participant="([^"]+)"/g)].map(match => match[1]);
const { view: hiddenView, ...visible } = example;
const roster = ['Desk', 'Register'];

test('the public Sequence view schema accepts explicit show and hide booleans', () => {
  assert.deepEqual(SequenceViewSchema.parse({ footbox: true }), { footbox: true });
  assert.deepEqual(SequenceViewSchema.parse({ footbox: false }), { footbox: false });
});

test('an omitted footbox option leaves the canonical view optional', () => {
  assert.equal(parseModel(visible).view, undefined);
});

test('the canonical Sequence model rejects a nonboolean footbox option', () => {
  assert.equal(SequenceViewSchema.safeParse({ footbox: 'hidden' }).success, false);
});

test('the builder can hide the repeated footer labels through its view options', () => {
  const built = diagram('sequence', { view: hiddenView }).participant('Desk').build();
  assert.deepEqual(built.view, hiddenView);
});

test('default and hidden footboxes describe exactly the same canonical occurrences', () => {
  assert.deepEqual(parseModel(example).events, parseModel(visible).events);
});

test('recoverable SVG metadata retains a hidden canonical footbox', async () => {
  const { svg } = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.view, hiddenView);
});

test('terminal renderings omit the repeated roster when footboxes are hidden', async () => {
  const source = { ...visible, participants: [{ id: 'Desk', label: 'Desk' }], events: [
    { type: 'message', from: 'Desk', to: 'Desk', label: 'Record the receipt' },
  ] };
  const shown = await renderText(source, { format: 'atxt' });
  const hidden = await renderText({ ...source, view: hiddenView }, { format: 'atxt' });
  assert.equal([...shown.text.matchAll(/Desk/g)].length, 2);
  assert.equal([...hidden.text.matchAll(/Desk/g)].length, 1);
});

test('a framed Sequence view can independently hide the footbox row', async () => {
  const mainframe = { label: 'Dispatch' };
  const shown = (await render({ ...visible, mainframe })).layout;
  const hidden = (await render({ ...example, mainframe })).layout;
  assert.ok(shown.mainframe.height > hidden.mainframe.height);
  assert.equal(shown.mainframe.height - hidden.mainframe.height, shown.height - hidden.height);
});

for (const renderer of rendererNames) {
  test(`${renderer} repeats the participant roster independently of a destroyed Lifeline`, async () => {
    const image = await render(visible, { renderer });
    assert.deepEqual(footboxes(image.svg), roster);
    const marker = image.layout.destructions.find(mark => mark.participant === 'Register');
    assert.ok(marker.y < image.layout.footboxY);
    assert.equal(image.layout.lifelines.find(line => line.participant.id === 'Register').end, marker.y);
  });

  test(`${renderer} hides the footer without moving Lifelines, messages or their destruction markers`, async () => {
    const shown = await render(visible, { renderer });
    const hidden = await render(example, { renderer });
    assert.deepEqual(footboxes(hidden.svg), []);
    assert.equal(hidden.layout.footboxY, undefined);
    assert.deepEqual(hidden.layout.lifelines, shown.layout.lifelines);
    assert.deepEqual(hidden.layout.rows, shown.layout.rows);
    assert.deepEqual(hidden.layout.destructions, shown.layout.destructions);
    assert.equal(shown.layout.height - hidden.layout.height,
      Math.max(...shown.layout.lifelines.map(line => line.headerHeight)));
  });

  test(`${renderer} includes footboxes on every selected page by default`, async () => {
    const shown = await render(visible, { renderer });
    const hidden = await render(example, { renderer });
    for (const number of [1, 2]) {
      const page = renderPageFromResult(shown, number);
      const unboxed = renderPageFromResult(hidden, number);
      assert.deepEqual(footboxes(page.svg), roster);
      assert.deepEqual(footboxes(unboxed.svg), []);
      assert.equal(unboxed.layout.footboxY, undefined);
      assert.equal(page.layout.height - unboxed.layout.height, Math.max(...page.layout.lifelines.map(line => line.headerHeight)));
    }
  });

  test(`${renderer} draws the footbox before a later page receives its first creation message`, async () => {
    const spawned = { ...visible, events: [
      { type: 'message', from: 'Desk', to: 'Desk', label: 'Prepare' },
      { type: 'page-break', title: 'Open' },
      { type: 'message', kind: 'create', from: 'Desk', to: 'Register', label: 'Open publication register' },
    ] };
    const image = await render(spawned, { renderer });
    const first = renderPageFromResult(image, 1);
    assert.deepEqual(headers(first.svg), ['Desk']);
    assert.deepEqual(footboxes(first.svg), roster);
  });

  test(`${renderer} treats explicit show the same as the default visible footbox`, async () => {
    const shown = await render(visible, { renderer, metadata: false });
    const explicit = await render({ ...visible, view: { footbox: true } }, { renderer, metadata: false });
    assert.equal(explicit.svg, shown.svg);
  });
}
