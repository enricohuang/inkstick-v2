import {
  diagramDataValue, exportUmlDiagramDataXmi, importUmlDiagramDataXmi, umlDiagramXmiProfile,
} from '@inkstick/core';

const bounds = diagramDataValue('Bounds', {
  x: [{ real: '-5.5' }], y: [{ real: '4' }], width: [{ real: '140.125' }], height: [{ real: '64' }],
});
const options = { profile: umlDiagramXmiProfile };
const xml = exportUmlDiagramDataXmi(bounds, options);
if (process.argv.includes('--xml')) {
  process.stdout.write(xml);
} else {
  console.log(JSON.stringify(importUmlDiagramDataXmi(xml, options), null, 2));
}
