import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-spot-style.json', import.meta.url), 'utf8'));

test('Sequence spot styles are bound to their participants and validate registered fonts', () => {
  const view = validateModel(example);
  assert.ok(view.ok, JSON.stringify(view.diagnostics));
  const invalid = structuredClone(example);
  invalid.participants[0].spotStyle.text.font = 'Unused face';
  assert.equal(validateModel(invalid).diagnostics[0].path, 'participants.0.spotStyle.text.font');
  const { model } = exportXmi(example);
  assert.deepEqual(model.participants.map(participant => participant.spotStyle), example.participants.map(participant => participant.spotStyle));
  assert.deepEqual(model.events.map(event => [event.from, event.to]), [['Clerk', 'Archive'], ['Archive', 'Clerk']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} fits the ring and captions in both headers and footboxes`, async () => {
    const { layout, svg } = await render(example, { renderer, metadata: false });
    const [clerk, archive] = layout.lifelines;
    assert.equal(clerk.spotMetrics.width, 45);
    assert.equal(clerk.spotMetrics.reserve, 53);
    assert.equal(archive.spotMetrics.radius, 0);
    assert.ok(clerk.headerHeight >= clerk.spotMetrics.height + 22);
    assert.ok(svg.includes('#41655e'));
    assert.ok((svg.match(/data-frame-pattern="dots"/g) ?? []).length >= 2);
    assert.ok((await render(example, { renderer, metadata: false })).svg === svg);
  });
}
