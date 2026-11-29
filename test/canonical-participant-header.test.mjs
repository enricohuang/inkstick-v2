import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, exportXmi, extractDiagramMetadata, render, rendererNames, validate,
} from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/canonical-participant-header.json', import.meta.url)));
const readSvg = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

test('the Sequence builder retains empty display and decoration independently of identity', () => {
  const model = diagram('sequence').participant('Ledger', 'Archive ledger', { header: '', headerUnderline: true }).build();
  assert.deepEqual([model.participants[0].id, model.participants[0].label, model.participants[0].header,
    model.participants[0].headerUnderline], ['Ledger', 'Archive ledger', '', true]);
  assert.equal(validate({ ...model, participants: [{ id: 'Ledger', headerUnderline: 'underline' }] }).ok, false);
});

test('rich participant headers share ordinary caption validation', () => {
  const model = structuredClone(sample);
  model.participants[0].header = '[[gopher://example.org/review Gopher]]';
  const result = validate(model);
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.some(d => d.path === 'participants.0.header' && d.code === 'rich-text-unsupported'));
});

for (const renderer of rendererNames) {
  test(`${renderer} shows the measured captions and keeps the unnamed linked box compact`, async () => {
    const image = await render(sample, { renderer, metadata: true });
    const control = await render({ ...sample, participants: sample.participants.map(({ headerUnderline, ...item }) => item) }, { renderer });
    assert.deepEqual([image.width, image.height], [control.width, control.height]);
    assert.equal(image.layout.lifelines.find(line => line.participant.id === 'Ledger').width, 32);
    assert.deepEqual(image.layout.lifelines.find(line => line.participant.id === 'Ledger').label, []);
    const root = readSvg(image.svg);
    const painted = Array.from(root.getElementsByTagName('text')).map(node => node.textContent);
    for (const label of ['Dispatch desk', 'Manifest review', 'Check manifest signature']) assert.ok(painted.includes(label), label);
    for (const semanticLabel of ['Archive ledger', 'Receiving Desk']) assert.ok(!painted.includes(semanticLabel), semanticLabel);
    const decorators = Array.from(root.getElementsByTagName('g')).filter(node => node.getAttribute('data-participant-underline') === 'true');
    assert.equal(decorators.length, 2);
    for (const group of decorators) {
      assert.equal(group.getAttribute('data-participant-caption'), 'Desk');
      const paths = Array.from(group.getElementsByTagName('path'));
      assert.equal(paths.length, 2);
      assert.ok(paths.every(path => !path.hasAttribute('stroke-dasharray')));
    }
    assert.match(image.svg, /href="https:\/\/example\.org\/ledger"/);
    assert.deepEqual(extractDiagramMetadata(image.svg).model, validate(sample).diagram);
    assert.deepEqual(exportXmi(sample).model.events.map(({ from, to }) => [from, to]), [['Desk', 'Ledger'], ['Ledger', 'Desk']]);
  });
}
