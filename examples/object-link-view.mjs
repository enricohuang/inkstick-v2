import { diagram, navigationDirections, relationshipViewKind, renderSvg } from '@inkstick/core';

const model = diagram('object', { title: 'File a signed parcel receipt', direction: 'left', seed: 19 })
  .node('object', 'Archive', 'Parcel archive')
  .node('object', 'Receipt', 'Signed receipt')
  .link('Archive', 'Receipt', { id: 'filed', linkNotation: 'composition', navigation: 'target' })
  .build();
const [edge] = model.edges;

process.stdout.write(process.argv.includes('--svg') ? await renderSvg(model) : JSON.stringify({
  relationship: edge.kind,
  view: relationshipViewKind(edge),
  from: edge.from,
  to: edge.to,
  navigation: edge.navigation,
  navigationDirections,
}, null, 2) + '\n');
