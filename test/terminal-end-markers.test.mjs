import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderText } from '@inkstick/core';

function diagram(target, headColor, source) {
  return {
    version: 1, type: 'class', direction: 'right',
    nodes: [{ id: 'Depot', kind: 'class' }, { id: 'Archive', kind: 'class' }],
    edges: [{ from: 'Depot', to: 'Archive', kind: 'view-connection',
      endNotation: { ...(source && { source }), target }, ...(headColor && { style: { headColor } }) }],
  };
}

for (const [format, shaft, glyphs] of [
  ['atxt', '---------', ['#', '+', 'Y', '*', 'X']],
  ['utxt', '─────────', ['□', '⊕', 'Y', '●', 'X']],
]) {
  test(`${format} projects the structural endpoint glyphs into one cell`, async () => {
    const names = ['square', 'encircled-plus', 'crow-foot', 'filled-circle', 'non-navigable'];
    for (const [index, name] of names.entries()) {
      const result = await renderText(diagram(name), { format });
      assert.ok(result.text.includes(shaft + glyphs[index]), name);
      assert.equal(result.model.edges[0].endNotation.target, name);
    }
    const opposing = await renderText(diagram('square', undefined, 'non-navigable'), { format });
    assert.ok(opposing.text.includes('X' + shaft + glyphs[0]));
  });

  test(`${format} keeps the shaft when a named arrow head is suppressed`, async () => {
    const result = await renderText(diagram('square', 'none'), { format });
    assert.ok(result.text.includes(shaft + (format === 'atxt' ? '+' : '┤')));
    assert.ok(!result.text.includes(shaft + glyphs[0]));
  });
}
