import assert from 'node:assert/strict';
import test from 'node:test';
import { diagramDataValue, inspectUmlDiagramDataValue } from '@inkstick/core';

const real = value => [{ real: value }];
const integer = value => [{ integer: value }];
const dimension = (width = '140', height = '64') =>
  diagramDataValue('Dimension', { width: real(width), height: real(height) });
const point = x => diagramDataValue('Point', { x: real(x), y: real('0') });
const bounds = (width = '140', height = '64') => diagramDataValue('Bounds', {
  x: real('-20'), y: real('30'), width: real(width), height: real(height),
});
const color = (red = '255', blue = '0') => diagramDataValue('Color', {
  red: integer(red), green: integer('128'), blue: integer(blue),
});

test('DC point values retain exact decimals in their equality keys', () => {
  const first = inspectUmlDiagramDataValue(point('0.10000000000000000001'));
  const same = inspectUmlDiagramDataValue(point('0.100000000000000000010'));
  const distinct = inspectUmlDiagramDataValue(point('0.1'));
  assert.equal(first.status, 'partial');
  assert.equal(first.key, same.key);
  assert.notEqual(first.key, distinct.key);
});

test('Bounds permit signed coordinates and check width and height independently', () => {
  const accepted = inspectUmlDiagramDataValue(bounds());
  assert.equal(accepted.status, 'partial');
  assert.equal(accepted.fullModelValidation, false);
  const refused = inspectUmlDiagramDataValue(bounds('-0.01', '-3'));
  assert.equal(refused.status, 'rejected');
  assert.deepEqual(refused.diagnostics.map(({ code }) => code),
    ['Bounds-non_negative_size', 'Bounds-non_negative_size']);
  assert.match(refused.diagnostics[0].path, /#Bounds-width$/);
  assert.match(refused.diagnostics[1].path, /#Bounds-height$/);
});

test('Dimension accepts zero length and rejects a negative size', () => {
  assert.equal(inspectUmlDiagramDataValue(dimension('-0', '0')).status, 'partial');
  const refused = inspectUmlDiagramDataValue(dimension('140', '-1'));
  assert.equal(refused.diagnostics[0].code, 'Dimension-non_negative_dimension');
  assert.match(refused.diagnostics[0].path, /#Dimension-height$/);
});

test('RGB admits both endpoint integers and locates out-of-range channels', () => {
  assert.equal(inspectUmlDiagramDataValue(color()).status, 'partial');
  const refused = inspectUmlDiagramDataValue(color('256', '-1'));
  assert.equal(refused.status, 'rejected');
  assert.deepEqual(refused.diagnostics.map(({ code }) => code), ['Color-valid_rgb', 'Color-valid_rgb']);
  assert.match(refused.diagnostics[0].path, /#Color-red$/);
  assert.match(refused.diagnostics[1].path, /#Color-blue$/);
});

test('typed inline values check required fields and preserve primitive types', () => {
  const input = diagramDataValue('Dimension', { width: integer('3') });
  const { diagnostics } = inspectUmlDiagramDataValue(input);
  assert(diagnostics.some(({ code, path }) => code === 'diagram-property-type' && path.endsWith('#Dimension-width/0')));
  assert(diagnostics.some(({ code, path }) => code === 'diagram-property-cardinality' && path.endsWith('#Dimension-height')));
});

test('source identities prevent inline fields from borrowing a same-named property', () => {
  const unrelated = 'http://www.omg.org/spec/DD/20131001/DC.xmi#Point-x';
  const input = structuredClone(dimension());
  input.properties[unrelated] = real('20');
  const refused = inspectUmlDiagramDataValue(input);
  assert.equal(refused.status, 'rejected');
  assert(refused.diagnostics.some(({ code, path }) => code === 'diagram-property-not-applicable' && path.endsWith('#Point-x')));
});

test('work limits issue inconclusive reports without publishing a value key', () => {
  const report = inspectUmlDiagramDataValue(bounds(), { maxSteps: 1 });
  assert.equal(report.status, 'inconclusive');
  assert.equal(report.diagnostics[0].code, 'diagram-work-budget-exhausted');
  assert.equal(report.key, undefined);
  assert.equal(inspectUmlDiagramDataValue(bounds(), { maxDepth: 0 }).diagnostics[0].code, 'invalid-diagram-budget');
});

test('the value inspector distinguishes a reference from an inline datatype', () => {
  const malformed = inspectUmlDiagramDataValue({ ref: 'boundsRecord' });
  assert.equal(malformed.diagnostics[0].code, 'diagram-data-value-required');
  const unavailable = inspectUmlDiagramDataValue({
    datatype: { source: 'http://www.omg.org/spec/DD/20131001/DC.xmi', ref: 'MissingBounds' },
    properties: {},
  });
  assert.equal(unavailable.diagnostics[0].code, 'unknown-definition');
  assert.equal(unavailable.diagnostics[0].category, 'unsupported-capability');
});
