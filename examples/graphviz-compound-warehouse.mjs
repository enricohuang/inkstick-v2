import { diagram, renderSvg } from '@inkstick/core';

const report = diagram('class', { direction: 'right' }).layoutEngine('graphviz')
  .node('package','Receiving').within('Receiving', scope => scope.class('Gate').class('Dock'))
  .node('package','Shipping').within('Shipping', scope => scope.class('Bay'))
  .associate('Gate','Dock',{ label: 'accept' }).associate('Dock','Bay',{ label: 'dispatch' }).build();
process.stdout.write(await renderSvg(report, { renderer: process.argv[2] ?? 'inkstick' }));
