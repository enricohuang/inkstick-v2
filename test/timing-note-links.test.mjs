import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, render, renderImageMap, renderPdf, renderSvg, rendererNames,
  TimingNoteSchema, validate, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/timing-note-links.json', import.meta.url), 'utf8'));
const noteUrl = 'https://example.org/control/procedure';
const inlineUrl = 'https://example.org/control/checklist';
const archive = 'https://example.org/archive/results';
const passive = 'Save the returned reading with the work order';
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const xml = string => new DOMParser().parseFromString(string, 'image/svg+xml');
const links = (node, href) => all(node, 'a').filter(anchor => anchor.getAttribute('href') === href);
const title = anchor => anchor.getElementsByTagName('title')[0]?.textContent;
const builder = () => diagram('timing', { duration: 10 }).track('Valve', 'Intake valve', ['Closed', 'Open'], 'Closed');

for (const renderer of rendererNames) {
  test(`${renderer} links the measured folded callout and its dashed attachment`, async () => {
    const drawn = await render(example, { renderer });
    const owned = links(xml(drawn.svg), noteUrl);
    const rectangle = owned.map(anchor => all(anchor, 'rect')[0]).find(rect => rect?.getAttribute('data-link-hit-area') === 'true');
    const { x, y, width, height } = drawn.layout.notes[0];
    assert.deepEqual(['x', 'y', 'width', 'height'].map(key => Number(rectangle.getAttribute(key))), [x, y, width, height]);
    assert.ok(owned.some(anchor => all(anchor, 'path').some(path => path.hasAttribute('stroke-dasharray'))));
    assert.ok(owned.every(anchor => title(anchor) === 'Intake inspection procedure'));
  });

  test(`${renderer} retains inline destinations and the diagram target inside a linked note`, async () => {
    const doc = xml(await renderSvg(example, { renderer }));
    const [inline] = links(doc, inlineUrl);
    assert.equal(all(inline, 'text')[0].textContent, 'leak checklist');
    assert.equal(inline.hasAttribute('data-hyperlink-origin'), false);
    assert.ok(links(doc, noteUrl).every(anchor => anchor.getAttribute('data-hyperlink-origin') === 'owner'));
    assert.ok(all(doc, 'a').filter(anchor => anchor.hasAttribute('href')).every(anchor => anchor.getAttribute('target') === 'control-manual'));
  });

  test(`${renderer} exposes passive and explicit-base plain note areas`, async () => {
    const { areas } = await renderImageMap(example, { renderer });
    const hint = areas.find(area => area.title === passive);
    assert.ok(hint && !hint.href && !hint.alt);
    assert.ok(areas.some(area => area.href === archive && area.alt === 'File inspection results'));
    assert.equal(areas[0].href, inlineUrl);
  });

  test(`${renderer} reserves the same plot and note geometry with and without links`, async () => {
    const plain = { ...example, notes: example.notes.map(({ link, ...note }) => note) };
    const [readable, linked] = await Promise.all([render(plain, { renderer }), render(example, { renderer })]);
    assert.deepEqual([linked.width, linked.height], [readable.width, readable.height]);
    assert.deepEqual(linked.layout.tracks, readable.layout.tracks);
    assert.deepEqual(linked.layout.notes.map(({ note, ...area }) => area),
      readable.layout.notes.map(({ note, ...area }) => area));
  });

  test(`${renderer} measures each callout shape before binding its destination`, async () => {
    const input = builder()
      .note({ track: 'Valve', at: 3, label: '', shape: 'folded', link: { href: 'folded' } })
      .note({ track: 'Valve', at: 4, label: '', shape: 'plain', link: { href: 'plain' } });
    const drawn = await renderImageMap(input, { renderer });
    assert.deepEqual(drawn.layout.notes.map(note => [note.width, note.height, note.lines]), [[40, 28, []], [24, 12, []]]);
    assert.deepEqual(drawn.areas.map(area => [area.href, area.coords[3] - area.coords[1]]), [['plain', 12], ['folded', 28]]);
  });

  test(`${renderer} gives overlapping timestamps independent measured note bands`, async () => {
    const input = builder()
      .note({ track: 'Valve', at: 3, label: 'First reading', link: { href: '#first' } })
      .note({ track: 'Valve', at: 3, label: 'Second reading', link: { href: '#second' } });
    const mapped = await renderImageMap(input, { renderer });
    const [first, second] = mapped.layout.notes;
    assert.equal(first.anchor.x, second.anchor.x);
    const [upper, lower] = [first, second].sort((a, b) => a.y - b.y);
    assert.ok(upper.y + upper.height < lower.y);
    assert.deepEqual(mapped.areas.map(area => area.href), ['#second', '#first']);
  });

  test(`${renderer} emits PDF URI destinations for the note and its inline caption`, async () => {
    const pdf = (await renderPdf(example, { renderer })).toString('latin1');
    assert.ok([archive, inlineUrl, noteUrl].every(href => pdf.includes(href)));
    assert.ok(!pdf.includes(passive));
  });

  test(`${renderer} recovers canonical links and their timing points from SVG metadata`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model.notes, example.notes.map(note => TimingNoteSchema.parse(note)));
  });
}

test('Timing note builders and canonical JSON use the same hyperlink input', () => {
  const note = { track: 'Valve', at: 4, label: 'Switch position', link: { href: 'guide', tooltip: 'Review position' } };
  assert.deepEqual(builder().note(note).build().notes, [TimingNoteSchema.parse(note)]);
  const invalid = { ...example, notes: [{ ...note, link: { href: 'javascript:alert(0)' } }] };
  assert.equal(validateModel(invalid).ok, false);
});

test('Timing source uses inline caption links and reports URL text in the note header', async () => {
  const source = 'concise "Intake valve" as Valve\n@0\nValve is Closed\n@4\nValve is Open\n';
  const issue = validate(source + 'note top of Valve [[guide]] : Read the procedure');
  assert.equal(issue.ok, false);
  assert.equal(issue.diagnostics[0].message, 'Malformed timing note suffix.');
  const svg = await renderSvg(source + 'note top of Valve : Read [[guide the procedure]]');
  assert.ok(links(xml(svg), 'guide').every(anchor => !anchor.hasAttribute('data-hyperlink-origin')));
  assert.equal(links(xml(svg), 'guide').length, 1);
});
