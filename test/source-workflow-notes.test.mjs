import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-notes.ink', import.meta.url), 'utf8');

test('lane changes and closing a spanning scope preserve an attached note owner', async () => {
  const model = parseText(example);
  const notes = model.nodes.filter(row => row.kind === 'note');
  const [inspection, archive] = model.nodes.filter(row => row.kind === 'action');
  assert.equal(notes[0].parent, inspection.parent);
  assert.equal(notes[1].parent, archive.parent);
  assert.deepEqual(notes[0].attachment, { of: inspection.id, position: 'left', floating: false });
  assert.deepEqual(notes[1].attachment, { of: archive.id, position: 'right', floating: true });
  assert.equal(notes[0].noteShape, 'callout');
  assert.equal(notes[1].noteShape, 'folded');
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [
    [model.nodes.find(row => row.kind === 'initial').id, inspection.id],
    [inspection.id, archive.id],
    [archive.id, model.nodes.find(row => row.kind === 'final').id],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.ok(layout.nodes.some(row => row.node.id === notes[0].id && row.notePointer));
    assert.ok(!layout.edges.some(row => row.edge.from === notes[1].id || row.edge.to === notes[1].id));
  }
});

test('multiline content is literal and retains source origins, standalone notes and line escapes', () => {
  const source = [
    'note', '  class Literal', '  skinparam NoteBackgroundColor red', '  !pragma teoz true', 'endnote',
    'start', ':Review;', 'note right: First\\nSecond', 'note left', '  Keep \\l and \\r here', 'end note', 'stop',
  ].join('\n');
  const { ok, sourceMap, diagnostics } = compileText(source);
  assert.ok(ok, JSON.stringify(diagnostics));
  const model = parseText(source);
  const notes = model.nodes.filter(row => row.kind === 'note');
  assert.equal(model.type, 'activity');
  assert.equal(notes[0].attachment, undefined);
  assert.equal(notes[0].label, 'class Literal\nskinparam NoteBackgroundColor red\n!pragma teoz true');
  assert.equal(notes[1].label, 'First\nSecond');
  assert.equal(notes[2].label, 'Keep \\l and \\r here');
  const index = model.nodes.indexOf(notes[1]);
  assert.equal(sourceMap[`nodes.${index}.label.$display.1`].line, 8);
  assert.equal(sourceMap[`nodes.${index}.label.$display.1`].column, 20);
});

test('a side-free note inside an unrelated new container stays standalone', () => {
  const model = parseText(['diagram flowchart', 'start', ':Review;', 'group Handoff {',
    'note: Check the order', ':Send;', '}', 'stop'].join('\n'));
  const note = model.nodes.find(node => node.kind === 'note');
  assert.equal(note.attachment, undefined);
  assert.equal(note.parent, model.nodes.find(node => node.label === 'Handoff').id);
});

test('invalid Activity note forms distinguish unsupported side and unclosed body with locations', () => {
  const top = compileText('start\n:Work;\n  note top: Track');
  assert.equal(top.ok, false);
  assert.equal(top.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual([top.diagnostics[0].location.line, top.diagnostics[0].location.column], [3, 8]);
  const unclosed = compileText('start\n:Work;\n  note left\nReport');
  assert.equal(unclosed.ok, false);
  assert.equal(unclosed.diagnostics[0].code, 'text-syntax');
  assert.deepEqual([unclosed.diagnostics[0].location.line, unclosed.diagnostics[0].location.column], [3, 3]);
});
