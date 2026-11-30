import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, parseText, render, resolveStyle } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-workflow-note-style.ink', import.meta.url), 'utf8');

test('note role rules preserve source order and merge inline paint property by property', async () => {
  const diagram = parseText(source);
  assert.deepEqual(diagram.styleRules.map(rule => rule.selector.target), Array(5).fill('note'));
  const notes = diagram.nodes.filter(row => row.kind === 'note');
  assert.ok(notes.every(note => note.styleClasses[0] === 'audit' && note.stereotype === undefined));
  assert.deepEqual(parseModel(JSON.parse(JSON.stringify(diagram))), diagram);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const drawing = await render(source, { renderer, metadata: true });
    const measured = drawing.layout.nodes.filter(row => row.node.kind === 'note');
    assert.equal(measured[0].node.style.background.toLowerCase(), '#ebf2f8');
    assert.equal(measured[1].node.style.background, 'pink');
    assert.equal(measured[1].node.style.color.toLowerCase(), '#32547c');
    assert.equal(measured[0].node.style.width, 2);
    assert.ok(measured[0].header.length > 1);
    assert.ok(measured[0].header.every(row => row.width <= 155));
    assert.deepEqual(extractDiagramMetadata(drawing.svg).model, diagram);
    const ordinary = drawing.layout.nodes.find(row => row.node.kind === 'action');
    assert.equal(ordinary.node.style?.background, undefined);
  }
});

test('canonical note selectors can address a presentation class on a standalone note', async () => {
  const rule = { selector: { target: 'note', styleClass: 'audit' },
    style: { color: 'blue', text: { color: 'navy' } } };
  const nodes = [
    { id: 'note-a', kind: 'note', label: 'Audit record', styleClasses: ['audit'] },
    { id: 'note-b', kind: 'note', label: 'General record' },
  ];
  const input = parseModel({ type: 'class', nodes, styleRules: [rule] });
  assert.equal(resolveStyle(input, { target: 'note', kind: 'note', styleClasses: ['audit'] }).color, 'blue');
  const { layout } = await render(input);
  assert.equal(layout.nodes.find(row => row.node.id === 'note-a').node.style.color, 'blue');
  assert.equal(layout.nodes.find(row => row.node.id === 'note-b').node.style, undefined);
});

test('outside lane notes receive the same style before they add space', async () => {
  const input = { type: 'activity', swimlanes: ['desk'],
    styleRules: [{ selector: { target: 'note', id: 'guide' }, style: { background: 'lightblue', text: { wrapWidth: 100 } } }],
    nodes: [
      { id: 'desk', kind: 'swimlane' },
      { id: 'record', kind: 'action', parent: 'desk' },
      { id: 'guide', kind: 'note', label: 'Keep the original inspection record', attachment: { of: 'desk' } },
    ],
  };
  const { layout } = await render(input);
  const note = layout.nodes.find(row => row.node.id === 'guide');
  assert.equal(note.node.style.background, 'lightblue');
  assert.ok(note.header.length > 1);
});
