import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/participant-caption-typography.json', import.meta.url), 'utf8'));
const rootOf = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

test('participant font validation reports the caption slot', () => {
  const receipt = validate({
    type: 'sequence', participants: [{ id: 'Gate', style: { text: { font: 'Missing Freight Typeface' } } }], events: [],
  });
  assert.equal(receipt.ok, false);
  assert.ok(receipt.diagnostics.some(diagnostic => diagnostic.path === 'participants.0.style.text.font'));
  const view = diagram('sequence').participant('Gate', 'Freight gate', { style: { text: { size: 24, bold: true } } }).build();
  assert.deepEqual(view.participants[0].style.text, { size: 24, bold: true });
});

for (const renderer of rendererNames) {
  test(renderer + ' measures and paints participant typography in the head and footbox', async () => {
    const options = { renderer };
    const control = { ...sample, participants: sample.participants.map(({ style, ...participant }) => participant) };
    const [styled, plain] = await Promise.all([render(sample, options), render(control, options)]);
    assert.ok(styled.layout.lifelines[0].headerHeight > plain.layout.lifelines[0].headerHeight);
    assert.deepEqual(styled.layout.lifelines.map(row => row.participant.id), ['Desk', 'Yard']);
    const root = rootOf(styled.svg);
    const captions = Array.from(root.getElementsByTagName('text')).filter(text => text.textContent === 'Approval desk');
    assert.equal(captions.length, 2);
    assert.ok(captions.every(text => text.getAttribute('font-family') === 'Inkstick Mono' &&
      text.getAttribute('font-size') === '26' && text.getAttribute('fill') === '#28546d'));
    const links = Array.from(root.getElementsByTagName('a')).filter(el => el.getAttribute('href') === 'https://example.org/approval');
    assert.equal(links.length, 2);
    for (const link of links) {
      assert.ok(Array.from(link.getElementsByTagName('text')).some(node => node.getAttribute('fill') === '#863f5a'));
      assert.ok(Array.from(link.getElementsByTagName('path')).some(path => path.getAttribute('stroke-dasharray') === '3 2'));
    }
  });

  test(renderer + ' wraps selected typography and leaves an explicit blank header empty', async () => {
    const input = {
      type: 'sequence', participants: [
        { id: 'Desk', header: 'Inspection manifest approval', style: { text: { size: 24, wrapWidth: 90 } } },
        { id: 'Gate', header: '', style: { text: { size: 36, color: '#28546d' } } },
      ],
      events: [{ type: 'message', from: 'Desk', to: 'Gate', label: 'Dispatch' }],
    };
    const [wrapped, wide] = await Promise.all([
      render(input, { renderer }),
      render({ ...input, participants: [
        { ...input.participants[0], style: { text: { size: 24, wrapWidth: 0 } } }, input.participants[1],
      ] }, { renderer }),
    ]);
    assert.ok(wrapped.layout.lifelines[0].label.length > 1);
    assert.equal(wide.layout.lifelines[0].label.length, 1);
    assert.deepEqual(wrapped.layout.lifelines[1].label, []);
  });
}
