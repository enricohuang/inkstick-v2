import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-message-gradients.json', import.meta.url), 'utf8'));
const [inspect, acknowledge] = example.events;
const strokes = svg => {
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const gradients = new Map(Array.from(xml.getElementsByTagName('linearGradient'), item => [item.getAttribute('id'), item]));
  const group = id => Array.from(xml.getElementsByTagName('g')).find(item => item.getAttribute('data-message') === id);
  return { gradients, group };
};
const stops = gradient => Array.from(gradient.getElementsByTagName('stop'), item => item.getAttribute('stop-color'));
const reference = value => /^url\(#([^)]+)\)$/.exec(value)?.[1];
const gradientPaints = (group, gradients) => Array.from(group.getElementsByTagName('*')).flatMap(el =>
  [el.getAttribute('fill'), el.getAttribute('stroke')].flatMap(value => {
    const id = reference(value);
    return id ? [stops(gradients.get(id))] : [];
  }));

for (const renderer of rendererNames) {
  test(`${renderer} uses separate SVG paint servers for a flat shaft and its head`, async () => {
    const settings = { renderer, metadata: false };
    const rendered = await render(example, settings);
    const { gradients, group } = strokes(rendered.svg);
    assert.deepEqual([...gradients.values()].map(stops),
      [['#bd2922', '#294ba7'], ['#2a7947', '#c7851a'], ['#873b9e', '#2d687a']]);
    for (const gradient of gradients.values()) {
      assert.equal(gradient.getAttribute('gradientUnits'), 'userSpaceOnUse');
      assert.ok(gradient.getAttribute('x1') !== gradient.getAttribute('x2') ||
        gradient.getAttribute('y1') !== gradient.getAttribute('y2'));
    }
    const body = group('inspect').getElementsByTagName('path')[0];
    const head = group('inspect').getElementsByTagName('polygon')[0];
    assert.deepEqual(stops(gradients.get(reference(body.getAttribute('stroke')))), ['#bd2922', '#294ba7']);
    assert.deepEqual(stops(gradients.get(reference(head.getAttribute('fill')))), ['#2a7947', '#c7851a']);
    const reply = Array.from(group('acknowledge').getElementsByTagName('path'));
    assert.ok(reply.some(path => path.getAttribute('stroke') === '#364654'));
    assert.equal(rendered.layout.rows[1].receiveY - rendered.layout.rows[1].y, 24);
    assert.equal(rendered.svg, (await render(example, settings)).svg);
  });

  test(`${renderer} inherits endpoint paint and keeps an explicitly cleared shaft scalar`, async () => {
    const styleRules = [{ selector: { target: 'message' }, style: { strokeGradient: inspect.style.strokeGradient } }];
    const direct = { ...inspect, style: { color: '#364654' } };
    const inherited = await render({ ...example, styleRules, events: [direct] }, { renderer, metadata: false });
    const a = strokes(inherited.svg);
    assert.ok(gradientPaints(a.group('inspect'), a.gradients).every(pair => pair[0] === '#bd2922'));
    assert.ok(gradientPaints(a.group('inspect'), a.gradients).length >= 2);

    const cleared = { ...direct, from: { kind: 'found', side: 'left' },
      style: { color: '#364654', strokeGradient: null, headGradient: inspect.style.headGradient } };
    const drawing = await render({ ...example, styleRules, events: [cleared] }, { renderer, metadata: false });
    const b = strokes(drawing.svg);
    assert.ok(gradientPaints(b.group('inspect'), b.gradients).every(pair => pair[0] === '#2a7947'));
    assert.ok(b.group('inspect').getElementsByTagName('g').length > 0);
    assert.ok(b.group('inspect').getElementsByTagName('path')[0].getAttribute('stroke') === '#364654');
  });
}

test('the Sequence builder and drawing XMI retain gradient intent and explicit resets', () => {
  const model = diagram('sequence').participant('Desk').participant('Records')
    .message('Desk', 'Records', 'Inspect the signed release', { style: inspect.style })
    .message('Records', 'Desk', 'Acknowledge the filing', { kind: 'reply', style: acknowledge.style })
    .build();
  assert.deepEqual(exportXmi(model).model.events.map(event => event.style), model.events.map(event => event.style));
  assert.equal(model.events[1].style.headGradient, null);
  assert.equal(validateModel({ ...example, events: [{ ...inspect, style: { headGradient: {
    ...inspect.style.headGradient, from: 'unknown-observed-color',
  } } }] }).ok, false);
});
