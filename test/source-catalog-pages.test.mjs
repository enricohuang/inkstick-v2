import assert from 'node:assert/strict';
import test from 'node:test';
import { compileDocumentSet, compileText, compileTextAsync, createMemorySourceCatalog, renderSvg, richPlainText } from '@inkstick/core';

const catalog = createMemorySourceCatalog({
  themes: { 'loading-shift': 'title Loading shift' },
  standardLibraries: { yard: { version: '1.7', source: 'Equipment & stations', modules: {} } },
});

test('standalone source pages show the exact current theme and library inventory', async () => {
  const theme = compileText('help themes', { catalog });
  assert.ok(theme.ok);
  assert.equal(theme.input.title, 'Available themes');
  assert.ok(richPlainText(theme.input.notices[0].text).includes('loading-shift'));
  assert.ok(theme.input.notices[0].text.includes('bluegray'));
  const stdlib = await compileTextAsync('stdlib', { catalog });
  assert.ok(stdlib.ok);
  assert.equal(stdlib.input.title, 'Installed standard libraries');
  assert.match(stdlib.input.notices[0].text, /yard\nVersion 1.7/);
  assert.match(await renderSvg(stdlib.input), /Equipment &amp; stations/);
});

test('resource pages compose in a packet and retain the location of their command', () => {
  const source = '@startuml one\nhelp themes\n@enduml\n@startuml two\nstdlib\n@enduml';
  const result = compileDocumentSet(source, { catalog, sourceName: 'list.ink' });
  assert.equal(result.ok, true);
  assert.equal(result.sourceMap['documents.1.diagram.notices.0.text'].line, 5);
  assert.equal(result.input.documents[1].diagram.title, 'Installed standard libraries');
});

test('resource commands report malformed use while command-named message endpoints still work', () => {
  assert.equal(compileText('help unavailable').diagnostics[0].code, 'text-unsupported');
  assert.equal(compileText('stdlib\nclass Depot').diagnostics[0].location.line, 2);
  assert.equal(compileText('stdlib unexpected').diagnostics[0].code, 'text-syntax');
  const interaction = compileText('stdlib -> help: Query');
  assert.ok(interaction.ok);
  assert.equal(interaction.input.events[0].from, 'stdlib');
  assert.equal(interaction.input.events[0].to, 'help');
});
