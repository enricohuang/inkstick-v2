import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render, renderPages } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/document-mainframe-role-rules.json', import.meta.url), 'utf8'));

test('outer and inner Sequence frames resolve against distinct authored scopes', async () => {
  const model = parseModel(sample);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer, metadata: true });
    assert.equal(layout.mainframe.style.color, 'navy');
    assert.equal(layout.mainframe.headerStyle.inherit, false);
    assert.equal(layout.mainframe.headerStyle.background, 'lightblue');
    assert.equal(layout.mainframe.rows[0].appearance.style.color, 'purple');
    assert.equal(layout.mainframe.rows[0].appearance.style.bold, true);
    assert.equal(layout.frames[0].style.color, 'green');
    assert.equal(layout.frames[0].headerStyle, undefined);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('the outer header role supplies the default face and inline caption fields override it', async () => {
  const graph = { type: 'class', nodes: [{ kind: 'class', id: 'Receipt' }],
    mainframe: { label: 'Parcel receipts', labelTextStyle: { color: 'teal' } },
    styleRules: [
      { selector: { target: 'frame-header', kind: 'mainframe' }, style: { text: { size: 23, color: 'purple' } } },
      { selector: { target: 'frame', kind: 'mainframe', diagram: 'object' }, style: { color: 'red' } },
    ],
  };
  const { document } = await render(graph);
  const frame = document.mainframe;
  assert.equal(frame.rows[0].appearance.size, 23);
  assert.equal(frame.rows[0].appearance.style.color, 'teal');
  assert.equal(frame.style, undefined);
});

test('selected logical pages reuse the same scoped mainframe caption and axes', async () => {
  const pages = await renderPages(sample);
  assert.equal(pages.length, 2);
  assert.ok(pages.every(page => page.layout.mainframe.rows[0].appearance.size === 20));
  assert.deepEqual(pages[0].layout.lifelines.map(line => line.x), pages[1].layout.lifelines.map(line => line.x));
});
