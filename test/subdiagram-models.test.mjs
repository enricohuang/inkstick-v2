import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { diagram, parseModel, SubdiagramSchema, SubdiagramsSchema, subdiagramLimits, validateModel } from '@inkstick/core';

const classModel = { type: 'class', nodes: [{ kind: 'class', id: 'Dispatch' }] };
const sequence = diagram('sequence').participant('Dispatch').participant('Courier')
  .message('Courier', 'Dispatch', 'Confirm').build();
const catalog = entries => ({ ...classModel, subdiagrams: entries });

test('named children can share original objects and retain independent canonical identities', () => {
  const source = catalog({ first: { diagram: sequence, scale: 0.5 }, second: { diagram: sequence } });
  const parsed = parseModel(source);
  assert.deepEqual(Object.keys(parsed.subdiagrams), ['first', 'second']);
  assert.equal(parsed.subdiagrams.first.scale, 0.5);
  assert.equal(parsed.subdiagrams.second.scale, undefined);
  for (const { diagram: child } of Object.values(parsed.subdiagrams)) {
    assert.equal(child.version, 1);
    assert.equal(child.type, 'sequence');
    assert.equal(child.participants[0].id, parsed.nodes[0].id);
  }
  assert.notEqual(parsed.subdiagrams.first.diagram, parsed.subdiagrams.second.diagram);
  assert.deepEqual(parseModel(JSON.parse(JSON.stringify(parsed))), parsed);
  assert.equal(SubdiagramSchema.safeParse({ diagram: classModel, scale: 64 }).success, true);
  assert.equal(SubdiagramSchema.safeParse({ diagram: classModel, scale: 0 }).success, false);
  assert.equal(SubdiagramsSchema.safeParse({ 'bad key': { diagram: classModel } }).success, false);
});

test('subdiagram validations keep child paths without transferring host endpoints or font aliases', () => {
  const child = { ...sequence, events: [{ ...sequence.events[0], to: 'Undefined' }] };
  const source = { ...catalog({ draft: { diagram: child } }), fontAliases: { Caption: 'mono' } };
  const failed = validateModel(source);
  assert.equal(failed.ok, false);
  assert.ok(failed.diagnostics.some(row => row.path === 'subdiagrams.draft.diagram.events.0.to'));
  const titled = { ...classModel, titleStyle: { text: { font: 'Caption' } } };
  const font = validateModel({ ...source, subdiagrams: { draft: { diagram: titled } } });
  assert.equal(font.ok, false);
  assert.deepEqual(font.diagnostics.map(({ code, path }) => [code, path]),
    [['font-unregistered', 'subdiagrams.draft.diagram.titleStyle.text.font']]);
});

test('raw child cycles, size budgets and protected aliases are handled before recursive parsing', () => {
  const cyclic = catalog({});
  cyclic.subdiagrams.self = { diagram: cyclic };
  const cycle = validateModel(cyclic).diagnostics[0];
  assert.equal(cycle.code, 'subdiagram-budget');
  assert.equal(cycle.path, 'subdiagrams.self.diagram');
  let deep = classModel;
  for (let i = 0; i < subdiagramLimits.depth; i++) deep = catalog({ inner: { diagram: deep } });
  assert.equal(validateModel(deep).ok, true);
  assert.match(validateModel(catalog({ deeper: { diagram: deep } })).diagnostics[0].message, /eight levels/);
  const many = Object.fromEntries(Array.from({ length: subdiagramLimits.diagrams - 1 }, (_, index) =>
    ['d' + index, { diagram: classModel }]));
  assert.equal(validateModel(catalog(many)).ok, true);
  assert.match(validateModel(catalog({ ...many, excess: { diagram: classModel } })).diagnostics[0].message, /64 diagrams/);
  const aliases = JSON.parse('{"__proto__":"mono"}');
  assert.equal(validateModel(catalog({ draft: { diagram: { ...classModel, fontAliases: aliases } } })).diagnostics[0].path,
    'subdiagrams.draft.diagram.fontAliases.__proto__');
});

test('a cyclic ordered JSON display in a child fails at the nested data field', () => {
  const jsonData = { type: 'array', items: [] };
  jsonData.items.push(jsonData);
  const value = catalog({ child: { diagram: { ...classModel, nodes: [{ ...classModel.nodes[0], jsonData }] } } });
  const error = validateModel(value).diagnostics[0];
  assert.equal(error.code, 'json-data-limit');
  assert.equal(error.path, 'subdiagrams.child.diagram.nodes.0.jsonData.items.0');
});

test('the published version-1 JSON schema names the recursive child catalog', () => {
  const schema = JSON.parse(readFileSync(new URL('../schema/diagram-v1.json', import.meta.url), 'utf8'));
  assert.ok(schema.$defs.Subdiagrams);
  assert.ok(schema.$defs.Subdiagram.properties.diagram.$ref);
});
