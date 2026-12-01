import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-track-panels.json', import.meta.url), 'utf8'));
const descendants = (element, tag) => Array.from(element.getElementsByTagName(tag));

for (const renderer of rendererNames) test(`Timing panel ownership and paint order in ${renderer}`, async () => {
  const { layout, svg } = await render(model, { renderer });
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const groups = descendants(xml, 'g');
  const first = groups.findIndex(group => group.getAttribute('data-timing-panel') === 'Probe');
  const second = groups.findIndex(group => group.getAttribute('data-timing-panel') === 'Receipt');
  const highlight = groups.findIndex(group => group.getAttribute('data-timing-highlight') === '0');
  const probe = groups.findIndex(group => group.getAttribute('data-track') === 'Probe');
  const receipt = groups.findIndex(group => group.getAttribute('data-track') === 'Receipt');
  assert.ok(0 <= first && first < second && second < highlight && highlight < probe && probe < receipt);
  for (const [index, color] of [[first, '#dceeff'], [second, '#fff7dc']]) {
    assert.deepEqual(descendants(groups[index], 'path').map(path => [path.getAttribute('fill'), path.getAttribute('stroke')]), [[color, 'none']]);
  }
  assert.ok(descendants(groups[receipt], 'path').some(path => path.getAttribute('fill') === '#cce8d8'));
  assert.deepEqual(layout.tracks.map(track => track.intervals[1].from), [8, 14]);

  const clear = structuredClone(model);
  delete clear.styleRules[0].style.background;
  delete clear.tracks[1].style.background;
  const bare = await render(clear, { renderer });
  assert.doesNotMatch(bare.svg, /data-timing-panel=/);
  assert.deepEqual(bare.layout.tracks.map(track => track.stateY), layout.tracks.map(track => track.stateY));
});
