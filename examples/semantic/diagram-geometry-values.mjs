import { diagramDataValue, inspectUmlDiagramDataValue } from '@inkstick/core';

const bounds = diagramDataValue('Bounds', {
  x: [{ real: '-20' }],
  y: [{ real: '30' }],
  width: [{ real: '140' }],
  height: [{ real: '64' }],
});
const report = inspectUmlDiagramDataValue(bounds);
console.log(`Bounds: ${report.status}, ${report.diagnostics.length} diagnostics`);

const invalidSize = diagramDataValue('Dimension', {
  width: [{ real: '140' }],
  height: [{ real: '-1' }],
});
for (const diagnostic of inspectUmlDiagramDataValue(invalidSize).diagnostics) {
  console.log(`${diagnostic.code} at ${diagnostic.path}`);
}
