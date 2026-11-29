import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, parseModel, render, rendererNames, renderPageFromResult, SequenceEventSchema,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-execution-paints.json', import.meta.url), 'utf8'));
const painted = example.events[1].style;
const gradient = example.events[3].style.background;
const views = (svg, execution) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.getAttribute('data-execution-key') === execution);
const attribute = (group, key) => new Set(Array.from(group.getElementsByTagName('*')).map(node => node.getAttribute(key)).filter(Boolean));
const source = style => {
  const input = structuredClone(example);
  input.events[1].style = style;
  return input;
};

test('the schema preserves canonical activation paint on its opening event', () => {
  const open = SequenceEventSchema.parse({ type: 'activate', participant: 'Register', style: painted });
  assert.deepEqual(open.style, painted);
});

test('a deactivation retains its identity and requires paint on the corresponding activation', () => {
  assert.equal(SequenceEventSchema.safeParse({ type: 'deactivate', participant: 'Register', style: painted }).success, false);
});

test('unknown paint fields remain invalid on an activation', () => {
  const open = { type: 'activate', participant: 'Register', style: { opacity: 0.5 } };
  assert.equal(SequenceEventSchema.safeParse(open).success, false);
});

test('the JSON model copies nested gradient paint without changing keyed execution events', () => {
  const result = parseModel(example);
  assert.deepEqual(result.events[3].style.background, gradient);
  assert.equal(result.events[3].execution, 'compare');
  assert.equal(result.events[6].execution, 'compare');
});

test('the builder can give a keyed execution the same style as canonical JSON', () => {
  const model = diagram('sequence').participant('Register')
    .activate('Register', painted, 'delivery').deactivate('Register', 'delivery').build();
  assert.deepEqual(model.events, [
    { type: 'activate', participant: 'Register', style: painted, execution: 'delivery' },
    { type: 'deactivate', participant: 'Register', execution: 'delivery' },
  ]);
});

test('the builder keeps its execution key in the third argument when paint is omitted', () => {
  const model = diagram('sequence').participant('Register')
    .activate('Register', undefined, 'delivery').deactivate('Register', 'delivery').build();
  assert.deepEqual(model.events[0], { type: 'activate', participant: 'Register', execution: 'delivery' });
});

test('an authored empty style survives canonical normalization', () => {
  assert.deepEqual(parseModel(source({})).events[1].style, {});
});

test('drawing metadata round-trips both paints and their execution keys', async () => {
  const { svg } = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.events[1], example.events[1]);
  assert.deepEqual(model.events[3], example.events[3]);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints each nested span using its own independent opening style`, async () => {
    const { layout, svg } = await render(example, { renderer, metadata: false });
    assert.deepEqual(layout.executions.map(span => [span.execution, span.depth, span.style]), [
      ['delivery', 0, painted], ['compare', 1, example.events[3].style],
    ]);
    const outer = views(svg, 'delivery')[0];
    const inner = views(svg, 'compare')[0];
    assert.ok(attribute(outer, 'fill').has('#f0d5e4'));
    assert.ok(attribute(outer, 'stroke').has('#4d315e'));
    assert.ok(attribute(outer, 'stroke-width').has('3'));
    assert.ok([...attribute(inner, 'fill')].some(color => color.startsWith('url(#inkstick-gradient-')));
    assert.ok(attribute(inner, 'stroke-dasharray').has('3 4'));
  });

  test(`${renderer} retains the opening style on each selected page`, async () => {
    const image = await render(example, { renderer });
    for (const page of [1, 2]) {
      const { svg, layout } = renderPageFromResult(image, page);
      assert.equal(views(svg, 'delivery').length, 1);
      assert.equal(views(svg, 'compare').length, 1);
      assert.deepEqual(layout.executions.find(span => span.execution === 'delivery').style, painted);
      assert.ok(attribute(views(svg, 'delivery')[0], 'fill').has('#f0d5e4'));
    }
  });

  test(`${renderer} uses the drawing palette for an unstyled execution`, async () => {
    const { svg } = await render(source(undefined), { renderer });
    const group = views(svg, 'delivery')[0];
    assert.ok(attribute(group, 'fill').has(renderer === 'inkstick' ? '#edf5ff' : '#a5d8ff'));
    assert.ok(attribute(group, 'stroke').has(renderer === 'inkstick' ? '#315d91' : '#1971c2'));
  });

  test(`${renderer} can hide a fill without hiding its outline`, async () => {
    const { svg } = await render(source({ color: '#4d315e', background: '#f0d5e4', fill: 'none' }), { renderer });
    const group = views(svg, 'delivery')[0];
    assert.ok(!attribute(group, 'fill').has('#f0d5e4'));
    assert.ok(attribute(group, 'stroke').has('#4d315e'));
  });

  test(`${renderer} uses the stroke theme while retaining an independently authored background`, async () => {
    const { svg } = await render(source({ color: 'red', background: 'yellow' }), { renderer });
    const group = views(svg, 'delivery')[0];
    assert.ok(attribute(group, 'fill').has('#ffff00'));
    assert.ok(attribute(group, 'stroke').has(renderer === 'inkstick' ? '#a64b51' : '#e03131'));
  });
}
