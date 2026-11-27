import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diagramDataValue, exportUmlDiagramDataXmi, importUmlDiagramDataXmi, SemanticDataError, umlDiagramXmiProfile,
} from '@inkstick/core';

const dc = 'http://www.omg.org/spec/DD/20131001/DC';
const options = { profile: umlDiagramXmiProfile };
const encode = value => exportUmlDiagramDataXmi(value, options);
const decode = xml => importUmlDiagramDataXmi(xml, options);
const decimal = value => [{ real: value }];
const integer = value => [{ integer: value }];
const bounds = () => diagramDataValue('Bounds', {
  x: decimal('-5.5'), y: decimal('4'), width: decimal('140.125'), height: decimal('64'),
});
const throwsCode = (code, match = () => true) => error =>
  error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code && match(item));

test('all four typed DC values round-trip through primary XML', () => {
  const values = [
    diagramDataValue('Point', { x: decimal('5.5'), y: decimal('-6') }),
    diagramDataValue('Dimension', { width: decimal('128'), height: decimal('64') }),
    bounds(),
    diagramDataValue('Color', { red: integer('1'), green: integer('128'), blue: integer('255') }),
  ];
  for (const datum of values) {
    const xml = encode(datum);
    assert.match(xml, new RegExp('<dc:' + datum.datatype.ref + ' xmi:type="dc:' + datum.datatype.ref + '"'));
    assert(!xml.includes('xmi:id'));
    assert.deepEqual(decode(xml), datum);
  }
});

test('a bare datatype uses its expanded namespace instead of an expected prefix', () => {
  const datum = decode(`<geom:Point xmlns:geom="${dc}" x="-5.5" y="6"/>`);
  assert.deepEqual(datum, diagramDataValue('Point', { x: decimal('-5.5'), y: decimal('6') }));
  assert(Object.isFrozen(datum.properties));
});

test('strict DC XML refuses loss before writing binary64 approximations', () => {
  const point = diagramDataValue('Point', { x: decimal('0.1') });
  assert.throws(() => encode(point), throwsCode('diagram-real-binary64-loss'));
});

test('parsed DC values still obey native size constraints', () => {
  const invalid = encode(bounds()).replace('width="140.125"', 'width="-1"');
  assert.throws(() => decode(invalid), throwsCode('Bounds-non_negative_size'));
});

test('structured DC values reject object identity and mixed text', () => {
  const normal = encode(bounds());
  assert.throws(() => decode(normal.replace('<dc:Bounds ', '<dc:Bounds xmi:id="b" ')),
    throwsCode('diagram-xmi-data-identity'));
  assert.throws(() => decode(normal.replace('</dc:Bounds>', 'annotation</dc:Bounds>')),
    throwsCode('diagram-xmi-data-text'));
});

test('invalid lexical values retain qualified field and original XML location', () => {
  const invalid = encode(bounds()).replace('width="140.125"', 'width="wide"');
  assert.throws(() => importUmlDiagramDataXmi(invalid, { ...options, sourceName: 'geometry.xmi' }),
    throwsCode('diagram-xmi-primitive-value', ({ path, source }) =>
      path.endsWith('#Bounds-width') && source.name === 'geometry.xmi' && source.line === 3));
});

test('XML transport enforces a single datatype root and exact profile', () => {
  const xml = encode(bounds());
  assert.throws(() => decode(xml.replace('</xmi:XMI>', '<dc:Point/></xmi:XMI>')),
    throwsCode('diagram-xmi-data-root'));
  assert.throws(() => importUmlDiagramDataXmi(xml, { profile: 'native-model' }),
    throwsCode('diagram-xmi-profile-unavailable'));
});

test('DC XML reports resource and traversal bounds before returning a value', () => {
  const xml = encode(bounds());
  assert.throws(() => importUmlDiagramDataXmi(xml, { ...options, limits: { maxBytes: 40 } }),
    throwsCode('xmi-byte-limit'));
  assert.throws(() => importUmlDiagramDataXmi(xml, { ...options, maxSteps: 7 }),
    error => error instanceof SemanticDataError && error.diagnostics[0].category === 'inconclusive');
});
