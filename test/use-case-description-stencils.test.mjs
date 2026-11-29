import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { descriptionShapeDefinitions, diagram, exportXmi, layoutGraph, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/use-case-description-stencils.json', import.meta.url), 'utf8'));

test('canonical Use Case stencils preserve typed identities and Include', () => {
  const model = diagram('use-case').description('usecase', 'review').description('usecase-business', 'close').build();
  assert.deepEqual(model.nodes.map(node => node.kind), ['usecase', 'usecase']);
  assert.equal(descriptionShapeDefinitions['usecase-business'].keyword, 'usecase/');
  const xmi = exportXmi(example);
  assert.equal((xmi.xml.match(/xmi:type="uml:UseCase"/g) ?? []).length, 2);
  assert.match(xmi.xml, /xmi:type="uml:Include"/);
  assert.equal(xmi.relationshipCount, 2);
});

for (const renderer of rendererNames) {
  test(`${renderer} inserts titled separator strokes around the measured Use Case heading`, async () => {
    const { svg, layout } = await render(example, { renderer });
    assert.match(svg, /data-business-usecase-slash="true"/);
    assert.match(svg, /data-frame-pattern="dots"/);
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const separator = [...document.getElementsByTagName('g')]
      .find(group => group.getAttribute('data-description-separator') === 'double');
    assert.equal(separator.getElementsByTagName('path').length, 4);
    const title = [...document.getElementsByTagName('text')].find(row => row.textContent === 'Approved');
    assert.equal(title.getAttribute('text-anchor'), 'middle');
    assert.ok(layout.nodes[1].height > layout.nodes[2].height);
  });

  test(`${renderer} attaches a graphical edge to the Use Case ellipse`, async () => {
    const input = diagram('use-case').description('usecase', 'verify', 'Verify a signed receipt').usecase('close')
      .viewConnect('verify', 'close', { layout: { direction: 'up' } }).build();
    const { nodes, edges } = await layoutGraph(input, { renderer });
    const [verify] = nodes, [tip] = edges[0].points;
    assert.ok(Math.abs(tip.x - verify.x - verify.width / 2) < 0.001);
    assert.equal(tip.y, verify.y);
  });
}
